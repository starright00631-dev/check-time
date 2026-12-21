// One timer per tab. The clock underneath keeps its own time zone and title.
const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
const expand = 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'
const shrink = 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6'
const trigger = document.createElement('button')
trigger.id = 'timer-open'
trigger.title = 'Timer (T)'
trigger.setAttribute('aria-label','Timer')
trigger.setAttribute('aria-haspopup','dialog')
trigger.setAttribute('aria-keyshortcuts','T')
trigger.innerHTML = icon('M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M10 2h4m-2 0v3m6 3 2-2m-8 8 3-4')+'<span>Timer</span>'
const tools = document.querySelector('header nav') || document.querySelector('header')
tools.insertBefore(trigger,tools.querySelector('#search,#find'))

const dialog = document.createElement('dialog')
dialog.id = 'countdown'
dialog.setAttribute('aria-label','Countdown timer')
dialog.innerHTML = `
  <div class="timer-head">
    <button id="timer-close" title="Back to clock (Esc)">${icon('M20 12H4m7-7-7 7 7 7')} Clock</button>
    <label class="timer-sound"><input type="checkbox" id="timer-sound"> Chime</label>
    <button id="timer-full" aria-keyshortcuts="F"></button>
  </div>
  <div class="timer-body">
    <h2 id="timer-title" aria-live="polite">Set a timer</h2>
    <div id="timer-setup">
      <div class="timer-fields">
        ${['Hours','Minutes','Seconds'].map(unit =>
          `<label><input type="text" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="00">${unit}</label>`
        ).join('<b aria-hidden="true">:</b>')}
      </div>
      <div id="timer-presets">
        ${[1,5,10,25].map(n => `<button data-min="${n}" title="Start a ${n}-minute timer">${n} min</button>`).join('')}
      </div>
    </div>
    <div id="timer-display" hidden>
      <div id="timer-value" role="timer" aria-live="off"></div>
      <progress id="timer-progress" aria-label="Time remaining"></progress>
    </div>
    <div id="timer-complete" role="alert" hidden>Time’s up</div>
    <p id="timer-message" role="alert"></p>
    <div class="timer-buttons">
      <button id="timer-reset">Reset</button>
      <button id="timer-repeat">Repeat</button>
      <button id="timer-go"></button>
      <button id="timer-more">+1 min</button>
    </div>
  </div>`
document.body.append(dialog)
const get = id => dialog.querySelector('#timer-'+id)
const fields = [...dialog.querySelectorAll('.timer-fields input')]
const key = 'countdown-v1', limit = 359999000
const pad = n => String(n).padStart(2,'0')
function units(ms){
  const n = Math.ceil(ms/1000)
  return [Math.floor(n/3600), Math.floor(n/60)%60, n%60].map(pad)
}
function format(ms){
  const [h,m,s] = units(ms)
  return (h==='00'?'':h+':')+m+':'+s
}
function durationLabel(ms){
  return units(ms).map((n,i)=>+n ? +n+[' hr',' min',' sec'][i] : '').filter(Boolean).join(' ')
}

// Use elapsed time while the page is alive. A clock correction must not shorten
// a session. Keep an absolute deadline only for rebuilding it across a reload.
let duration=300000, left=duration, end=0, mode='idle', job, audio
let restoreOpen=false, ownsFullscreen=false
function persist(){
  const deadline = mode==='running' ? Date.now()+end-performance.now() : 0
  try{
    sessionStorage.setItem(key,JSON.stringify({duration,left,deadline,mode,open:dialog.open}))
  }catch{} // Private browsing may not provide storage.
}
try{
  const saved=JSON.parse(sessionStorage.getItem(key))
  if(saved && ['running','paused','finished','idle'].includes(saved.mode) &&
    Number.isInteger(saved.duration) && saved.duration>0 && saved.duration<=limit &&
    Number.isFinite(saved.deadline) && Number.isFinite(saved.left) &&
    saved.left>=0 && saved.left<=saved.duration){
    duration=saved.duration
    left=saved.left
    mode=saved.mode
    end=performance.now()+Math.min(duration,saved.deadline-Date.now())
    restoreOpen=saved.open && mode!=='idle'
  }
}catch{}

