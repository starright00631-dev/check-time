const Clock = (() => {
  const cached=new Map();
  function parts(zone,utc){
    if(!cached.has(zone)) cached.set(zone,new Intl.DateTimeFormat('en-US',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',
      minute:'2-digit',second:'2-digit',timeZoneName:'longOffset'
    }));
    const p=Object.fromEntries(cached.get(zone).formatToParts(utc).map(a=>[a.type,a.value]));
    p.date=Date.UTC(+p.year,+p.month-1,+p.day);
    p.offset=p.timeZoneName.replace('GMT','UTC').replace('UTC-','UTC−');
    return p;
  }
  function display(p,twelve,seconds=false){
    const hh=twelve?String(+p.hour%12||12):p.hour;
    return hh+':'+p.minute+(seconds?':'+p.second:'')+(twelve?(+p.hour<12?' AM':' PM'):'');
  }
  function sample(data,nonce,start,end){
    const {received,sent,healthy,uncertainty}=data;
    const lag=end-start-(sent-received);
    if(data.nonce!==nonce || healthy!==true || ![received,sent,uncertainty,lag].every(Number.isFinite)
        || received>sent || uncertainty<0 || uncertainty>1500 || lag< -2 || lag>2500 ||
        sent<1577836800000 || sent>4102444800000) throw Error('Invalid sample');
    return {base:sent+Math.max(lag,0)/2-end,error:uncertainty+Math.max(lag,0)/2+1};
  }
  function select(samples){
    const consistent=samples.filter(a=>samples.filter(b=>Math.abs(a.base-b.base)<=a.error+b.error+5).length>=3);
    if(!consistent.length) throw Error('Insufficient agreement');
    return consistent.sort((a,b)=>a.error-b.error)[0];
  }
  const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('_',' ');
  function wall(p){return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute}
  // Try the offsets on either side of a transition. Verify every candidate in the city.
  function instants(zone,value){
    const nominal=Date.parse(value+':00Z');
    if(!Number.isFinite(nominal))return [];
    const candidates=new Set();
    for(const at of [nominal-86400000,nominal,nominal+86400000]){
      const local=Date.parse(wall(parts(zone,at))+':00Z');
      const utc=nominal-(local-at);
      if(wall(parts(zone,utc))===value)candidates.add(utc);
    }
    return [...candidates].sort((a,b)=>a-b);
  }
  return {parts,display,sample,select,normalize,wall,instants};
})();
if(typeof module!=='undefined')module.exports=Clock;