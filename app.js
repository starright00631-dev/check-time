'use strict';
const $=id=>document.getElementById(id);
const icons={
 search:'M17 17l5 5 M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 settings:'M3 6h5m4 0h9M3 18h9m4 0h5M8 3v6m8 6v6M3 12h12m4 0h2M18 9v6',
 down:'M5 9l7 7 7-7',close:'M6 6l12 12M18 6L6 18',
 star:'M12 2l3 6.5 7 .9-5.2 5 1.3 7-6.1-3.3-6.1 3.3 1.3-7-5.2-5 7-.9Z',
 copy:'M8 8h13v13H8zM15 5V3H3v12h2',
 share:'M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2',
 arrow:'M5 19 19 5M6 5h13v13',
 compare:'M3 7h17l-4-4m4 14H3l4 4',
 local:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 12h.01',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
 moon:'M21 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const regions=new Intl.DisplayNames('en',{type:'region'});
const catalog=new Map();
const aliases={
  Beijing:'北京',Shanghai:'上海',Guangzhou:'广州 廣州',Shenzhen:'深圳',Zhuhai:'珠海',
  Chengdu:'成都',Hangzhou:'杭州',Chongqing:'重庆 重慶',Nanjing:'南京',Wuhan:'武汉 武漢',
  'Hong Kong':'香港',Macau:'澳门 澳門 Macao',Taipei:'台北 臺北',Singapore:'新加坡',
  Tokyo:'东京 東京',Seoul:'首尔 首爾',London:'伦敦 倫敦','New York':'纽约 紐約 NYC',
  'Los Angeles':'洛杉矶 洛杉磯 LA','San Francisco':'旧金山 舊金山',Sydney:'悉尼 雪梨',
  Paris:'巴黎',Vancouver:'温哥华 溫哥華',Toronto:'多伦多 多倫多'
};
const chineseRegions=new Intl.DisplayNames('zh-CN',{type:'region'});
for(const [name,code,zone] of places){
  try{Clock.parts(zone,Date.now())}catch{continue}
  const country=code==='ZZ'?'Coordinated Universal Time':regions.of(code);
  const id=zone+'~'+name;
  const terms=Clock.normalize([name,country,code,zone,aliases[name]||'',chineseRegions.of(code),code==='US'?'USA':code==='GB'?'UK':''].join(' '));
  catalog.set(id,{name,zone,country,id,terms});
}
let lastZone,localCity;
function system(){
  const zone=new Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
  if(zone===lastZone)return localCity;
  lastZone=zone;
  const name=zone.split('/').at(-1).replaceAll('_',' ');
  if(!catalog.has(zone+'~'+name)){
    const match=[...catalog.values()].find(c=>new Intl.DateTimeFormat('en',{timeZone:c.zone}).resolvedOptions().timeZone===zone && c.name===c.zone.split('/').at(-1).replaceAll('_',' '));
    if(match)return localCity=match;
  }
  return localCity=catalog.get(zone+'~'+name)||{zone,name,id:'system',country:'System'};
}
let config={};
try{config=JSON.parse(localStorage.getItem('check-time-v1'))||{}}catch{}
const defaults=['New York','London','Tokyo','Sydney'].map(n=>[...catalog.values()].find(c=>c.name===n)?.id).filter(Boolean);
let favorites=Array.isArray(config.favorites)?[...new Set(config.favorites.filter(k=>catalog.has(k)))]:defaults;
$('seconds').checked=config.seconds!==false;
$('format').value=config.format==='12'?'12':'24';
$('theme').value=['light','dark'].includes(config.theme)?config.theme:'auto';
const media=matchMedia('(prefers-color-scheme: dark)');
function appearance(){document.documentElement.dataset.theme=$('theme').value==='auto'?(media.matches?'dark':'light'):$('theme').value}
media.onchange=appearance;appearance();
function persist(){
  try{localStorage.setItem('check-time-v1',JSON.stringify({favorites,theme:$('theme').value,format:$('format').value,seconds:$('seconds').checked}))}
  catch{notify('Changes saved for this tab only')}
}
let selected,anchor=null,planned=null,timer,notice,fade,attempt=0,lastWall,lastTick;
const current=()=>selected||system();
function utc(){return anchor?anchor.base+performance.now():Date.now()}
window.timerClock=()=>{
  const city=current();
  return {now:utc(),zone:city.zone,city:city.name,twelve:$('format').value==='12'};
};
function notify(message){
  clearTimeout(notice);$('feedback').textContent=message;$('status').hidden=true;
  notice=setTimeout(()=>{$('feedback').textContent='';$('status').hidden=false},2400);
}
const dateFormat=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
// Include the calendar date so crossing midnight or the date line keeps the correct sign.
function difference(from,to){
  const minutes=(to.date-from.date)/60000+(+to.hour-from.hour)*60+(+to.minute-from.minute);
  if(!minutes)return 'Same time';
  const n=Math.abs(minutes);
  return [n>=60?Math.floor(n/60)+'h':'',n%60?n%60+'m':'',minutes>0?'ahead':'behind'].filter(Boolean).join(' ');
}
function render(){
  clearTimeout(timer);
  const city=current(),live=utc(),time=planned??live,p=Clock.parts(city.zone,time);
  const twelve=$('format').value==='12',seconds=$('seconds').checked;
  const label=Clock.display(p,twelve,seconds);
  const title=(document.body.hasAttribute('data-time-up')?'Time’s up · ':'')+Clock.display(p,twelve)+' · '+city.name+(planned===null?'':' · Preview');
  if(document.title!==title)document.title=title;
  $('place').firstElementChild.textContent=city.name;
  $('place').title=city.zone+' · '+city.country;
  const saved=favorites.includes(city.id);
  $('save').hidden=!catalog.has(city.id);
  $('save').setAttribute('aria-pressed',saved);
  $('save').setAttribute('aria-label',saved?'Remove favorite':'Save city');
  $('clock').className=(seconds?'':'no-seconds')+(twelve?' twelve':'');
  const [digits,period]=label.split(' ');
  $('clock').innerHTML=digits.split(':').join('<span class="sep"></span>')+(period?'<small>'+period+'</small>':'');
  $('clock').setAttribute('aria-label',label);
  $('date').innerHTML=(planned===null?'':'<em>Preview</em> ')+dateFormat.format(p.date)+'<span>'+p.offset+'</span>';
  const list=favorites.map(id=>catalog.get(id));
  const key=JSON.stringify([favorites,Math.floor(time/60000),city.id,p.date,twelve]);
  if($('cities').dataset.key!==key){
    $('cities').dataset.key=key;
    const focus=document.activeElement.dataset.city;
    $('cities').replaceChildren(...list.map(c=>{
      const v=Clock.parts(c.zone,time),diff=(v.date-p.date)/86400000;
      const day=diff===0?'':diff===1?'Tomorrow':diff===-1?'Yesterday':(diff>0?'+':'')+diff+' days';
      const b=document.createElement('button');b.className='city';b.dataset.city=c.id;
      b.innerHTML='<span class="name">'+icon(+v.hour>=6 && +v.hour<18?'sun':'moon')+c.name+'</span>'+
        '<span class="reading"><b>'+Clock.display(v,twelve)+'</b><span class="day">'+day+'</span></span><small>'+v.offset+' · '+difference(p,v)+'</small>';
      b.onclick=()=>choose(c);return b;
    }));
    if(!list.length){
      const add=document.createElement('button');add.textContent='Find a city to save ☆';add.onclick=picker;$('cities').append(add);
    }
    if(focus)[...$('cities').children].find(b=>b.dataset.city===focus)?.focus({preventScroll:true});
  }
  if(anchor){
    const delta=(live-Date.now())/1000;
    $('details').textContent=(pagesClock?'GitHub Pages time estimate · ±':'Network time · estimated ±')+Math.ceil(anchor.error+(performance.now()-anchor.at)*0.0001)+' ms. Device clock is '+Math.abs(delta).toFixed(1)+' s '+(delta>0?'behind.':'ahead.');
  }
  if($('picker').open && +$('results').dataset.minute!==Math.floor(time/60000)){
    const box=$('results'),index=[...box.children].indexOf(document.activeElement),scroll=box.scrollTop;
    search();box.scrollTop=scroll;box.children[index]?.focus({preventScroll:true});
  }
  const interval=seconds&&!document.hidden?1000:60000;
  if(planned===null)timer=setTimeout(tick,interval-live%interval+8);
}
function tick(){
  if(anchor && Math.abs((Date.now()-lastWall)-(performance.now()-lastTick))>1500){anchor=null;sync()}
  lastWall=Date.now();lastTick=performance.now();render();
}
function choose(c){
  selected=c;
  if(!$('planner').hidden) fillMeeting();
  try{history.replaceState(null,'',location.href.split('#')[0]+(c?'#'+encodeURIComponent(c.id):''))}catch{}
  if($('picker').open)$('picker').close();
  render();
}
function route(){
  let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{}
  selected=catalog.get(id);
  if(location.hash && !selected)notify('Unknown city · showing system time');
  render();
}
function search(){
  const q=Clock.normalize($('query').value.trim());
  const results=[...catalog.values()].filter(c=>c.terms.includes(q));
  function rank(c){
    if(Clock.normalize(c.name)===q)return -2;
    if(Clock.normalize(c.zone)===q && c.name===c.zone.split('/').at(-1).replaceAll('_',' '))return -1;
    return c.terms.indexOf(q);
  }
  if(q)results.sort((a,b)=>rank(a)-rank(b));
  const time=planned??utc(), origin=Clock.parts(current().zone,time);
  $('results').replaceChildren(...results.map(c=>{
    const b=document.createElement('button');b.textContent=c.name;
    const small=document.createElement('small');small.textContent=c.country+' · '+c.zone;
    const local=Clock.parts(c.zone,time);
    const left=document.createElement('span');left.textContent=c.name;left.append(small);
    const right=document.createElement('span');
    right.textContent=Clock.display(local,$('format').value==='12');
    const diff=document.createElement('small');diff.textContent=difference(origin,local);right.append(diff);
    b.replaceChildren(left,right);b.onclick=()=>choose(c);return b;
  }));
  if(!results.length)$('results').textContent='No cities found. Try a country or zone.';
  $('results').scrollTop=0;
  $('results').dataset.minute=Math.floor(time/60000);
}
function picker(){$('query').value='';search();$('picker').showModal();$('query').focus()}
$('query').oninput=search;
$('picker').onkeydown=e=>{
  const row=document.activeElement;
  if(e.key==='Enter' && row===$('query') && !e.isComposing){
    // Closing the dialog restores focus to Find. Don't also activate it with Enter.
    e.preventDefault();
    $('results').firstElementChild?.click();
  }
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    (row===$('query')?$('results').firstElementChild:e.key==='ArrowUp'?row.previousElementSibling||$('query'):row.nextElementSibling)?.focus();
  }
};
$('find').onclick=$('place').onclick=picker;
document.onkeydown=e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')){e.preventDefault();picker()}};
$('local').onclick=()=>{reset();choose(null)};
$('save').onclick=()=>{
  const c=current();favorites=favorites.includes(c.id)?favorites.filter(id=>id!==c.id):[...favorites,c.id];
  persist();render();
};
function readings(){
  const city=system();
  const stamp=utc=>{
    const p=Clock.parts(city.zone,utc);
    return p.month+'/'+p.day+' · '+Clock.display(p,$('format').value==='12',true);
  };
  const wall=Date.now(),network=utc();
  $('raw').textContent=stamp(wall);
  $('corrected').textContent=anchor?stamp(network):'Unavailable';
  $('readings').title=city.zone;
}
let deviceTimer;
$('settings').onclick=$('status').onclick=$('device').onclick=()=>{
  readings();$('prefs').showModal();
  deviceTimer=setInterval(readings,1000);
};
$('prefs').onclose=()=>clearInterval(deviceTimer);
document.querySelectorAll('dialog [data-icon=close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
for(const k of ['theme','format','seconds'])$(k).onchange=()=>{appearance();persist();render()};
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notify('Fullscreen unavailable')}
};
document.onfullscreenchange=()=>$('full').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Fullscreen');
function reset(){
  $('planner').hidden=true;$('compare').setAttribute('aria-pressed',false);
  planned=null;render();
}
function fillMeeting(){
  const city=current();
  $('targetZone').textContent=city.name;
  $('meeting').value=Clock.wall(Clock.parts(city.zone,planned??utc()));
  resolveMeeting(false);
}
function resolveMeeting(apply){
  const input=$('meeting'), city=current();
  const times=input.validity.valid?Clock.instants(city.zone,input.value):[];
  $('problem').textContent=times.length?'':!input.value||!input.validity.valid?'Enter a valid date and time.':'This local time is skipped by a clock change. Pick another time.';
  $('fold').hidden=times.length<2;
  $('fold').replaceChildren(...times.map(t=>new Option(Clock.parts(city.zone,t).offset,String(t))));
  if(apply)planned=times[0]??null;
  if(planned!==null)$('fold').value=String(planned);
  render();
}
$('compare').onclick=()=>{
  if(!$('planner').hidden)return reset();
  $('planner').hidden=false;$('compare').setAttribute('aria-pressed',true);fillMeeting();$('meeting').focus();
};
$('meeting').oninput=()=>resolveMeeting(true);
$('fold').onchange=()=>{planned=Number($('fold').value);render()};
$('now').onclick=reset;
async function copy(value){
  try{await navigator.clipboard.writeText(value);notify('Copied')}
  catch{$('text').value=value;$('manual').showModal();$('text').select()}
}
$('copy').onclick=()=>{
  const c=current(),p=Clock.parts(c.zone,planned??utc());
  copy(c.name+' · '+dateFormat.format(p.date)+' · '+Clock.display(p,$('format').value==='12',$('seconds').checked)+' '+p.offset+' ('+c.zone+')');
};
$('share').onclick=()=>{
  if(location.protocol==='file:')return notify('Open the web preview to share a link');
  copy(location.origin+location.pathname+'#'+encodeURIComponent(current().id));
};
const endpoint=document.querySelector('meta[name=time-service]').content;
const pagesClock=!endpoint && location.protocol==='https:' && location.hostname.endsWith('.github.io');
const canSync=!!endpoint || pagesClock;
// HTTP dates have whole-second precision. Bound the offset by the overlap
// of fresh response intervals and require the server clock to advance.
async function pagesEstimate(id){
  const samples=[];
  for(let i=0;i<5 && id===attempt;i++){
    if(i)await new Promise(resolve=>setTimeout(resolve,370));
    const url=new URL('./check-time.svg',location.href);
    url.searchParams.set('n',crypto.randomUUID());
    const start=performance.now();
    const res=await fetch(url,{method:'HEAD',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
    const end=performance.now(), stamp=Date.parse(res.headers.get('Date'));
    // Pages can serve cached bytes with a fresh Date header. Reject a
    // frozen Date through the progression and interval checks below.
    if(!res.ok || !Number.isFinite(stamp) || end-start>2500)continue;
    samples.push({stamp,low:stamp-end,high:stamp+1000-start});
    if(samples.length<3 || stamp<=samples[0].stamp)continue;
    const low=Math.max(...samples.map(s=>s.low)), high=Math.min(...samples.map(s=>s.high));
    if(high>=low && high-low<1700)return {base:(low+high)/2,error:(high-low)/2+5};
  }
  throw Error('No fresh server time');
}
function unverified(){
  anchor=null;$('status').className='warn';$('status').textContent='Device time · unverified';
  $('details').textContent=canSync?'Time check failed. Using the device clock until the next successful check.':'This standalone copy uses your device clock. Open the network preview for synchronized time.';
  render();
}
async function sync(){
  const id=++attempt;
  clearTimeout(fade);
  if(!canSync || !navigator.onLine)return unverified();
  const samples=[];
  let estimate;
  if(pagesClock){
    try{estimate=await pagesEstimate(id)}catch{if(id===attempt)unverified();return}
  }else for(let i=0;i<5 && id===attempt;i++){
    try{
      const nonce=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
      const url=new URL(endpoint,location.href);
      if(url.protocol!=='https:' && url.origin!==location.origin)throw Error();
      url.searchParams.set('n',nonce);
      const start=performance.now();
      const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3500)});
      if(!res.ok)break;
      const data=await res.json();
      samples.push(Clock.sample(data,nonce,start,performance.now()));
    }catch{continue}
  }
  if(id!==attempt)return;
  const recovering=!anchor;
  try{anchor={...(estimate||Clock.select(samples)),at:performance.now()}}catch{return unverified()}
  lastWall=Date.now();lastTick=performance.now();
  const delta=(utc()-Date.now())/1000;
  if(recovering || !$('status').classList.contains('fade')){
    $('status').className='';
    $('status').textContent=Math.abs(delta)<anchor.error/1000?'Within estimated clock uncertainty':(pagesClock?'Device clock about ':'Device clock ')+Math.abs(delta).toFixed(1)+' s '+(delta>0?'behind':'ahead');
    fade=setTimeout(()=>$('status').className='fade',5000);
  }
  render();
}
$('sync').onclick=async()=>{
  $('sync').disabled=true;
  $('sync').textContent='Checking…';
  try{await sync();readings()}
  finally{$('sync').textContent='Check again';$('sync').disabled=false}
};
window.onhashchange=route;
document.onvisibilitychange=()=>{
  if(document.hidden)return render();
  const before=attempt;
  tick();
  if(before===attempt && (!anchor || performance.now()-anchor.at>60000))sync();
};
window.onpageshow=e=>{if(e.persisted){tick();sync()}};
window.ononline=window.onoffline=sync;
$('sync').hidden=!canSync;
if(canSync)setInterval(()=>{if(!document.hidden)sync()},pagesClock?300000:60000);
route();sync();