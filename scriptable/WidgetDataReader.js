// Read-only projections for future HUD migrations; no provider calls.
function readViews(core,hub,now=Date.now()){
  const loc=hub.read("observer.v1",core.policies.location);
  if(!core.usableObserver(loc,now))return {location:loc.status,weather:null,solar:null,alerts:null};
  const weather=hub.read(core.weatherKey(loc.value),core.policies.weather);
  const alerts=hub.read(core.alertsKey(loc.value),core.policies.alerts);
  return {location:loc.status==="fresh"?"fresh":"saved",observer:loc.value,weather,
    solar:weather.status==="fresh"?core.nextSolar(weather.value,now):null,
    alerts:{...alerts,value:alerts.status==="fresh"?core.activeAlerts(alerts.value,now):null}};
}
module.exports={readViews};
