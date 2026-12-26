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
  // Quarter labels are approximate ±6° windows; intervening phases retain direction.
  if(angle<=6||angle>=354)return "New Moon";
  if(angle<84)return "Waxing Crescent";
  if(angle<=96)return "First Quarter";
  if(angle<174)return "Waxing Gibbous";
  if(angle<=186)return "Full Moon";
  if(angle<264)return "Waning Gibbous";
  if(angle<=276)return "Last Quarter";
  return "Waning Crescent";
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
module.exports={horizontal,moon,phaseName};
