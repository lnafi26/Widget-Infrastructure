// Pure calculation facade. Reviewed, version-pinned Astronomy Engine is injected by caller.
function validObserver(p){return p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;}
function horizontal(A,name,date,p){
  if(!validObserver(p)||!Number.isFinite(date.getTime())||!A.Body[name])throw Error("invalid astronomy input");
  const o=new A.Observer(p.lat,p.lon,0),t=A.MakeTime(date),q=A.Equator(A.Body[name],t,o,true,true),h=A.Horizon(t,o,q.ra,q.dec,"normal");
  if(!Number.isFinite(h.altitude)||!Number.isFinite(h.azimuth)||Math.abs(h.altitude)>90||h.azimuth<0||h.azimuth>=360)throw Error("invalid sky position");
  return {alt:h.altitude,az:h.azimuth};
}
function phaseName(angle){
  if(!Number.isFinite(angle)||angle<0||angle>=360)throw Error("invalid phase angle");
  // Lunar V5 display thresholds: <=0.5% / >=99.5% geometric light,
  // and +/-3 degrees around either quarter. Shared with the countdown.
  const light=50*(1-Math.cos(angle*Math.PI/180));
  if(light<=0.5)return "New Moon";
  if(light>=99.5)return "Full Moon";
  if(Math.abs(angle-90)<=3)return "First Quarter";
  if(Math.abs(angle-270)<=3)return "Last Quarter";
  if(angle<90)return "Waxing Crescent";
  if(angle<180)return "Waxing Gibbous";
  if(angle<270)return "Waning Gibbous";
  return "Waning Crescent";
}
function nextPhaseLabel(A,date){
  const now=date.getTime(),hour=3600000,minute=60000;
  const name=phaseName(A.MoonPhase(date));
  let lower=now,upper=now+hour,next=null;
  for(let i=0;i<240;i++){
    next=phaseName(A.MoonPhase(new Date(upper)));
    if(next!==name)break;
    lower=upper;upper+=hour;next=null;
  }
  if(!next)return null;
  while(upper-lower>minute){
    const mid=(lower+upper)/2;
    if(phaseName(A.MoonPhase(new Date(mid)))===name)lower=mid;
    else upper=mid;
  }
  return {name:next,at:upper};
}
function moon(A,date,p=null){
  const angle=A.MoonPhase(date),illum=A.Illumination(A.Body.Moon,date).phase_fraction;
  if(!Number.isFinite(illum)||illum<0||illum>1)throw Error("invalid illumination");
  const result={phase:phaseName(angle),angle,illumination:illum,at:date.getTime(),moonrise:null,moonset:null,position:null};
  if(validObserver(p)){
    result.position=horizontal(A,"Moon",date,p);
    const o=new A.Observer(p.lat,p.lon,0);
    for(const [key,dir] of [["moonrise",1],["moonset",-1]]){
      const event=A.SearchRiseSet(A.Body.Moon,o,dir,date,2),ms=event?.date?.getTime();
      if(Number.isFinite(ms)&&ms>date.getTime()&&ms<=date.getTime()+2*86400000)result[key]=ms;
    }
  }
  return result;
}
module.exports={horizontal,moon,phaseName,nextPhaseLabel};