function fill(){units(duration).forEach((s,i)=>fields[i].value=s)}
function openTimer(){
  if(!dialog.open)dialog.showModal()
  updateScreen()
  if(mode==='idle' && matchMedia('(pointer:fine)').matches)fields[1].select()
  else get('go').focus({preventScroll:true})
  dialog.scrollTop=0
  persist()
}
function enableSound(){
  if(!get('sound').checked)return
  try{
    audio??=new AudioContext()
    audio.resume().catch(()=>{get('sound').checked=false})
  }catch{get('sound').checked=false}
}
function chime(){
  if(!get('sound').checked || !audio)return
  for(const [i,note] of [660,880].entries()){
    const tone=audio.createOscillator(),volume=audio.createGain(),t=audio.currentTime+i*.28
    tone.frequency.value=note
    volume.gain.setValueAtTime(0,t)
    volume.gain.linearRampToValueAtTime(.14,t+.02)
    volume.gain.exponentialRampToValueAtTime(.0001,t+.52)
    tone.connect(volume).connect(audio.destination)
    tone.start(t);tone.stop(t+.53)
  }
}

// The host clock supplies its live instant, even during a meeting preview.
let formatter, formatKey
function finishLabel(){
  const {now,zone,city,twelve}=window.timerClock?.() || {now:Date.now()}
  const key=zone+'-'+twelve
  if(formatKey!==key){
    formatter = new Intl.DateTimeFormat('en-US',{
      timeZone:zone, hour:'numeric',minute:'2-digit',second:'2-digit',hourCycle:twelve?'h12':'h23',
      weekday:'short',day:'numeric',month:'short'
    })
    formatKey=key
  }
  const parts=ms=>Object.fromEntries(formatter.formatToParts(ms).map(p=>[p.type,p.value]))
  const today=parts(now), finish=parts(now+left)
  const day=finish.day===today.day && finish.month===today.month ? '' : finish.weekday+' '
  const seconds=duration<60000?':'+finish.second:''
  const period=finish.dayPeriod?' '+finish.dayPeriod:''
  return 'Ends '+day+'at '+finish.hour+':'+finish.minute+seconds+period+(city?' · '+city:'')
}
function setText(el,text){
  if(el.textContent!==text)el.textContent=text
}
function paint(){
  const setup=mode==='idle',done=mode==='finished'
  const digits=format(left)
  setText(trigger.querySelector('span'),setup?'Timer':done?'Time’s up':digits)
  if(trigger.dataset.mode!==mode){
    trigger.dataset.mode=mode
    dialog.dataset.mode=mode
    updateScreen()
    get('setup').hidden=!setup
    get('display').hidden=setup||done
    get('complete').hidden=!done
    get('reset').hidden=setup||done
    get('repeat').hidden=!done
    get('more').hidden=setup
    get('go').textContent={idle:'Start',running:'Pause',paused:'Resume',finished:'Done'}[mode]
    get('message').textContent=''
    if(done){
      document.body.setAttribute('data-time-up','')
      if(!document.title.startsWith('Time’s up · '))document.title='Time’s up · '+document.title
      openTimer()
    }else if(document.body.hasAttribute('data-time-up')){
      document.body.removeAttribute('data-time-up')
      document.title=document.title.replace(/^Time’s up · /,'')
    }
  }
  if(!dialog.open)return
  setText(get('title'),setup?'Set a timer':done?durationLabel(duration)+' complete':
    mode==='paused'?'Paused':finishLabel())
  if(!setup && !done){
    const value=get('value')
    value.classList.toggle('timer-long',digits.length>5)
    setText(value,digits)
    const progress=get('progress')
    progress.max=duration
    progress.value=left
  }
}
function tick(){
  clearTimeout(job)
  if(mode==='running'){
    left=Math.max(0,Math.ceil(end-performance.now()))
    if(!left){
      mode='finished'
      chime()
    }else{
      // Recompute from the deadline on each tick, including after suspension.
      job=setTimeout(tick,document.hidden ? left : (left-1)%1000+1)
    }
  }
  paint()
}
function run(ms){
  enableSound()
  end=performance.now()+ms
  mode='running'
  tick()
  persist()
  get('go').focus({preventScroll:true})
}
function reset(){
  mode='idle'
  left=duration
  fill()
  tick()
  persist()
}
get('go').onclick=()=>{
  if(mode==='finished'){reset();dialog.close();return}
  if(mode==='running'){
    tick()
    if(mode==='running'){mode='paused';tick();persist()}
    return
  }
  if(mode==='paused'){run(left);return}
  const [h,m,s]=fields.map(f=>Number(f.value))
  const total=(h*3600+m*60+s)*1000
  if(fields.some(f=>!/^\d{0,2}$/.test(f.value)) || m>59 || s>59 || !total){
    get('message').textContent='Enter a duration. Minutes and seconds must be 0–59.'
    return
  }
  duration=total
  run(total)
}
get('more').onclick=()=>{
  if(mode==='finished'){duration=60000;run(duration);return}
  if(duration>limit-60000){get('message').textContent='Maximum duration is 99:59:59.';return}
  duration+=60000
  if(mode==='running')end+=60000
  else left+=60000
  tick()
  persist()
}
get('reset').onclick=reset
get('repeat').onclick=()=>run(duration)
get('close').onclick=()=>dialog.close()
dialog.onclose=()=>{
  if(dialog.open)return
  updateScreen()
  if(ownsFullscreen && document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  if(mode==='finished')reset()
  persist()
}
get('sound').onchange=enableSound
for(const b of dialog.querySelectorAll('[data-min]'))b.onclick=()=>{
  duration=Number(b.dataset.min)*60000
  run(duration)
}
for(const field of fields){
  field.onfocus=()=>field.select()
  field.onclick=()=>field.select()
  field.oninput=()=>{get('message').textContent=''}
  field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();get('go').click()}}
}

