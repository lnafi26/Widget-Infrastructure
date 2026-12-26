// Pure presentation adapter for both user-owned weather HUD layouts.
// All time values from the shared hub are UTC Unix seconds; use the forecast zone for display.
const MIN=60000;
function parts(sec,zone){
  const fields=new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(sec*1000));
  return Object.fromEntries(fields.map(p=>[p.type,p.value]));
}
function dateKey(sec,zone){
  const p=parts(sec,zone);return p.year+"-"+p.month+"-"+p.day;
}
function clock(sec,zone){
  const p=parts(sec,zone),h=Number(p.hour);
  return (h%12||12)+":"+p.minute+(h<12?"a":"p");
}
function temp(n){return Number.isFinite(n)?Math.round(n)+"°":"—";}
function condition(n,day,tactical=false){
  if(n===0)return day?"Sunny":"Clear";
  if(n===1)return day?"Mostly sunny":"Mostly clear";
  if(n===2)return "Partly cloudy";
  if(n===3)return tactical?"Overcast":"Cloudy";
  if(n===45||n===48)return "Fog";
  if(n>=51&&n<=57)return "Drizzle";
  if(n===66||n===67)return "Freezing rain";
  if(n>=61&&n<=65)return "Rain";
  if(n>=71&&n<=77)return "Snow";
  if(n>=80&&n<=82)return tactical?"Showers":"Rain showers";
  if(n===85||n===86)return tactical?"Snow showers":"Snow showers";
  if(n>=95&&n<=99)return "Thunderstorms";
  return "Unknown";
}
function rainInfo(d,now){
  const m=d.precipitation;
  if(!Array.isArray(m))return null;
  // The provider amounts are mm for the 15 minutes ending at each timestamp.
  const i=m.findIndex(x=>x.time>now);if(i<0)return null;
  const next=m.slice(i,i+16);
  if(next.length<8||next[0].time-now>900||
    next.some((x,j)=>j>0&&x.time-next[j-1].time!==900)||
    next.slice(0,8).some(x=>!Number.isFinite(x.mm)))return null;
  const values=next.map(x=>x.mm),times=next.map(x=>x.time);
  const wet=v=>Number.isFinite(v)&&v>=0.05;
  const n=d.current.code,snowy=(n>=71&&n<=77)||n===85||n===86;
  const raining=(n>=61&&n<=67)||(n>=80&&n<=82)||n>=95;
  const kind=snowy?"Snow":raining?"Rain":"Precip";
  const first=values.findIndex(wet);
  if(!snowy&&!raining&&(first<0||first>=4))return null;
  let label;
  if(first<0){
    // Unknown trailing intervals cannot support an "easing" claim.
    if(values.some(v=>!Number.isFinite(v)))return null;
    label="Easing soon";
  }else if((snowy||raining)&&first>0)label="Easing soon";
  else if(first>0)label=kind+" ~"+Math.max(1,Math.round((times[first]-900-now)/60))+"m";
  else{
    const end=values.findIndex((v,j)=>j>0&&v===0&&values[j+1]===0&&values.slice(0,j+2).every(Number.isFinite));
    label=end>=0?"Dry ~"+Math.max(1,Math.round((times[end]-900-now)/60))+"m":kind+" ongoing";
  }
  return {values:values.slice(0,8),label};
}
function bestAlert(views,now){
  if(views?.alerts?.status!=="fresh"||!Array.isArray(views.alerts.value))return null;
  const rank={Extreme:4,Severe:3,Moderate:2,Minor:1};
  return views.alerts.value.filter(a=>Number.isFinite(a.until)&&a.until>now)
    .sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0)||
      Number(/warning/i.test(b.event))-Number(/warning/i.test(a.event))||
      Number(/watch/i.test(b.event))-Number(/watch/i.test(a.event)))[0]||null;
}
function present(views,now=Date.now(),tactical=false,scheduled=now+5*MIN){
  const result={location:views?.location||"missing",weather:"missing",alertStatus:"unavailable",alert:null,rain:null,solar:null,hl:null,main:null,refreshAt:scheduled};
  if(!["fresh","saved"].includes(result.location))return result;
  result.alertStatus=views.alerts?.status==="fresh"&&Array.isArray(views.alerts.value)?"available":"unavailable";
  const alert=bestAlert(views,now);
  if(alert){result.alert={event:alert.event,until:alert.until,label:null};
    const p=views.observer;
    if(p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon))result.alert.url="https://forecast.weather.gov/MapClick.php?lat="+encodeURIComponent(p.lat)+"&lon="+encodeURIComponent(p.lon);result.refreshAt=Math.min(result.refreshAt,alert.until);}
  const w=views.weather,d=w?.value;
  // Last known values may be shown, clearly labelled, for up to 90 minutes; never for an expired observer.
  if(!d||!["fresh","stale"].includes(w.status)||!Number.isFinite(w.sourceAt)||!Number.isFinite(w.fetchedAt)||w.sourceAt>now||w.fetchedAt>now||
    now-Math.min(w.sourceAt,w.fetchedAt)>90*MIN)return result;
  const sec=now/1000,zone=d.timezone,today=dateKey(sec,zone);
  const daily=d.daily.find(x=>dateKey(x.time,zone)===today);
  const stale=w.status!=="fresh";
  const day=!stale&&daily&&Number.isFinite(daily.sunrise)&&Number.isFinite(daily.sunset)?sec>=daily.sunrise&&sec<daily.sunset:d.current.isDay===1;
  result.weather=w.status;
  result.main=temp(d.current.temperature)+"F · "+condition(d.current.code,day,tactical)+(stale||result.location==="saved"?"*":"");
  if(daily)result.hl="H "+temp(daily.high)+(tactical?"  L ":" · L ")+temp(daily.low);
  if(alert){
    const expiry=alert.until/1000;
    result.alert.label=(alert.untilKind==="Expires"?"Expires ":alert.untilKind==="Until"?"Until ":"Ends by ")+clock(expiry,zone)+(dateKey(expiry,zone)!==today?" +day":"");
  }
  if(!stale){
    const solar=views.solar;
    if(solar&&["sunrise","sunset"].includes(solar.kind)&&solar.time>sec){
      result.solar=(solar.kind==="sunrise"?"Sunrise":"Sunset")+" · "+clock(solar.time,zone)+(dateKey(solar.time,zone)!==today?" tmrw":"");
      result.refreshAt=Math.min(result.refreshAt,solar.time*1000);
    }
    result.rain=rainInfo(d,sec);
    const midnight=d.daily.find(x=>x.time>sec);
    if(midnight)result.refreshAt=Math.min(result.refreshAt,midnight.time*1000);
  }
  result.refreshAt=Math.max(now+30000,result.refreshAt);
  return result;
}
module.exports={present,clock,dateKey,rainInfo};
