const trigger=document.createElement('button')
trigger.id='timer-open'
trigger.type='button'
trigger.title='Timer (T)'
trigger.setAttribute('aria-label','Timer')
trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v3m6 3 2-2m-8 8 3-4"/></svg><span>Timer</span>'
const tools=document.querySelector('header nav')||document.querySelector('header')
tools.insertBefore(trigger,tools.querySelector('#search,#find'))
const dialog=document.createElement('dialog')
dialog.id='countdown'
dialog.setAttribute('aria-labelledby','timer-title')
dialog.innerHTML=`
 <div class="timer-head"><h2 id="timer-title">Timer</h2><button id="timer-close" aria-label="Close timer">×</button></div>
 <div id="timer-setup">
   <div class="timer-fields">${['Hours','Minutes','Seconds'].map((unit,i)=>'<label><input type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="'+(i===1?'05':'00')+'">'+unit+'</label>').join('<b>:</b>')}</div>
   <div id="timer-presets">${[1,5,10,25].map(n=>'<button data-min="'+n+'">'+n+' min</button>').join('')}</div>
 </div>
 <div id="timer-value" role="timer" aria-live="off" hidden></div>
 <p id="timer-message" role="alert"></p>
 <div class="timer-buttons"><button id="timer-reset">Reset</button><button id="timer-more">+1 min</button><button id="timer-go">Start</button></div>
 <label class="timer-sound"><input type="checkbox" id="timer-sound"> Chime when finished</label>`
document.body.append(dialog)
const get=id=>dialog.querySelector('#timer-'+id)
const fields=[...dialog.querySelectorAll('.timer-fields input')]
const key='countdown-v1', limit=359999000
const pad=n=>String(n).padStart(2,'0')
function units(ms){
  const n=Math.ceil(ms/1000)
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(pad)
}
function format(ms){
  const parts=units(ms)
  return parts.slice(parts[0]==='00'?1:0).join(':')
}
let duration=300000,left=duration,deadline=0,mode='idle',job,audio
function persist(){
  try{sessionStorage.setItem(key,JSON.stringify({duration,left,deadline,mode}))}catch{}
}
try{
  const state=JSON.parse(sessionStorage.getItem(key))
  if(state && ['running','paused','finished','idle'].includes(state.mode) &&
    state.duration>0 && state.duration<=limit && Number.isFinite(state.deadline) &&
    state.left>=0 && state.left<=limit){
    ;({duration,left,deadline,mode}=state)
  }
}catch{}
function fill(){units(duration).forEach((s,i)=>fields[i].value=s)}
function openTimer(){
  if(!dialog.open)dialog.showModal()
  if(mode==='idle')fields[1].select()
  else get('go').focus()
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
let oldTitle
function render(){
  clearTimeout(job)
  if(mode==='running'){
    left=Math.max(0,deadline-Date.now())
    if(!left){
      mode='finished';deadline=0;persist()
      chime()
    }else job=setTimeout(render,((left-1)%1000)+1)
  }
  const setup=mode==='idle',done=mode==='finished'
  if(done && oldTitle===undefined){
    oldTitle=document.title
    document.body.setAttribute('data-time-up','')
    document.title='Time’s up · '+oldTitle
  }else if(!done && oldTitle!==undefined){
    document.body.removeAttribute('data-time-up')
    document.title=oldTitle
    oldTitle=undefined
  }
  trigger.dataset.mode=mode
  trigger.querySelector('span').textContent=setup?'Timer':done?'Time’s up':format(left)
  get('setup').hidden=!setup
  get('title').textContent=done?'Time’s up':mode==='paused'?'Paused':'Timer'
  get('value').hidden=setup
  get('value').textContent=done?format(duration)+' complete':format(left)
  get('reset').hidden=setup||done
  get('more').hidden=setup
  get('go').textContent={idle:'Start',running:'Pause',paused:'Resume',finished:'Done'}[mode]
  dialog.dataset.mode=mode
  dialog.querySelector('.timer-sound').hidden=done
  if(done)get('message').textContent=''
  if(done && !dialog.open)openTimer()
  if(done)get('go').focus()
}
function run(ms){
  enableSound()
  deadline=Date.now()+ms;left=ms;mode='running';persist();render()
}
function reset(){
  mode='idle';deadline=0;left=duration;fill();persist();render()
}
get('go').onclick=()=>{
  if(mode==='finished'){reset();dialog.close();return}
  if(mode==='running'){
    left=Math.max(0,deadline-Date.now())
    if(left){mode='paused';deadline=0;persist()}
    render();return
  }
  if(mode==='paused'){run(left);return}
  const [h,m,s]=fields.map(f=>Number(f.value))
  const total=(h*3600+m*60+s)*1000
  if(fields.some(f=>!/^\d{0,2}$/.test(f.value)) || m>59 || s>59 || !total){
    get('message').textContent='Enter a duration. Minutes and seconds must be 0–59.'
    return
  }
  duration=total;run(total)
}
get('more').onclick=()=>{
  if(mode==='finished'){duration=60000;run(duration);return}
  if(duration>limit-60000){get('message').textContent='Maximum duration is 99:59:59.';return}
  duration+=60000;left+=60000
  if(mode==='running')deadline+=60000
  persist();render()
}
get('reset').onclick=()=>{get('message').textContent='';reset()}
get('close').onclick=()=>dialog.close()
dialog.onclose=()=>{if(mode==='finished')reset()}
get('sound').onchange=enableSound
for(const b of dialog.querySelectorAll('[data-min]'))b.onclick=()=>{
  get('message').textContent='';duration=Number(b.dataset.min)*60000;run(duration)
}
for(const field of fields){
  field.onfocus=()=>field.select()
  field.oninput=()=>{get('message').textContent=''}
  field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();get('go').click()}}
}
trigger.onclick=openTimer
document.addEventListener('keydown',e=>{
  if(e.key==='t'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&!e.target.matches('input,textarea,[contenteditable]')){
    e.preventDefault();openTimer()
  }
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden && mode==='running')render()})
window.addEventListener('pageshow',()=>{if(mode==='running')render()})
fill();render()