// Only keep the display awake during a visible fullscreen countdown.
// Requests can be declined by the browser or by battery-saving settings.
let wakeLock, requesting=false
function needsScreen(){
  return dialog.open && mode==='running' && document.fullscreenElement && !document.hidden
}
async function updateScreen(){
  if(!needsScreen()){
    wakeLock?.release().catch(()=>{})
    wakeLock=null
    return
  }
  if(!navigator.wakeLock || requesting || (wakeLock && !wakeLock.released))return
  requesting=true
  try{
    const lock=await navigator.wakeLock.request('screen')
    if(needsScreen())wakeLock=lock
    else await lock.release()
  }catch{}finally{requesting=false}
}
function fullscreenUI(){
  const full=!!document.fullscreenElement
  if(!full)ownsFullscreen=false
  get('full').innerHTML=icon(full?shrink:expand)
  get('full').setAttribute('aria-label',full?'Exit fullscreen':'Fullscreen')
  get('full').title=get('full').getAttribute('aria-label')+' (F)'
  if(!full && navigator.wakeLock)get('full').title+=' · Keep screen on while counting down'
  get('full').hidden=!document.fullscreenEnabled
  updateScreen()
}
get('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else{await document.documentElement.requestFullscreen();ownsFullscreen=true}
  }catch{get('message').textContent='Fullscreen unavailable.'}
}
fullscreenUI()
document.addEventListener('fullscreenchange',fullscreenUI)
trigger.onclick=()=>{openTimer();tick()}
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.isComposing)return
  if(dialog.open){
    if(e.key==='f'){e.preventDefault();get('full').click()}
    if(e.code==='Space' && mode!=='idle' && !e.target.closest('button,input')){
      e.preventDefault();get('go').click()
    }
  }else if(e.key==='t'&&!document.querySelector('dialog[open]')&&!e.target.matches('input,textarea,[contenteditable]')){
    e.preventDefault();trigger.click()
  }
})
document.addEventListener('visibilitychange',()=>{tick();updateScreen()})
window.addEventListener('pageshow',tick)
window.addEventListener('pagehide',persist)
fill()
if(restoreOpen)openTimer()
tick()
