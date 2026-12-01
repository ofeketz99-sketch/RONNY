function ronnyGoBack(){
 const item=ronnyDrawerHistory.pop();
 if(!item){ronnyBackState();return}
 $('drawer-title').textContent=item.title;$('drawer-kicker').textContent=item.kicker;
 $('drawer-subtitle').textContent=item.subtitle;
 $('drawer-body').replaceChildren(...item.body);$('drawer-footer').replaceChildren(...item.footer);
 $('drawer').dataset.resizable=item.resizable;
 $('drawer-body').scrollTop=item.scrollTop;ronnyBackState();refreshIcons();
}
let pendingPointCommit=null;function closeDrawer(){ronnyDrawerHistory.length=0;ronnyBackState();setSavedPreviewMode(false);savedPlacePreviewLayer?.clearLayers();if($('drawer')?.classList.contains('open')){const fallback=innerWidth<=760?($('planner').classList.contains('show-mobile')?'plan':'map'):(document.querySelector('.app')?.classList.contains('planner-collapsed')?null:'plan');setRail(fallback)}if(pendingPointCommit){const flush=pendingPointCommit;pendingPointCommit=null;flush()}$('drawer').classList.remove('open');$('drawer-backdrop').classList.remove('open');currentEdit=null}
function openDrawer(title,kicker,subtitle,body,footer,resizable=false){
 if($('drawer')?.classList.contains('open')){
  ronnyDrawerHistory.push({title:$('drawer-title').textContent,kicker:$('drawer-kicker').textContent,subtitle:$('drawer-subtitle').textContent,body:Array.from($('drawer-body').childNodes),footer:Array.from($('drawer-footer').childNodes),resizable:$('drawer').dataset.resizable,scrollTop:$('drawer-body').scrollTop});
  if(ronnyDrawerHistory.length>16)ronnyDrawerHistory.shift();
 }
 ronnyBackState();
 setSavedPreviewMode(false);savedPlacePreviewLayer?.clearLayers();if(pendingPointCommit){const flush=pendingPointCommit;pendingPointCommit=null;flush()}$('drawer-title').textContent=title;$('drawer-kicker').textContent=kicker;$('drawer-subtitle').textContent=subtitle;$('drawer-body').innerHTML=body;$('drawer-footer').innerHTML=footer;$('drawer').dataset.resizable=resizable?'true':'false';$('drawer').classList.add('open');$('drawer-backdrop').classList.add('open');ronnyBackState();refreshIcons()}
function openGoogleStreetView(lat,lng){window.open(googleLink(lat,lng),'_blank','noopener,noreferrer')}
function googleLink(lat,lng){return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(lat+','+lng)}`}
function googleIframe(lat,lng){const k=state.settings.googleKey?.trim();return k?`<iframe loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen title="Google Street View" src="https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(k)}&location=${encodeURIComponent(lat+','+lng)}&heading=0&pitch=0&fov=80"></iframe>`:''}
function streetBody(lat,lng){const iframe=googleIframe(lat,lng);return `<div class="streetview">${iframe||`<div class="street-placeholder">${icon('scan-eye','icon')}<strong>תצוגת Street View</strong><p>אפשר לפתוח את תצוגת הרחוב בגוגל ללא מפתח API דרך הקישור שמתחת. להטמעה בתוך RONNY דרוש מפתח Google Maps Embed API.</p><button class="btn" id="configure-google">${icon('key-round')} חיבור גוגל</button></div>`}</div><a href="${googleLink(lat,lng)}" class="drawer-link" target="_blank" rel="noopener noreferrer">${icon('external-link')} פתיחה ב־Google Street View</a>`}
function openStreetView(lat,lng){openDrawer('תצוגת רחוב','STREET VIEW','תצוגת הרחוב של הנקודה שבחרת',streetBody(lat,lng),`<button class="btn" id="drawer-back">${icon('arrow-right')} חזרה</button><button class="btn btn-primary" id="street-add">${icon('plus')} הוסף עצירה כאן</button>`);$('configure-google')?.addEventListener('click',()=>openSettings('google'));$('street-add').onclick=()=>openStopForm(null,{lat,lng});$('drawer-back').onclick=closeDrawer}
const reverseNameCache=new Map();
async function nameNewPointByLocation(stopId,lat,lng){
 const key=`${lat.toFixed(4)},${lng.toFixed(4)}`;
 let choice=reverseNameCache.get(key);
 if(choice===undefined){
  try{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6000);
   try{const qs=new URLSearchParams({lat:lat.toFixed(6),lon:lng.toFixed(6),radius:'0.3',limit:'5',lang:'he'});
    const resp=await fetch('https://photon.komoot.io/reverse?'+qs,{signal:ctl.signal});if(!resp.ok)throw Error('reverse unavailable');
    const json=await resp.json();
    const candidates=(json.features||[]).filter(f=>Array.isArray(f.geometry?.coordinates));
    candidates.sort((a,b)=>kmBetween([lat,lng],[+a.geometry.coordinates[1],+a.geometry.coordinates[0]])-kmBetween([lat,lng],[+b.geometry.coordinates[1],+b.geometry.coordinates[0]]));
    choice='';for(const candidate of candidates){const p=candidate.properties||{};const meters=kmBetween([lat,lng],[+candidate.geometry.coordinates[1],+candidate.geometry.coordinates[0]]);
     if(meters>300)continue;const label=String(p.name||p.street||p.district||p.city||'').trim();if(label&&label.length<95){choice=label;break;}}
   }finally{clearTimeout(timer)}
  }catch(e){choice=''}
  if(reverseNameCache.size>=90)reverseNameCache.delete(reverseNameCache.keys().next().value);
  reverseNameCache.set(key,choice);
 }
 const found=getStop(stopId);
 if(!found||!found.stop.autoPlaceName||!choice||['start','end'].includes(found.stop.type))return;
 found.stop.name=choice;found.stop.autoPlaceName=true;found.stop.autoViaName=false;save();renderSchedule();renderMarkers();
 const active=$('point-quick');if(active?.classList.contains('open')&&active.dataset.id===stopId){const field=active.querySelector('#quick-name');if(field&&field.value===types[found.stop.type]?.name)field.value=choice;}
}
function createPointAtCurrentLevel(point,type,role=null,draft=null){
 if(planningResolution==='day'){createPointAndEdit(point,type,role,draft);return}
 const pointId=addOutlinePoint(point,point.name||types[type]?.name||'יעד',type);
 if(pointId){
  editOutlinePoint(pointId);
 }
}
function createPointAndEdit(point,type,role=null,draft=null){
 const lat=+point.lat,lng=+point.lng;
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return;
 const day=state.days[selectedDay];if(!day)return;
 if(!endpointChoiceAllowed(type,selectedDay)){toast('כבר קיימת נקודת התחלה או סיום ליום זה');return;}
 const newStop={id:uid(),name:point.name||types[type]?.name||'נקודה',autoPlaceName:!point.name&&type!=='note',autoViaName:false,type,time:type==='start'?tripDefaultDepartureTime():findNextTime(),duration:(isMapOnlyPoint({type})||['start','end','via','walkStart','walkTurn','walkEnd'].includes(type))?0:(type==='parking'?15:60),cost:0,lat,lng,description:'',notes:'',segmentId:''};
 if(draft){
  newStop.name=draft.name;newStop.autoPlaceName=false;
  newStop.description=String(draft.description||'');
  if(!isMapOnlyPoint({...newStop,role})&&Number.isFinite(draft.duration)&&!['start','end','via'].includes(type))newStop.duration=draft.duration;
  if(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft.time||''))newStop.time=draft.time;
 }
 const replaced=false;
 if(type==='walkTurn'){
  const routes=day.stops.filter(p=>!isMapOnlyPoint(p));
  const finish=[...routes].reverse().find(p=>p.type==='walkEnd');
  if(finish&&routes.some(p=>p.type==='walkStart')){
   day.stops.splice(day.stops.indexOf(finish),0,newStop);
  }else day.stops.push(newStop);
 }else day.stops.push(newStop);
 if(role&&TripModel.canSwitchRole(newStop)){const wasMapOnly=isMapOnlyPoint(newStop);TripModel.setRole(newStop,role);ronnyPlaceAfterRoleChange(selectedDay,newStop,wasMapOnly)}
 positionRouteEndpoints(day);if(type==='start')day.departureUsesDefault=!draft?.time;syncWalkingLoops(day);
 if(draft&&!isMapOnlyPoint(newStop)){
  const route=routeStopsForDay(selectedDay),index=route.findIndex(p=>p.id===newStop.id);
  if(index>0&&draft.incomingProfile&&type!=='walkStart')newStop.leg={fromId:route[index-1].id,mode:'auto',label:'',path:[],viaPoints:[],minutes:null,profile:draft.incomingProfile};
  const next=route[index+1];
  if(next&&draft.outgoingProfile&&type!=='walkStart'&&(!next.leg||next.leg.mode==='auto'))next.leg={fromId:newStop.id,mode:'auto',label:'',path:[],viaPoints:[],minutes:null,profile:draft.outgoingProfile};
  if(draft.time){
   if(type==='start')day.timeAnchor={stopId:newStop.id,kind:'departure',time:draft.time};
   else if(type==='walkStart')day.timeAnchor={stopId:newStop.id,kind:'arrival',time:draft.time};
   else if(!['end'].includes(type))newStop.timeLock=draft.time;
   day.scheduleEnabled=true;
  }
 }
 selectedStop=newStop.id;if(!isMapOnlyPoint(newStop)){invalidate();retimeAfterOrderChange(selectedDay)}save();renderAll();
 // Deliberately leave map center + zoom untouched on point insertion.
 openPointQuick(newStop.id);
 if(!point.name)nameNewPointByLocation(newStop.id,lat,lng);
 if(replaced)toast('נקודת '+(type==='start'?'ההתחלה':'הסיום')+' הקודמת הפכה לנקודת מעבר');
}
function openStopForm(id=null,point=null,chosenType=null,justCreated=false){
 if(!id){
  // Phone: the picker opens over the map, so switch to the map first.
  if(ronnyIsPhone()&&$('planner').classList.contains('show-mobile')){showMap();setTimeout(()=>openStopForm(null,point,chosenType,justCreated),300);return}
  const p=point||map?.getCenter();if(!p)return;
  if(chosenType){createPointAndEdit(p,chosenType);return;}
  showPointTypeTree(p);return;
 }
 const found=getStop(id);if(!found)return;
 currentEdit=id;const s=found.stop;
 const segs=state.days[found.day]?.segments||[];
 const body=`<div class="api-intro"><strong>הגדרות מתקדמות לנקודה</strong><p>עריכת השם, התיאור, הצבע והזמנים מתבצעת ישירות בלחיצה על הנקודה במפה. כאן אפשר לשנות שיוך ליום, עלות וקואורדינטות.</p></div>
 <form id="stop-form" autocomplete="off">
 <div class="field"><label for="s-day">שיוך ליום</label><select id="s-day">${state.days.map((d,i)=>`<option value="${i}" ${i===found.day?'selected':''}>יום ${i+1} · ${esc(dayDate(i))}</option>`).join('')}</select></div>
 <div class="field"><label for="s-cost">עלות מתוכננת (₪)</label><input id="s-cost" type="number" min="0" value="${+s.cost||0}"></div>
 <div class="two-cols"><div class="field"><label for="s-lat">קו רוחב</label><input id="s-lat" type="number" step="any" min="-90" max="90" dir="ltr" value="${(+s.lat).toFixed(6)}"></div><div class="field"><label for="s-lng">קו אורך</label><input id="s-lng" type="number" step="any" min="-180" max="180" dir="ltr" value="${(+s.lng).toFixed(6)}"></div></div>
 <p class="coords-note">שינויים במיקום עשויים לגרום לחישוב מסלול מחדש. הצבע והזמנים אינם משתנים כאן.</p><div class="detail-saved" id="detail-save-state">נשמר אוטומטית</div></form>`;
 openDrawer('הגדרות מתקדמות','ADVANCED','שיוך ליום, עלות ומיקום',body,`<button class="btn btn-primary" id="finish-stop">${icon('check')} סיום</button>`,true);
 $('drawer-body').scrollTop=0;
 let timer=null;
 const commit=()=>{
  clearTimeout(timer);timer=null;
  const actual=getStop(id);if(!actual)return;
  const lat=Number($('s-lat')?.value),lng=Number($('s-lng')?.value);
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180)return;
  const targetDay=Number($('s-day').value);if(!state.days[targetDay])return;
  const cur=actual.stop;cur.cost=Math.max(0,Number($('s-cost').value)||0);if(cur.type==='start'&&(Number(cur.lat)!==lat||Number(cur.lng)!==lng))relocateConnectedDayOrigin(actual.day,{lat:Number(cur.lat),lng:Number(cur.lng)},{lat,lng});cur.lat=lat;cur.lng=lng;
  if(targetDay!==actual.day){
   state.days[actual.day].stops=state.days[actual.day].stops.filter(x=>x.id!==id);
   positionRouteEndpoints(state.days[actual.day]);enforceRouteEndpoints(state.days[targetDay],cur);
   state.days[targetDay].stops.push(cur);selectedDay=targetDay;viewScope='day';$('map-scope').value='day';
  }
  positionRouteEndpoints(state.days[targetDay]);
  if(!isMapOnlyPoint(cur)){retimeAfterOrderChange(targetDay);if(targetDay!==actual.day)retimeAfterOrderChange(actual.day)}
  const status=$('detail-save-state');if(status)status.textContent='נשמר';
  invalidate();save();renderAll();
 };
 const queue=()=>{const e=$('detail-save-state');if(e)e.textContent='שומר…';clearTimeout(timer);timer=setTimeout(commit,320)};
 pendingPointCommit=()=>{clearTimeout(timer);commit()};
 for(const inp of $('stop-form').querySelectorAll('input,select')){inp.addEventListener('input',queue);inp.addEventListener('change',commit)}
 $('stop-form').onsubmit=e=>{e.preventDefault();commit();closeDrawer()};
 $('finish-stop').onclick=()=>{commit();closeDrawer()};
}
function updateStreetPreview(){const lat=+$('s-lat').value,lng=+$('s-lng').value;if(!Number.isFinite(lat)||!Number.isFinite(lng))return;$('stop-street').innerHTML=streetBody(lat,lng);$('configure-google')?.addEventListener('click',()=>openSettings('google'))}
function findNextTime(){const list=stops();if(!list.length)return tripDefaultDepartureTime();const s=list[list.length-1],parts=(s.time||'09:00').split(':').map(Number),total=(parts[0]*60+parts[1]+(+s.duration||0)+40)%1440;return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`}
function openSettings(focus='trip'){
 // Draft all changes locally so Cancel / close doesn't alter the saved map bank.
 let draft=mapPrefs.enabledMaps.slice(),defaultStyle=mapPrefs.defaultStyle,selectedStyle=state.settings.mapStyle,quickDraft=mapPrefs.quickMaps.slice(),quickTargetSlot=0;
 const draftHome={...mapPrefs.home};
 const googleBody=`<div class="api-intro"><strong>Google — חיבור אופציונלי</strong><p>פתיחת Street View בטאב נפרד אינה מחייבת מפתח. רק הכיסוי הכחול והטמעה בתוך האתר מחייבים מפתח Google.</p></div>
 <div class="api-guide"><div class="api-guide-head"><strong>שכבת כיסוי Street View</strong></div><p>אם תרצה את שכבת הכיסוי של גוגל, הפעל Maps JavaScript API ו־Maps Embed API בחשבון Google Cloud.</p><a class="drawer-link" href="https://console.cloud.google.com/google/maps-apis/credentials" target="_blank" rel="noopener noreferrer">פתיחת Google Cloud ${icon('external-link')}</a><div class="field"><label for="google-key">מפתח Google (אופציונלי)</label><input id="google-key" dir="ltr" type="password" autocomplete="off" value="${esc(state.settings.googleKey||'')}" placeholder="AIza..."><button type="button" class="key-visibility" id="google-key-visibility">הצגת המפתח</button></div></div><p class="footnote">המפתח נשמר מקומית ואינו נכלל בייצוא הטיול.</p>`;
 const body=`<div class="settings-tabs" role="tablist" aria-label="קטגוריות הגדרות">
 <button class="settings-tab" id="settings-tab-trip" role="tab" aria-selected="false" aria-controls="settings-view-trip">${icon('route')} טיול</button>
 <button class="settings-tab active" id="settings-tab-maps" role="tab" aria-selected="true" aria-controls="settings-view-maps">${icon('layers-3')} בנק מפות</button>
 <button class="settings-tab" id="settings-tab-home" role="tab" aria-selected="false" aria-controls="settings-view-home">${icon('map-pin')} נקודת פתיחה</button>
 <button class="settings-tab" id="settings-tab-google" role="tab" aria-selected="false" aria-controls="settings-view-google">${icon('scan-eye')} Google</button></div>
 <section id="settings-view-trip" class="settings-view" role="tabpanel" hidden><div class="trip-setup-card"><strong>ברירת מחדל לאמצעי תנועה</strong><div class="field"><label for="trip-default-mode">אמצעי תחבורה בטיול הזה</label><select id="trip-default-mode">${Object.entries(TRAVEL_MODES).map(([k,v])=>`<option value="${k}" ${state.settings.travelMode===k?'selected':''}>${v}</option>`).join('')}</select></div><p class="footnote">רק מקטעים שלא הוגדר להם אמצעי תנועה משלהם יושפעו מהשינוי.</p></div>
 <div class="trip-setup-card"><strong>שעת יציאה ברירת מחדל</strong><div class="field"><label for="trip-default-departure">שעת יציאה לכל יום שלא נקבעה בו שעה ידנית</label><div class="ronny-time-control"><input id="trip-default-departure" class="ronny-time-input" type="text" inputmode="numeric" maxlength="5" autocomplete="off" value="${esc(tripDefaultDepartureTime())}" aria-label="שעת יציאה ברירת מחדל"><button class="ronny-time-trigger" type="button" aria-label="בחר שעת יציאה" title="בחר שעה">${icon('clock','small-icon')}</button></div></div><p class="footnote">ימים עם שעת יציאה או עוגן זמן ידניים לא ישתנו.</p></div>
  <div class="trip-setup-card"><strong>סיום המסלול כולו</strong><label class="ronny-loop-setting"><input type="checkbox" id="trip-round-loop" ${state.settings.tripLoop===true?'checked':''}><span class="ronny-loop-setting-icon">${pointSymbol('loop')}</span><span><strong>טיול מעגלי — חזרה לנקודת היציאה בסוף הטיול</strong><small>הדרך חזרה מחושבת רק אחרי התחנה האחרונה ביום האחרון, אל נקודת היציאה של היום הראשון. שונה מ״יום מעגלי״ שמחזיר בסוף יום מסוים.</small></span></label></div>
 <div class="trip-setup-card"><strong>מרכז המפה של הטיול</strong><div class="two-cols"><div class="field"><label for="trip-center-lat">קו רוחב</label><input id="trip-center-lat" type="number" dir="ltr" min="-90" max="90" step="any" value="${state.settings.startCenter?.lat??mapPrefs.home.lat}"></div><div class="field"><label for="trip-center-lng">קו אורך</label><input id="trip-center-lng" type="number" dir="ltr" min="-180" max="180" step="any" value="${state.settings.startCenter?.lng??mapPrefs.home.lng}"></div></div><div class="field"><label for="trip-center-zoom">רמת זום</label><input id="trip-center-zoom" type="number" min="2" max="19" value="${state.settings.startCenter?.zoom??mapPrefs.home.zoom}"></div><button type="button" class="btn btn-soft" id="trip-use-map-center">${icon('crosshair')} מרכז המפה הנוכחי</button></div></section>
 <section id="settings-view-maps" class="settings-view" role="tabpanel"><div class="api-intro"><strong>בנק המפות של RONNY</strong><p>המפות ממוינות לפי סוג. בחר מפה להצגה, וגרור שתי מפות מהבנק אל מתג הבחירה המהירה. השינויים יישמרו בלחיצה על ״שמירת הגדרות״.</p></div><div class="map-quick-drop-area" id="map-quick-drop-area"></div><div class="map-bank-list" id="map-bank-list"></div><div class="settings-map-preview">המפות נטענות דרך שירותים חיצוניים ללא מפתח API. OpenHikingMap ו־OpenTopoMap-R מיועדות לשימוש לא מסחרי ובכפוף למגבלות תעבורה.</div></section>
 <section id="settings-view-home" class="settings-view" role="tabpanel" hidden><div class="api-intro"><strong>נקודת פתיחה קבועה</strong><p>המפה תיפתח במיקום ובזום שתבחר בכל פתיחה של האתר, גם אם לטיול יש עצירות במקומות אחרים. כפתור ״הצג הכול״ עדיין יציג את המסלול.</p></div>
 <div class="two-cols"><div class="field"><label for="home-lat">קו רוחב</label><input id="home-lat" type="number" dir="ltr" min="-90" max="90" step="any" value="${draftHome.lat}"></div><div class="field"><label for="home-lng">קו אורך</label><input id="home-lng" type="number" dir="ltr" min="-180" max="180" step="any" value="${draftHome.lng}"></div></div>
 <div class="field"><label for="home-zoom">רמת התקרבות (2–19)</label><input id="home-zoom" type="number" min="2" max="19" step="1" value="${draftHome.zoom}"></div>
 <div class="settings-choose"><button type="button" class="btn btn-soft" id="home-use-center">${icon('crosshair')} השתמש במרכז המפה הנוכחית</button><button type="button" class="btn" id="home-select-point">${icon('mouse-pointer-2')} בחר נקודה במפה</button><button type="button" class="btn" id="home-reset">${icon('rotate-ccw')} איפוס</button></div><p class="footnote" id="home-current-caption">נקודת הפתיחה נשמרת לכלל האתר, לא לטיול מסוים.</p></section>
 <section id="settings-view-google" class="settings-view" role="tabpanel" hidden>${googleBody}</section>`;
 openDrawer('הגדרות RONNY','PREFERENCES','בנק מפות, נקודת פתיחה ושירותים אופציונליים',body,`<button class="btn" id="settings-cancel">ביטול</button><button class="btn btn-primary" id="settings-save">${icon('check')} שמירת הגדרות</button>`);
 const activate=which=>{for(const id of ['trip','maps','home','google']){$('settings-view-'+id).hidden=id!==which;$('settings-tab-'+id).classList.toggle('active',id===which);$('settings-tab-'+id).setAttribute('aria-selected',String(id===which))}};
 for(const id of ['trip','maps','home','google'])$('settings-tab-'+id).onclick=()=>activate(id);
 function assignQuickMap(style,slot){
  if(!AVAILABLE_MAP_STYLES.includes(style)||!Number.isInteger(slot)||slot<0||slot>1)return;
  const other=quickDraft.indexOf(style);
  if(other>=0&&other!==slot)quickDraft[other]=quickDraft[slot];
  quickDraft[slot]=style;
  quickTargetSlot=slot;
  renderBank();
 }
 function renderBank(){
  const quickArea=$('map-quick-drop-area'),list=$('map-bank-list');
  quickArea.innerHTML=`<div class="map-quick-drop-title"><strong>מתג בחירה מהירה</strong><small>גרור מהמפות למטה לשתי המשבצות, או בחר משבצת ולחץ ״למתג״. גרירה בין המשבצות מחליפה את סדרן.</small></div><div class="map-quick-drop-slots">`+
   quickDraft.map((style,i)=>`<button type="button" class="map-quick-drop-slot${quickTargetSlot===i?' is-target':''}" data-quick-slot="${i}" draggable="true" aria-pressed="${quickTargetSlot===i}" title="שבץ מפה במשבצת ${i+1}"><span class="map-quick-slot-position">${i+1}</span><span class="map-quick-slot-name">${esc(MAP_LABELS[style])}</span><span class="map-quick-slot-handle">${icon('grip-vertical','small-icon')}</span></button>`).join('')+'</div>';
  list.innerHTML=MAP_STYLE_GROUPS.map(group=>`<section class="map-bank-group" aria-label="${esc(group.label)}"><h3 class="map-bank-group-title">${esc(group.label)}</h3><div class="map-bank-group-items">`+
   group.styles.map(k=>`<div class="map-bank-item${selectedStyle===k?' is-active':''}" data-map-drag="${k}" draggable="true"><span class="map-bank-name"><strong>${esc(MAP_LABELS[k])}</strong><small>${esc(MAP_DETAILS[k])}</small></span><div class="ronny-map-bank-controls"><button type="button" data-map-choose="${k}" aria-pressed="${selectedStyle===k}">${selectedStyle===k?'מוצגת':'הצג מפה'}</button><button type="button" class="map-bank-quick-add" data-map-quick="${k}" aria-label="שייך ${esc(MAP_LABELS[k])} למשבצת ${quickTargetSlot+1} במתג">למתג</button><label class="map-bank-default"><input type="radio" name="map-default" value="${k}" ${defaultStyle===k?'checked':''}> ברירת מחדל</label></div></div>`).join('')+'</div></section>').join('');
  list.querySelectorAll('[data-map-choose]').forEach(btn=>btn.onclick=()=>{selectedStyle=btn.dataset.mapChoose;renderBank()});
  list.querySelectorAll('[name=map-default]').forEach(el=>el.onchange=()=>{defaultStyle=el.value;renderBank()});
  list.querySelectorAll('[data-map-quick]').forEach(btn=>btn.onclick=()=>assignQuickMap(btn.dataset.mapQuick,quickTargetSlot));
  // Native drag events can be delivered to nested controls; keep a trusted
  // source value and also accept drops on the surrounding area.
  let draggedMapStyle=null;
  const quickSlots=quickArea.querySelectorAll('[data-quick-slot]');
  quickArea.ondragover=e=>{if(e.target.closest('[data-quick-slot]'))e.preventDefault()};
  quickArea.ondrop=e=>{
   const target=e.target.closest('[data-quick-slot]');
   if(!target)return;
   e.preventDefault();
   const style=e.dataTransfer?.getData('text/plain')||draggedMapStyle;
   draggedMapStyle=null;
   assignQuickMap(style,Number(target.dataset.quickSlot));
  };
  quickSlots.forEach(btn=>{
   const slot=Number(btn.dataset.quickSlot);
   btn.onclick=()=>{quickTargetSlot=slot;renderBank()};
   btn.ondragstart=e=>{draggedMapStyle=quickDraft[slot];e.dataTransfer.setData('text/plain',draggedMapStyle);e.dataTransfer.effectAllowed='move'};
   btn.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';btn.classList.add('is-drop-target')};
   btn.ondragleave=()=>btn.classList.remove('is-drop-target');
   btn.ondrop=e=>{e.preventDefault();e.stopPropagation();btn.classList.remove('is-drop-target');const style=e.dataTransfer.getData('text/plain')||draggedMapStyle;draggedMapStyle=null;assignQuickMap(style,slot)};
  });
  list.querySelectorAll('[data-map-drag]').forEach(card=>{
   card.ondragstart=e=>{draggedMapStyle=card.dataset.mapDrag;e.dataTransfer.setData('text/plain',draggedMapStyle);e.dataTransfer.effectAllowed='copyMove'};
   card.ondragend=()=>{draggedMapStyle=null};
  });
  refreshIcons();
 }
 renderBank();
 $('trip-use-map-center').onclick=()=>{const c=map?.getCenter()||mapPrefs.home;$('trip-center-lat').value=(+c.lat).toFixed(6);$('trip-center-lng').value=(+c.lng).toFixed(6);$('trip-center-zoom').value=map?.getZoom()||mapPrefs.home.zoom};
 const updateCaption=()=>{$('home-current-caption').textContent=`נקודה: ${Number($('home-lat').value).toFixed(5)}, ${Number($('home-lng').value).toFixed(5)} · זום ${$('home-zoom').value}`};
 ['home-lat','home-lng','home-zoom'].forEach(id=>$(id).addEventListener('input',updateCaption));updateCaption();
 $('home-use-center').onclick=()=>{const c=map?.getCenter()||DEFAULT_HOME;$('home-lat').value=c.lat.toFixed(6);$('home-lng').value=c.lng.toFixed(6);$('home-zoom').value=map?.getZoom()||9;updateCaption();toast('מרכז המפה הועתק לשדות. לחץ שמירת הגדרות כדי לקבוע אותו')};
 $('home-reset').onclick=()=>{$('home-lat').value=DEFAULT_HOME.lat;$('home-lng').value=DEFAULT_HOME.lng;$('home-zoom').value=DEFAULT_HOME.zoom;updateCaption()};
 $('home-select-point').onclick=()=>{const lat=+$('home-lat').value,lng=+$('home-lng').value,z=+$('home-zoom').value;
  if(Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180&&Number.isFinite(z)&&z>=2&&z<=19){mapPrefs.home={lat,lng,zoom:z}}
  if(!draft.includes(defaultStyle))defaultStyle=draft[0];mapPrefs.enabledMaps=draft.slice();mapPrefs.defaultStyle=defaultStyle;mapPrefs.quickMaps=quickDraft.slice();
  state.settings.googleKey=$('google-key').value.trim();saveMapPrefs();save();rebuildMapOptions();
  closeDrawer();homePickMode=true;hideContext();updateMapHint();toast('לחץ על המקום במפה שישמש כנקודת פתיחה; הקביעה תישמר אוטומטית')};
 $('google-key-visibility').onclick=()=>{const field=$('google-key');field.type=field.type==='password'?'text':'password';$('google-key-visibility').textContent=field.type==='password'?'הצגת המפתח':'הסתרת המפתח'};
 $('settings-cancel').onclick=closeDrawer;
 $('settings-save').onclick=()=>{const lat=Number($('home-lat').value),lng=Number($('home-lng').value),zoom=Number($('home-zoom').value);
  if(!$('home-lat').value.trim()||!$('home-lng').value.trim()||!$('home-zoom').value.trim()||!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180||!Number.isInteger(zoom)||zoom<2||zoom>19){activate('home');toast('נא להזין נקודת פתיחה חוקית ורמת זום בין 2 ל־19');return}
  const tlat=Number($('trip-center-lat').value),tlng=Number($('trip-center-lng').value),tzoom=Number($('trip-center-zoom').value);
  if(!$('trip-center-lat').value.trim()||!$('trip-center-lng').value.trim()||!$('trip-center-zoom').value.trim()||!Number.isFinite(tlat)||Math.abs(tlat)>90||!Number.isFinite(tlng)||Math.abs(tlng)>180||!Number.isInteger(tzoom)||tzoom<2||tzoom>19){activate('trip');toast('נא להגדיר מרכז מפה חוקי לטיול');return}
  const departureValue=String($('trip-default-departure')?.value||'').trim();
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(departureValue)){activate('trip');toast('נא להזין שעת יציאה בפורמט 24 שעות');return}
  const defaultChanged=departureValue!==tripDefaultDepartureTime();
  state.settings.defaultDepartureTime=departureValue;
  const travelChanged=state.settings.travelMode!==$('trip-default-mode').value;
  state.settings.travelMode=$('trip-default-mode').value;
  const tripLoopChanged=state.settings.tripLoop!==$('trip-round-loop').checked;
  state.settings.tripLoop=$('trip-round-loop').checked;
  if(tripLoopChanged){synchronizeLoopDays();invalidate();retimeAfterOrderChange(state.days.length-1)}
  state.settings.startCenter={lat:tlat,lng:tlng,zoom:tzoom};$('travel-mode').value=state.settings.travelMode;
  if(defaultChanged){applyTripDefaultDeparture();invalidate()}if(travelChanged){invalidate();retimeAfterOrderChange(selectedDay)}
  if(googleMode&&state.settings.googleKey!==$('google-key').value.trim()){ googleMode=false;document.querySelector('.map-pane').classList.remove('google-mode');$('google-coverage-toggle').setAttribute('aria-pressed','false')}
  mapPrefs={enabledMaps:draft.slice(),quickMaps:quickDraft.slice(),defaultStyle:defaultStyle,home:{lat,lng,zoom}};
  state.settings.googleKey=$('google-key').value.trim();state.settings.mapStyle=selectedStyle;saveMapPrefs();rebuildMapOptions();setMapStyle(selectedStyle,false);save();closeDrawer();if(travelChanged||tripLoopChanged||defaultChanged){renderAll()}toast('הגדרות הטיול והמפות נשמרו')};
 activate(['trip','maps','home','google'].includes(focus)?focus:'trip');
 if(focus==='google')setTimeout(()=>$('google-key')?.focus(),180);
}
// One decision at a time. The draft is not written to the trip until Finish.
let pointWizard=null;
const POINT_WIZARD_TYPES={
 stop:[['poi','ביקור או סיור','מוזיאון, מזקקה וכל פעילות אחרת','map-pin'],['walkStart','מסלול הליכה','הליכה עם התחלה וסיום','footprints'],['viewpoint','תצפית או צילום','עצירה לנוף או לצילום','camera'],['parking','חניה','מקום שבו עוצרים לחנות','square-parking'],['dining','ארוחה','מסעדה, קפה או פיקניק','utensils'],['nature','טבע','מקום בטבע לאורך היום','tree-pine'],['fuel','דלק','תדלוק או טעינה','fuel'],['start','תחילת היום','נקודת היציאה','house'],['end','סיום היום','נקודת הסיום או הלינה','bed-double']],
 timeless:[['poi','נקודת עניין','מקום שרוצים לשמור על המפה','map-pin'],['note','הערה','מידע שקשור למקום','sticky-note'],['idea','רעיון','אפשרות שעדיין לא נכנסה למסלול','lightbulb'],['viewpoint','תצפית או צילום','מקום לתצפית בלי זמן קבוע','camera'],['nature','טבע','מקום בטבע בלי זמן קבוע','tree-pine'],['dining','אוכל','מקום אוכל לשמירה לעתיד','utensils']]
};
function wizardRole(){if(pointWizard.intent==='stop'||pointWizard.intent==='via')return 'stop';return pointWizard.type==='idea'?'idea':'side'}
function wizardTypeLabel(){return pointWizard.type==='via'?'נקודת מעבר':POINT_WIZARD_TYPES[pointWizard.intent]?.find(item=>item[0]===pointWizard.type)?.[1]||types[pointWizard.type]?.name||'נקודה'}
function wizardHasTime(){return planningResolution==='day'&&pointWizard.intent!=='timeless'}
function wizardNeedsRoute(){return planningResolution==='day'&&pointWizard.intent!=='timeless'}
function wizardReadDraft(){
 const el=$('map-context');if(!pointWizard||pointWizard.step!=='details'&&pointWizard.step!=='route')return;
 for(const [key,selector] of [['name','[data-wizard-name]'],['time','[data-wizard-time]'],['duration','[data-wizard-duration]'],['description','[data-wizard-description]'],['incomingProfile','[data-wizard-incoming]'],['outgoingProfile','[data-wizard-outgoing]']]){
  const input=el.querySelector(selector);if(input)pointWizard.draft[key]=input.value;
 }
}
function wizardCard(key,label,description,iconName){return '<button type="button" class="point-wizard-choice" data-wizard-choice="'+key+'"><span class="point-wizard-choice-icon">'+icon(iconName,'small-icon')+'</span><strong>'+esc(label)+'</strong></button>'}
function wizardProfileOptions(selected){return '<option value="">ברירת המחדל של הטיול</option>'+Object.entries(TRAVEL_MODES).map(([value,label])=>'<option value="'+value+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>').join('')}
function wizardRouteNeighbors(){
 const route=routeStopsForDay(selectedDay),end=route.find(p=>p.type==='end');
 if(pointWizard.type==='start')return {previous:null,next:route[0]||null};
 if(pointWizard.type==='end')return {previous:route.at(-1)||null,next:null};
 const before=route.filter(p=>p!==end);
 return {previous:before.at(-1)||null,next:end||null};
}
function mapTreeMarkup(){
 if(!pointWizard)pointWizard={step:'intent',intent:null,type:null,draft:{},point:currentContext};
 const w=pointWizard,step=w.step,number={intent:1,type:2,details:w.intent==='via'?2:3,route:w.intent==='via'?3:4}[step]||1;
 const total=w.intent==='via'?3:w.intent==='timeless'?3:4;
 const title={intent:'מה מוסיפים כאן?',type:w.intent==='stop'?'איזו עצירה?':'איזו נקודה?',details:'פרטי '+wizardTypeLabel(),route:'דרכי הגעה והמשך'}[step];
 const back=step==='intent'?'חזור למפה':'חזור לבחירה הקודמת';
 let body='';
 if(step==='intent')body='<div class="point-wizard-intent">'+[
  ['stop','עצירה או פעילות','מקום שנכנס למסלול וללוח הזמנים','calendar-clock'],
  ['via','נקודת מעבר','מעבר בדרך, בלי שהייה','route'],
  ['timeless','נקודה ללא זמן','הערה, רעיון או מקום לשמירה','map-pinned']
 ].map(item=>wizardCard(...item)).join('')+'</div>';
 if(step==='type')body='<div class="point-wizard-types">'+POINT_WIZARD_TYPES[w.intent].filter(([type])=>endpointChoiceAllowed(type,selectedDay)).map(([type,label,description,ic])=>wizardCard(type,label,description,ic)).join('')+'</div>';
 if(step==='details'){
  const d=w.draft,defaultName=w.point?.name||wizardTypeLabel(),duration=w.type==='walkStart'?0:w.type==='parking'?15:60;
  body='<div class="point-wizard-fields"><label>שם הנקודה<input data-wizard-name maxlength="110" value="'+esc(d.name??defaultName)+'" placeholder="לדוגמה: סיור במזקקה"></label>'+
   (wizardHasTime()?'<label>'+(w.type==='start'?'שעת יציאה':w.type==='walkStart'?'שעת התחלת ההליכה':'שעת הגעה')+'<input data-wizard-time type="time" value="'+esc(d.time??(w.type==='start'?tripDefaultDepartureTime():''))+'"></label>':'')+
   (w.intent==='stop'&&!['start','end'].includes(w.type)?'<label>'+(w.type==='walkStart'?'משך ההליכה הכולל':'משך שהייה')+' (דקות)<input data-wizard-duration type="number" min="0" max="3000" step="5" value="'+esc(d.duration??duration)+'"></label>':'')+
   '</div>'+
   '<button type="button" class="point-wizard-primary" data-wizard-next>'+icon(wizardNeedsRoute()?'arrow-left':'check','small-icon')+(wizardNeedsRoute()?'המשך לדרכי הגעה':'הוסף נקודה')+'</button>';
 }
 if(step==='route'){
  const d=w.draft,{previous,next}=wizardRouteNeighbors();
  body='<div class="point-wizard-fields">'+
   (previous&&w.type!=='walkStart'?'<label>הדרך אל הנקודה <small>מ־'+esc(previous.name)+'</small><select data-wizard-incoming>'+wizardProfileOptions(d.incomingProfile||'')+'</select></label>':w.type==='walkStart'?'<div class="point-wizard-route-note">תחילת ההליכה תופיע אחרי הנקודה הקודמת ביום.</div>':'')+
   (next&&w.type!=='walkStart'?(next.leg&&['draw','pencil','straight'].includes(next.leg.mode)?'<div class="point-wizard-route-note">לדרך אל '+esc(next.name)+' יש שרטוט שמור. אפשר לעדכן אותו אחרי הוספת הנקודה.</div>':'<label>הדרך מהנקודה <small>אל '+esc(next.name)+'</small><select data-wizard-outgoing>'+wizardProfileOptions(d.outgoingProfile||'')+'</select></label>'):'')+
   '</div><button type="button" class="point-wizard-primary" data-wizard-next>'+icon('check','small-icon')+'הוסף נקודה</button>';
 }
 const labels=w.intent==='via'?['בחירה','פרטים','דרך']:['בחירה','סוג','פרטים','דרך'];
 return '<div class="point-wizard-head"><button type="button" class="point-wizard-back" data-wizard-back aria-label="'+back+'">'+icon('arrow-right','small-icon')+'<span>חזור</span></button><div class="point-wizard-progress" role="progressbar" aria-label="התקדמות בהוספת נקודה" aria-valuemin="1" aria-valuenow="'+number+'" aria-valuemax="'+total+'">'+Array.from({length:total},(_,i)=>'<span class="'+(i+1<number?'done':i+1===number?'current':'upcoming')+'"><b></b>'+(i+1<number?'<small>'+labels[i]+'</small>':'')+'</span>').join('')+'</div><button type="button" class="point-wizard-close" data-wizard-close aria-label="סגור">'+icon('x','small-icon')+'</button></div><div class="point-wizard-panel"><h3>'+esc(title)+'</h3>'+body+'</div>'+
  (step==='intent'?'<div class="point-wizard-tools"><button type="button" data-wizard-tool="street">'+icon('scan-eye','small-icon')+' תצוגת רחוב</button><button type="button" data-wizard-tool="photo">'+icon('image-plus','small-icon')+' תמונה</button></div>':'');
}
function wizardRender(direction='forward'){
 const el=$('map-context');el.innerHTML=mapTreeMarkup();el.dataset.wizardStep=pointWizard.step;
 if(window.lucide){
  el.querySelectorAll('i[data-lucide]').forEach(node=>{
   const iconName=node.dataset.lucide.replace(/(^|-)([a-z])/g,(_,separator,letter)=>letter.toUpperCase());
   const iconNode=lucide.icons?.[iconName];
   if(iconNode)node.replaceWith(lucide.createElement(iconNode,{class:node.className,'stroke-width':1.9}));
  });
 }
 requestAnimationFrame(()=>keepMapPopoverVisible(el));
 const panel=el.querySelector('.point-wizard-panel');if(panel&&!ronnyReducedMotion()&&direction!=='initial')panel.animate([{opacity:.7,transform:'translateX('+(direction==='back'?'-5px':'5px')+')'},{opacity:1,transform:'translateX(0)'}],{duration:130,easing:'ease-out'});
}
function showContext(x,y){
 const el=$('map-context');pointWizard={step:'intent',intent:null,type:null,draft:{},point:{...currentContext}};
 wizardRender('initial');el.classList.add('open');positionMapPopover(el,{x,y});
}
function showPointTypeTree(point){
 if(!point||!map)return;hidePointQuick();
 if(planningResolution==='day'&&viewScope==='all'){viewScope='day';$('map-scope').value='day';renderMap()}
 currentContext={lat:+point.lat,lng:+point.lng,name:point.name||''};
 const pixel=map.latLngToContainerPoint([point.lat,point.lng]);showContext(pixel.x,pixel.y);
}
function hideContext(){const el=$('map-context');el.classList.remove('open');pointWizard=null;delete el.dataset.wizardStep}
function wizardBack(){
 if(!pointWizard)return;wizardReadDraft();
 const w=pointWizard;if(w.step==='intent'){hideContext();return}
 if(w.step==='type')w.step='intent';else if(w.step==='details')w.step=w.intent==='via'?'intent':'type';else w.step='details';
 wizardRender('back');
}
function wizardSave(){
 wizardReadDraft();const w=pointWizard;if(!w)return;
 const name=String(w.draft.name||'').trim();if(!name){$('map-context').querySelector('[data-wizard-name]')?.focus();return}
 const duration=Math.max(0,Math.min(3000,Number(w.draft.duration)||0));
 const draft={...w.draft,name,duration};const point={...w.point,name};const type=w.type,role=wizardRole();
 hideContext();createPointAtCurrentLevel(point,type,role,draft);
}
function initPointTree(){
 const el=$('map-context');if(window.L)L.DomEvent.disableClickPropagation(el);
 el.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn||!pointWizard)return;
  if(btn.matches('[data-wizard-close]')){hideContext();return}
  if(btn.matches('[data-wizard-back]')){wizardBack();return}
  if(btn.dataset.wizardTool){const p=pointWizard.point,tool=btn.dataset.wizardTool;hideContext();if(tool==='street')openGoogleStreetView(p.lat,p.lng);else{photoPlacement={lat:p.lat,lng:p.lng};$('photo-file').click()}return}
  if(btn.dataset.wizardChoice){const w=pointWizard;
   if(w.step==='intent'){
    const intent=btn.dataset.wizardChoice;if(intent!==w.intent){w.type=null;w.draft={}}
    w.intent=intent;if(w.intent==='via'){w.type='via';w.step='details'}else w.step='type';
   }else if(w.step==='type'){
    if(w.type!==btn.dataset.wizardChoice)w.draft={};
    w.type=btn.dataset.wizardChoice;w.step='details';
   }
   wizardRender();return;
  }
  if(btn.matches('[data-wizard-next]')){wizardReadDraft();if(pointWizard.step==='details'&&wizardNeedsRoute()){if(!String(pointWizard.draft.name||'').trim()){$('map-context').querySelector('[data-wizard-name]')?.focus();return}pointWizard.step='route';wizardRender()}else wizardSave()}
 });
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();hideContext()}else if(e.key==='Enter'&&e.target.matches('[data-wizard-name]')){e.preventDefault();el.querySelector('[data-wizard-next]')?.click()}});
}
function showPointTypeTreeExpanded(){if(pointWizard)wizardRender()}

const MAP_PICKER_STYLES=MAP_STYLE_GROUPS.flatMap(group=>group.styles);
function syncMapBaseSwitch(){
 // Patch 130: the map's own background matches the base map, so loading tiles never flash light gray over satellite.
 if($('map'))$('map').dataset.basemap=state.settings.mapStyle||'';
 const wrapper=$('map-base-switch');if(!wrapper)return;
 const quick=mapPrefs.quickMaps,selected=state.settings.mapStyle;
 const slot=quick.indexOf(selected);
 wrapper.dataset.style=selected;
 wrapper.dataset.activeSlot=slot<0?'other':String(slot);
 let iconsChanged=false;
 wrapper.querySelectorAll('[data-map-base]').forEach((btn,i)=>{
  const style=quick[i];
  if(btn.dataset.mapBase!==style){
   btn.dataset.mapBase=style;btn.innerHTML=icon(MAP_STYLE_ICONS[style]||'map');
   iconsChanged=true;
  }
  btn.setAttribute('aria-label',MAP_LABELS[style]);
  btn.title=MAP_LABELS[style];
  const current=selected===style;
  btn.setAttribute('aria-checked',String(current));btn.tabIndex=current||(slot<0&&i===0)?0:-1;
 });
 if(iconsChanged)refreshIcons();
 const picker=$('map-picker-toggle'),menu=$('map-picker-menu');
 const isOther=!quick.includes(selected);
 if(picker){picker.setAttribute('aria-pressed',String(isOther));picker.title='בורר מפות · '+MAP_LABELS[selected];}
 if(menu&&!menu.hidden)menu.querySelectorAll('[data-map-choice]').forEach(btn=>btn.setAttribute('aria-checked',String(btn.dataset.mapChoice===selected)));
}
function initMapBaseSwitch(){
 const wrapper=$('map-base-switch');if(!wrapper)return;
 const toggle=()=>setMapStyle(state.settings.mapStyle===mapPrefs.quickMaps[0]?mapPrefs.quickMaps[1]:mapPrefs.quickMaps[0]);
 // Patch 148: a mouse click must not leave the focus here, or left/right would switch maps instead of days.
 wrapper.onclick=e=>{if(e.detail>0&&wrapper.contains(document.activeElement))document.activeElement.blur();const menu=$('map-picker-menu'),trigger=$('map-picker-toggle');if(menu)menu.hidden=true;trigger?.setAttribute('aria-expanded','false');
  // While a third map is shown, the clicked icon names the wanted map.
  const chosen=e.target.closest?.('[data-map-base]')?.dataset.mapBase;
  if(chosen&&!mapPrefs.quickMaps.includes(state.settings.mapStyle))setMapStyle(chosen);else toggle()};
 wrapper.querySelectorAll('[data-map-base]').forEach(btn=>{
  btn.onkeydown=e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();toggle();wrapper.querySelector('[aria-checked="true"]')?.focus()};
 });
 syncMapBaseSwitch();
}
function initMapQuickPickers(){
 const dayTrigger=$('map-day-trigger'),dayMenu=$('map-day-menu'),mapTrigger=$('map-picker-toggle'),mapMenu=$('map-picker-menu');
 initMapBaseSwitch();bindGoogleMapsCurrentView();if(!dayTrigger||!dayMenu||!mapTrigger||!mapMenu)return;
 const close=()=>{dayMenu.hidden=true;dayTrigger.setAttribute('aria-expanded','false')};
 const closeMaps=()=>{mapMenu.hidden=true;mapTrigger.setAttribute('aria-expanded','false')};
 mapTrigger.onclick=()=>{
  if(!mapMenu.hidden){closeMaps();return}
  close();
  mapMenu.innerHTML=MAP_STYLE_GROUPS.map(group=>`<div class="map-quick-title" role="presentation">${esc(group.label)}</div>`+
   group.styles.map(k=>`<button type="button" class="map-quick-choice" role="menuitemradio" data-map-choice="${k}" aria-checked="${state.settings.mapStyle===k}"><span class="map-picker-option-label">${esc(MAP_LABELS[k])}</span>${state.settings.mapStyle===k?`<span class="choice-check">${icon('check')}</span>`:''}</button>`).join('')).join('');
  mapMenu.hidden=false;mapTrigger.setAttribute('aria-expanded','true');refreshIcons();
  mapMenu.querySelectorAll('[data-map-choice]').forEach(btn=>btn.onclick=()=>{const choice=btn.dataset.mapChoice;closeMaps();setMapStyle(choice)});
 };
 dayTrigger.onclick=()=>{
  closeMaps();
  if(!dayMenu.hidden){close();return}
  const select=$('map-scope');
  dayMenu.innerHTML=`<div class="map-quick-title">בחירת יום ותצוגה</div>`+
   Array.from(select.options).map(o=>`<button type="button" class="map-quick-choice" role="menuitemradio" aria-checked="${select.value===o.value}" data-map-pick="${esc(o.value)}">${esc(o.textContent)}${select.value===o.value?`<span class="choice-check">${icon('check')}</span>`:''}</button>`).join('')+
   `<div class="map-quick-title">ימי הטיול</div>`+
   state.days.map((d,i)=>`<button type="button" class="map-quick-choice" data-map-day="${i}" aria-current="${selectedDay===i&&viewScope==='day'?'true':'false'}">יום ${i+1} · ${esc(dayDate(i))}${selectedDay===i&&viewScope==='day'?`<span class="choice-check">${icon('check')}</span>`:''}</button>`).join('');
  dayMenu.hidden=false;dayTrigger.setAttribute('aria-expanded','true');refreshIcons();
  dayMenu.querySelectorAll('[data-map-pick]').forEach(option=>option.onclick=()=>{select.value=option.dataset.mapPick;close();select.dispatchEvent(new Event('change',{bubbles:true}))});
  dayMenu.querySelectorAll('[data-map-day]').forEach(option=>option.onclick=()=>{close();selectDay(+option.dataset.mapDay)});
 };
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#map-quick-views')){close();closeMaps()}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!mapMenu.hidden){closeMaps();mapTrigger.focus()}close()}});
}

function initMapGroupToggles(){const pane=document.querySelector('.map-pane');
 for(const [id,cls] of [['map-controls-toggle','map-controls-expanded'],['route-card-toggle','route-card-expanded']]){
  const btn=$(id);if(!btn)continue;btn.onclick=()=>{const open=pane.classList.toggle(cls);btn.setAttribute('aria-expanded',String(open));btn.setAttribute('aria-label',(open?'הסתר ':'הצג ')+(id==='map-controls-toggle'?'הגדרות תצוגת מפה':id==='map-tools-toggle'?'כלי מפה':'סיכום מסלול'))};
 }
}
// Photon supports search-as-you-type; unlike the public Nominatim endpoint.
let searchDebounce=null,searchController=null,searchSeq=0,searchChoices=[],searchFocus=-1;
const searchCache=new Map();
let searchResultsQuery='';
// The temporary search marker belongs to the map UI, never to the saved trip.
let searchPreviewMarker=null;
document.addEventListener('pointerdown',event=>{
 // A marker or map tool remains usable, but it dismisses an unrelated search preview.
 if(!searchPreviewMarker||!event.target.closest?.('.map-pane')||event.target.closest('#search-box')||event.target.closest('.ronny-search-preview-host'))return;
 if(event.target.closest('button,a,.leaflet-marker-icon,.leaflet-interactive'))clearSearchPreviewMarker();
},true);
function clearSearchPreviewMarker(){
 if(!searchPreviewMarker)return false;
 searchPreviewMarker.remove();searchPreviewMarker=null;
 return true;
}
function setSearchLoading(busy){
 const active=!!busy,box=$('search-box'),button=$('search-btn'),results=$('search-results');
 if(box)box.classList.toggle('is-searching',active);
 if(button){button.setAttribute('aria-busy',String(active));button.setAttribute('aria-label',active?'מחפש מקומות':'חפש');}
 if(results)results.setAttribute('aria-busy',String(active));
}
function searchPhotonCategory(p){
 const kinds={castle:'טירה',museum:'מוזיאון',attraction:'אטרקציה',viewpoint:'תצפית',hotel:'מלון',guest_house:'בית הארחה',restaurant:'מסעדה',cafe:'בית קפה',pub:'פאב',bar:'בר',park:'פארק',garden:'גן',nature_reserve:'שמורת טבע',waterfall:'מפל',peak:'פסגה',lake:'אגם',water:'מקור מים',ruins:'חורבות',church:'כנסייה',monument:'אנדרטה',station:'תחנה',town:'עיירה',village:'כפר',city:'עיר',hamlet:'יישוב קטן',residential:'אזור מגורים'};
 return kinds[p.osm_value]||kinds[p.type]||[p.osm_key,p.osm_value].filter(Boolean).join(' · ')||'מקום במפה';
}
function searchPhotonPlace(feature){
 const p=feature.properties||{},coords=feature.geometry.coordinates;
 const name=[p.name,p.housenumber].filter(Boolean).join(' ')||p.street||p.city||'מקום ללא שם';
 const street=[p.street&&p.street!==p.name?p.street:null,p.street?p.housenumber:null].filter(Boolean).join(' ');
 const parts=[street,p.neighbourhood,p.suburb,p.district,p.city,p.county,p.state,p.country,p.postcode].filter(Boolean);
 const address=parts.filter((part,i)=>parts.findIndex(other=>String(other).toLocaleLowerCase()===String(part).toLocaleLowerCase())===i).join(' · ');
 return {lat:+coords[1],lng:+coords[0],name,description:address||'מיקום במפה',address,category:searchPhotonCategory(p),osmRef:p.osm_id&&p.osm_type?String(p.osm_type)+':'+String(p.osm_id):null};
}

const RONNY_GEO_SEARCH_LIMIT=18;
function ronnySearchCoordinate(q){
 const match=String(q||'').trim().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:[,;]\s*|\s+)([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/);
 if(!match)return null;
 const lat=+match[1],lng=+match[2];
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return {invalid:true};
 return {lat,lng,name:lat+', '+lng,description:'מיקום ישיר לפי קואורדינטות',category:'קואורדינטות',coordinateSearch:true};
}
function ronnySearchNormalize(value){
 return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^(?:the|a|an)\s+/,'');
}
function ronnySearchNameScore(q,p){
 const needle=ronnySearchNormalize(q),name=ronnySearchNormalize(p.name);
 if(!needle||!name)return 0;
 if(name===needle)return 1;
 if(name.startsWith(needle+' ')||name.endsWith(' '+needle))return .88;
 if(name.includes(needle))return .76;
 const parts=needle.split(' ').filter(Boolean),full=name+' '+ronnySearchNormalize(p.description);
 const matches=parts.filter(word=>full.split(' ').some(x=>x===word)).length;
 const inName=parts.filter(word=>name.split(' ').includes(word)).length;
 return .54*(inName/parts.length)+.32*(matches/parts.length);
}
function ronnySearchDistanceKm(p,center){
 if(!center||!Number.isFinite(+center.lat)||!Number.isFinite(+center.lng))return Infinity;
 const a=+center.lat*Math.PI/180,b=+p.lat*Math.PI/180,d=(+p.lat-+center.lat)*Math.PI/180,e=(+p.lng-+center.lng)*Math.PI/180;
 const h=Math.sin(d/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(e/2)**2;
 return 12742*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));
}
function ronnySearchShouldExpand(q,results,center){
 if(!results.length)return true;
 if(!center)return false; // Without a map center the initial lookup is already global.
 const candidates=results.map(p=>({name:ronnySearchNameScore(q,p),distance:ronnySearchDistanceKm(p,center)}));
 if(candidates.some(p=>p.name>=.95&&p.distance<=35))return false;
 if(candidates.some(p=>p.name>=.85&&p.distance<=35)&&results.length>=4)return false;
 if(candidates.every(p=>p.distance>120))return true;
 if(candidates.every(p=>p.name<.66))return true;
 return results.length<=5&&!candidates.some(p=>p.name>=.85&&p.distance<=70);
}
function ronnyRankSearchResults(q,items,center){
 const seen=new Set();
 return items.filter(p=>{
  if(!Number.isFinite(+p.lat)||!Number.isFinite(+p.lng))return false;
  const key=p.osmRef||ronnySearchNormalize(p.name)+'|'+Number(p.lat).toFixed(4)+'|'+Number(p.lng).toFixed(4);
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).map((p,index)=>{
  const d=ronnySearchDistanceKm(p,center);
  const near=Number.isFinite(d)?d<5?.52:d<25?.38:d<75?.23:d<200?.1:0:0;
  return {p,index,score:ronnySearchNameScore(q,p)+near+(p.localTripPoint?.16:0),distance:d};
 }).sort((a,b)=>b.score-a.score||a.distance-b.distance||a.index-b.index).map(x=>x.p);
}
function ronnySearchInvalidCoordinates(q){
 const panel=$('search-results');
 searchChoices=[];searchResultsQuery=q;searchFocus=-1;setSearchLoading(false);
 panel.innerHTML='<div class="search-state">קואורדינטות לא תקינות. קו רוחב חייב להיות בין ‎-90 ל־90, וקו אורך בין ‎-180 ל־180.</div>';
 panel.classList.add('open');
}

function searchPlaceGoogleLink(p){
 return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lng);
}
function showSearchPreviewMarker(p){
 clearSearchPreviewMarker();
 if(!map||!window.L||!Number.isFinite(+p.lat)||!Number.isFinite(+p.lng)){toast('לא ניתן להציג את המיקום במפה');return}
 const pin=L.divIcon({className:'ronny-search-preview-host',html:'<span class="ronny-search-preview-pin"><span class="ronny-search-preview-core"></span></span>',iconSize:[42,49],iconAnchor:[21,46]});
 searchPreviewMarker=L.marker([+p.lat,+p.lng],{icon:pin,title:p.name+' — לחץ לבחירת סוג נקודה',keyboard:true,bubblingMouseEvents:false,zIndexOffset:4000}).addTo(map);
 searchPreviewMarker.bindTooltip(esc(p.name),{direction:'top',offset:[0,-34]});
 searchPreviewMarker.on('click',event=>{
  if(event.originalEvent)L.DomEvent.stopPropagation(event.originalEvent);
  clearSearchPreviewMarker();
  showPointTypeTree(p);
 });
 // Search selection intentionally changes the map view without opening an editor.
 map.flyTo([+p.lat,+p.lng],Math.max(12,Math.min(map.getZoom(),15)),{duration:.6});
}
function hideSearch(discard=false){
 clearTimeout(searchDebounce);searchController?.abort();searchSeq++;setSearchLoading(false);
 $('search-results').classList.remove('open');searchFocus=-1;
 if(discard){searchChoices=[];searchResultsQuery='';}
}
function reopenPlaceSearchResults(){
 const q=$('place-search').value.trim(),panel=$('search-results');
 if(!q||q!==searchResultsQuery||!panel.childElementCount||$('search-box').classList.contains('is-searching'))return false;
 panel.classList.add('open');
 return true;
}
function googlePlacesSearchLink(query){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)}
function externalSearchMarkup(query,empty=false){
 return `<div class="search-external">${empty?'<div class="search-help">לא נמצאה התאמה במאגר המקומות הפתוח. מלונות ועסקים מסוימים לא מופיעים בו.</div>':''}<a href="${esc(googlePlacesSearchLink(query))}" target="_blank" rel="noopener noreferrer">${icon('external-link','small-icon')} חיפוש ״${esc(query)}״ ב־Google Maps</a><div class="search-help" style="margin:8px 1px 0">נפתח בטאב נפרד · לא נדרש מפתח API. אפשר להוסיף מקום ידנית על המפה.</div></div>`;
}
function paintSearchResults(choices,query){
 const panel=$('search-results');searchChoices=choices;searchResultsQuery=query;searchFocus=-1;setSearchLoading(false);
 const credit=choices.some(p=>p.coordinateSearch)?'<div class="search-credit">קואורדינטות שהוזנו · ללא שירות חיפוש</div>':'<div class="search-credit">תוצאות ממאגר Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></div>';
 const items=choices.map((p,i)=>{
  const category=esc(p.category||'נקודה בטיול'),details=esc(p.description||'מיקום במפה');
  const coords=Number(p.lat).toFixed(5)+', '+Number(p.lng).toFixed(5);
  return '<div class="ronny-search-result-row"><button type="button" class="result" data-result="'+i+'" role="option" aria-selected="false" aria-label="הצג במפה: '+esc(p.name)+'">'+
   '<span class="search-item-icon">'+icon('map-pin','small-icon')+'</span><span class="search-item-text"><strong>'+esc(p.name)+'</strong><span class="ronny-search-category">'+category+'</span><small>'+details+'</small><span class="ronny-search-coordinates" dir="ltr">'+esc(coords)+'</span></span>'+
   icon('locate-fixed','small-icon')+'</button><a class="ronny-search-verify" href="'+esc(searchPlaceGoogleLink(p))+'" target="_blank" rel="noopener noreferrer" aria-label="בדוק את '+esc(p.name)+' ב-Google Maps">'+icon('external-link','small-icon')+' בדוק ב־Google Maps</a></div>';
 }).join('');
 panel.innerHTML=(choices.length?items+'<div class="ronny-search-retain-hint">אפשר לעבור בין התוצאות בלי לחפש מחדש.</div>':'<div class="search-state">לא נמצאו התאמות במאגר המקומות הפתוח. אפשר להמשיך בחיפוש ב־Google Maps.</div>')+(choices.some(p=>p.coordinateSearch)?'':externalSearchMarkup(query,!choices.length))+credit;
 panel.classList.add('open');
 panel.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>selectSearchResult(choices[+b.dataset.result]));
 refreshIcons();
}
function selectSearchResult(p){
 if(!p)return;
 // Preserve the original query and full result list while inspecting candidates.
 searchFocus=-1;
 const index=searchChoices.indexOf(p);
 $('search-results').querySelectorAll('[data-result]').forEach(button=>{
  const selected=Number(button.dataset.result)===index;
  button.classList.toggle('search-preview-active',selected);
  button.setAttribute('aria-current',String(selected));
 });
 showSearchPreviewMarker(p);
}
function ronnyLocalSearchMatches(q){
 const normalized=q.toLocaleLowerCase();
 return state.days.flatMap(d=>d.stops).filter(p=>validPoint(p)&&p.name?.toLocaleLowerCase().includes(normalized)).slice(0,5).map(p=>({name:p.name,description:'נקודה מהטיול שלך',lat:+p.lat,lng:+p.lng,localTripPoint:true}));
}
function schedulePlaceSearch(){
 clearTimeout(searchDebounce);searchController?.abort();searchSeq++;
 clearSearchPreviewMarker();
 const q=$('place-search').value.trim();
 if(!q){hideSearch(true);return}
 searchResultsQuery='';searchChoices=[];searchFocus=-1;
 const coordinate=ronnySearchCoordinate(q);
 if(coordinate){
  if(coordinate.invalid)ronnySearchInvalidCoordinates(q);
  else paintSearchResults([coordinate],q);
  return;
 }
 const local=ronnyLocalSearchMatches(q);
 if(q.length<2){
  setSearchLoading(false);
  if(local.length)paintSearchResults(local,q);
  else{$('search-results').innerHTML='<div class="search-state">המשך להקליד כדי לראות הצעות למקומות.</div>';$('search-results').classList.add('open')}
  return;
 }
 searchChoices=[];searchFocus=-1;
 setSearchLoading(true);
 $('search-results').innerHTML='<div class="search-state search-loading" role="status"><span class="ronny-search-spinner" aria-hidden="true"></span> מחפש מקומות…</div>'+externalSearchMarkup(q);
 $('search-results').classList.add('open');
 searchDebounce=setTimeout(()=>searchPlaces(q),420);
}
async function searchPlaces(overrideQuery=null,local=[]){
 clearTimeout(searchDebounce);
 const q=String(overrideQuery??$('place-search').value).trim();
 if(q.length<2){setSearchLoading(false);return}
 searchResultsQuery='';
 const seq=++searchSeq;searchController?.abort();
 const coordinate=ronnySearchCoordinate(q);
 if(coordinate){
  if(coordinate.invalid)ronnySearchInvalidCoordinates(q);
  else paintSearchResults([coordinate],q);
  return;
 }
 local=ronnyLocalSearchMatches(q);
 searchController=new AbortController();
 const signal=searchController.signal;
 setSearchLoading(true);
 $('search-results').innerHTML='<div class="search-state search-loading" role="status"><span class="ronny-search-spinner" aria-hidden="true"></span> מחפש מקומות…</div>'+externalSearchMarkup(q);
 $('search-results').classList.add('open');
 try{
  const near=map?.getCenter();
  const hasCenter=near&&Number.isFinite(near.lat)&&Number.isFinite(near.lng);
  const bucket=hasCenter?Math.round(near.lat*5)/5+','+Math.round(near.lng*5)/5:'global';
  const cacheKey=q.toLocaleLowerCase()+'|'+bucket;
  let results=searchCache.get(cacheKey);
  if(!results){
   const fetchPhoton=async biased=>{
    const params=new URLSearchParams({q,limit:String(RONNY_GEO_SEARCH_LIMIT)});
    if(biased&&hasCenter){params.set('lat',near.lat.toFixed(5));params.set('lon',near.lng.toFixed(5));params.set('zoom','10');}
    const response=await fetch('https://photon.komoot.io/api/?'+params.toString(),{signal,headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('שירות החיפוש אינו זמין');
    const json=await response.json();
    return (json.features||[]).filter(f=>f.geometry?.coordinates?.length===2&&f.geometry.coordinates.every(Number.isFinite)).map(searchPhotonPlace);
   };
   results=await fetchPhoton(!!hasCenter);
   // Poor or remote biased results must not prevent a second, world-wide search.
   if(hasCenter&&ronnySearchShouldExpand(q,results,near)){
    try{
     const global=await fetchPhoton(false);
     results=results.concat(global);
    }catch(retryError){if(retryError.name==='AbortError')throw retryError; /* Keep valid first-pass results. */}
   }
   if(!signal.aborted){
    if(searchCache.size>=40)searchCache.delete(searchCache.keys().next().value);
    searchCache.set(cacheKey,results);
   }
  }
  if(seq!==searchSeq||q!==$('place-search').value.trim())return;
  paintSearchResults(ronnyRankSearchResults(q,[...local,...results],near).slice(0,15),q);
 }catch(e){
  if(e.name==='AbortError'||seq!==searchSeq||q!==$('place-search').value.trim())return;
  setSearchLoading(false);
  if(local.length)paintSearchResults(local,q);
  else{searchResultsQuery=q;$('search-results').innerHTML='<div class="search-state">שירות החיפוש הפתוח אינו זמין כרגע.</div>'+externalSearchMarkup(q,true);$('search-results').classList.add('open');refreshIcons()}
 }
}
function searchKeydown(e){
 const items=[...$('search-results').querySelectorAll('[data-result]')];
 if(e.key==='Escape'){if(forcedRelocateSession){cancelForcedRelocate();return}if(forcedPointSession){stopForcedWaypointMode();return}hideSearch();clearSearchPreviewMarker();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  if(!items.length)return;e.preventDefault();searchFocus=(searchFocus+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
  items.forEach((x,i)=>{x.classList.toggle('keyboard-active',i===searchFocus);x.setAttribute('aria-selected',String(i===searchFocus))});items[searchFocus].scrollIntoView({block:'nearest'});
 }else if(e.key==='Enter'){
  e.preventDefault();if(searchFocus>=0&&searchChoices[searchFocus])selectSearchResult(searchChoices[searchFocus]);
  else if(searchChoices.length)selectSearchResult(searchChoices[0]);
  else if($('place-search').value.trim().length>=2)searchPlaces();
 }
}
function initMapSelectClickTargets(){
 document.querySelectorAll('.map-select').forEach(box=>{
  const sel=box.querySelector('select');if(!sel)return;
  let display=box.querySelector('.map-select-label');if(!display){display=document.createElement('span');display.className='map-select-label';box.append(display)}
  const update=()=>{display.textContent=sel.options[sel.selectedIndex]?.textContent||''};
  sel.addEventListener('change',update);box.addEventListener('click',e=>{if(e.target!==sel){try{sel.showPicker()}catch(_){sel.focus();sel.click()}}});
  new MutationObserver(update).observe(sel,{childList:true,subtree:true});update();
 });
}
function autoSchedule(){const arr=stops();if(arr.length<2){toast('נדרשות לפחות שתי עצירות ביום');return}retimeAfterOrderChange(selectedDay);save();renderSchedule();renderMarkers();toast(routeLegsForOrder(selectedDay)?'השעות עודכנו לפי משכי הביקור וזמני הדרך':'השעות עודכנו באומדן גס; יתוקנו אוטומטית עם קבלת זמני הדרך')}
function download(filename,content,mime){
 const blob=new Blob([content],{type:mime});const a=document.createElement('a'),url=URL.createObjectURL(blob);
 a.href=url;a.download=filename;a.style.display='none';document.body.appendChild(a);
 a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function exportTrip(){
 try{
  const safe=JSON.parse(JSON.stringify(state));
  if(safe.settings){safe.settings.googleKey='';delete safe.settings.mapyKey;}
  const filename='ronny-trip-'+(state.startDate||new Date().toISOString().slice(0,10))+'.json';
  const content=JSON.stringify(safe,null,2);
  if(typeof window.showSaveFilePicker==='function'){
   let handle;
   try{
    handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'קובץ גיבוי RONNY (JSON)',accept:{'application/json':['.json']}}]});
   }catch(err){
    if(err?.name==='AbortError')return;
    // Unsupported context/permissions: do not lose the backup; try standard download.
   }
   if(handle){
    const writable=await handle.createWritable();
    try{await writable.write(content);await writable.close();}
    catch(err){try{await writable.abort()}catch{}throw err}
    toast('הקובץ נשמר בשם ובמיקום שבחרת. מפתחות API אינם כלולים.');
    return;
   }
  }
  download(filename,content,'application/json;charset=utf-8');
  toast('הגיבוי הורד. אם לא נפתחה חלונית שמירה בשם, בדוק את תיקיית ההורדות או הפעל בדפדפן בחירת מיקום לכל הורדה.');
 }catch(err){
  console.error('RONNY JSON export failed',err);
  toast('לא ניתן לייצא JSON: '+(err?.message||'שגיאה לא ידועה'));
 }
}

// Only this device's panel sizes carry over; a trip's structure never leaks into another trip.
function ronnyDeviceLayoutSettings(){const out={};for(const key of ['plannerWidth','railWidth','drawerWidth','plannerUpperHeightV2'])if(key in (state.settings||{}))out[key]=state.settings[key];return out}
function validateTrip(d){if(!d||typeof d.title!=='string'||!Array.isArray(d.days)||d.days.length<1||d.days.length>100)throw Error('מבנה קובץ לא תקין');for(const day of d.days){day.segments=Array.isArray(day.segments)?day.segments.filter(x=>x&&typeof x.id==='string'&&typeof x.label==='string'&&/^\d{2}:\d{2}$/.test(x.start||'')&&/^\d{2}:\d{2}$/.test(x.end||'')).slice(0,32):[];if(!Array.isArray(day.stops)||day.stops.length>300)throw Error('רשימת עצירות לא תקינה');for(const s of day.stops){if(typeof s.name!=='string'||!Number.isFinite(+s.lat)||!Number.isFinite(+s.lng)||Math.abs(+s.lat)>90||Math.abs(+s.lng)>180)throw Error('קואורדינטות או שמות לא תקינים');s.id=typeof s.id==='string'?s.id:uid();s.type=types[s.type]?s.type:'other';s.time=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time||'')?s.time:'09:00';s.duration=Math.max(0,Number(s.duration)||0);s.cost=Math.max(0,Number(s.cost)||0);s.notes=String(s.notes||'');s.description=String(s.description||'');if(s.leg){const l=s.leg;if(!l||typeof l!=='object'||!['auto','draw','pencil','straight'].includes(l.mode)||typeof l.fromId!=='string'){delete s.leg}else{s.leg={fromId:l.fromId,mode:l.mode,label:String(l.label||'').slice(0,90),minutes:routeLegMinutes(l),minutesMode:l.minutesMode==='extra'&&l.mode==='auto'?'extra':'total',profile:Object.hasOwn(TRAVEL_MODES,l.profile)?l.profile:null,viaPoints:Array.isArray(l.viaPoints)?l.viaPoints.filter(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(+x))&&Math.abs(+p[0])<=90&&Math.abs(+p[1])<=180).slice(0,16).map(p=>[+p[0],+p[1]]):[],path:Array.isArray(l.path)?l.path.filter(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(+x))&&Math.abs(+p[0])<=90&&Math.abs(+p[1])<=180).slice(0,120).map(p=>[+p[0],+p[1]]):[]}}}}}if(d.settings){delete d.settings.mapyKey;delete d.settings.routingProvider;}return {...d,photos:Array.isArray(d.photos)?d.photos.filter(p=>p&&typeof p.id==='string'&&validPoint(p)&&typeof p.data==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(p.data)&&p.data.length<600000).slice(0,120):[],settings:{...ronnyDeviceLayoutSettings(),...d.settings,googleKey:'',mapStyle:normalizeMapStyle(d.settings?.mapStyle),layerVisibility:normalizeLayerVisibility(d.settings?.layerVisibility)}}}
function setRail(name){document.querySelectorAll('.rail-btn').forEach(e=>e.classList.remove('active'));$('rail-'+name)?.classList.add('active')}
function setPlannerCollapsed(flag){
 if(innerWidth<=760){if(!flag)showPlan();else showMap();return}
 document.querySelector('.app').classList.toggle('planner-collapsed',flag);$('planner-ribbon-open')?.setAttribute('aria-expanded',String(!flag));
 $('planner-resizer').setAttribute('aria-label',flag?'פתח את פאנל התכנון; גרור כדי לשנות רוחב':'סגור את פאנל התכנון; גרור כדי לשנות רוחב');
 try{localStorage.setItem('ronny-planner-collapsed-v1',flag?'true':'false')}catch(e){}
 if(!flag)setRail('plan');else setRail(null);
 setTimeout(()=>{map?.invalidateSize({pan:false});if(googleMode&&window.google&&googleMap)google.maps.event.trigger(googleMap,'resize')},360);
}
function showPlan(){const open=innerWidth<=760?$('planner').classList.contains('show-mobile'):!document.querySelector('.app').classList.contains('planner-collapsed');closeDrawer();if(innerWidth<=760){$('planner').classList.add('show-mobile');setRail('plan')}else{setPlannerCollapsed(open);if(!open)$('planner').scrollTop=0}}
function showMap(){closeDrawer();if(innerWidth<=760){$('planner').classList.remove('show-mobile');setRail('map')}else setPlannerCollapsed(true);setTimeout(()=>map?.invalidateSize({pan:false}),260)}
// Patch 140: phone map mode — previous/next point arrows in the top bar.
// The route points of the selected day, in order; side points, ideas and the automatic loop/walk ends are skipped.
function ronnyPointNavList(){return (state.days[selectedDay]?.stops||[]).filter(s=>validPoint(s)&&!s.autoLoopEnd&&!s.autoWalkEnd&&!isMapOnlyPoint(s))}
function ronnyPointNavStep(dir){const list=ronnyPointNavList();if(!list.length)return;const at=list.findIndex(s=>s.id===selectedStop);const next=at<0?(dir>0?0:list.length-1):Math.max(0,Math.min(list.length-1,at+dir));if(next===at)return;focusStop(list[next].id,{center:true})}
function ronnyPointNavSync(){const box=$('ronny-point-nav');if(!box)return;const list=ronnyPointNavList(),at=list.findIndex(s=>s.id===selectedStop);box.hidden=!list.length;$('point-nav-count').textContent=at<0?list.length+' נקודות':(at+1)+'/'+list.length;$('point-nav-name').textContent=at<0?'היום':list[at].name||'נקודה';$('point-nav-prev').disabled=at===0;$('point-nav-next').disabled=at===list.length-1;$('point-nav-label').title=at<0?'עבור לנקודה הראשונה':'פתח את '+(list[at].name||'הנקודה')}
function ronnyPointNavOpen(){const list=ronnyPointNavList();if(!list.length)return;const cur=list.find(s=>s.id===selectedStop);if(cur)openPointQuick(cur.id);else focusStop(list[0].id,{center:true})}

function ronnyBudgetExpenses(){
 if(!Array.isArray(state.extraExpenses))state.extraExpenses=[];
 return state.extraExpenses;
}
function ronnyBudgetAmount(value){
 if(String(value).trim()==='')return null;
 const n=Number(value);
 return Number.isFinite(n)&&n>=0&&n<=1e9?Math.round(n*100)/100:null;
}
function ronnyBudgetDayOptions(chosen){
 return '<option value="">כל הטיול (הוצאה כללית)</option>'+state.days.map((day,i)=>
  '<option value="'+esc(day.dayId)+'"'+(chosen===day.dayId?' selected':'')+'>יום '+(i+1)+' · '+esc(day.label||'')+'</option>'
 ).join('');
}
function ronnyBudgetModel(){
 const expenses=ronnyBudgetExpenses(),counted=ronnyCountedCosts();
 const byDay=state.days.map((day,i)=>({
  i,dayId:day.dayId,
  total:(day.stops||[]).reduce((total,stop)=>total+ronnyCountedCost(stop,counted),0)+
   expenses.filter(item=>item.dayId===day.dayId).reduce((total,item)=>total+item.amount,0)
 }));
 const general=expenses.filter(item=>!byDay.some(day=>day.dayId===item.dayId))
  .reduce((sum,item)=>sum+item.amount,0);
 return {byDay,general,total:byDay.reduce((sum,day)=>sum+day.total,0)+general};
}
function ronnyBudgetMarkup(){
 const expenses=ronnyBudgetExpenses();
 const {byDay,general,total}=ronnyBudgetModel();
 const peak=Math.max(1,...byDay.map(day=>day.total));
 return '<div class="ronny-budget-summary">'+
  '<span>סך עלויות מתוכננות</span><strong data-budget-total>'+money(total)+'</strong>'+
  '<small>עלויות מנקודות המסלול והוצאות שהוספת בעצמך. לא מתבצע אומדן מחירים אוטומטי.</small></div>'+
  '<section class="ronny-expenses" aria-labelledby="budget-expenses-title">'+
  '<h3 id="budget-expenses-title">הוצאות חופשיות</h3>'+
  '<p class="ronny-budget-hint">אפשר להוסיף כל הוצאה, למשל רכב, דלק, חניה או ביטוח, בלי ליצור נקודת מסלול.</p>'+
  '<div class="ronny-expenses-list">'+(expenses.map(item=>
   '<div class="ronny-expense-row" data-budget-row="'+esc(item.id)+'">'+
   '<div class="ronny-expense-pair"><label>שם ההוצאה<input type="text" data-budget-field="name" required maxlength="90" value="'+esc(item.name)+'" aria-label="שם ההוצאה"></label>'+
   '<label>סכום (₪)<input type="number" data-budget-field="amount" min="0" max="1000000000" step="0.01" required value="'+item.amount+'" aria-label="סכום ההוצאה"></label></div>'+
   '<div class="ronny-expense-pair"><label>שיוך ליום<select data-budget-field="dayId" aria-label="יום ההוצאה">'+ronnyBudgetDayOptions(item.dayId)+'</select></label>'+
   '<button type="button" data-budget-delete aria-label="מחק הוצאה '+esc(item.name)+'" title="מחק הוצאה">'+icon('trash-2','small-icon')+' מחיקה</button></div></div>'
  ).join('')||'<p class="ronny-budget-empty">עדיין לא הוספת הוצאות חופשיות.</p>')+'</div>'+
  '<form id="ronny-expense-add" class="ronny-expense-add">'+
  '<div class="ronny-expense-pair"><label>הוצאה חדשה<input name="name" type="text" maxlength="90" placeholder="למשל השכרת רכב" required></label>'+
  '<label>סכום (₪)<input name="amount" type="number" min="0" max="1000000000" step="0.01" placeholder="0" required></label></div>'+
  '<label>שיוך ליום<select name="dayId">'+ronnyBudgetDayOptions('')+'</select></label>'+
  '<button class="btn btn-soft" type="submit">'+icon('plus-circle','small-icon')+' הוסף הוצאה</button></form></section>'+
  '<section class="ronny-budget-days" aria-labelledby="budget-days-title"><h3 id="budget-days-title">חלוקה לפי ימים</h3>'+
  byDay.map(day=>'<div class="ronny-budget-day"><div><strong>יום '+(day.i+1)+'</strong><span>'+money(day.total)+'</span></div>'+
   '<div class="ronny-budget-track"><div style="width:'+Math.min(100,Math.max(0,day.total/peak*100))+'%"></div></div></div>').join('')+
  (general>0?'<p class="ronny-budget-general">הוצאות כלליות שאינן משויכות ליום: <strong>'+money(general)+'</strong></p>':'')+
  '</section>';
}
function ronnyBudgetBind(){
 const container=$('drawer-body');
 const add=container.querySelector('#ronny-expense-add');
 if(!add)return;
 const redraw=()=>{
  const current=container.scrollTop;
  container.innerHTML=ronnyBudgetMarkup();
  container.scrollTop=current;
  ronnyBudgetBind();refreshIcons();
 };
 add.addEventListener('submit',event=>{
  event.preventDefault();
  if(!add.reportValidity())return;
  const name=add.elements.namedItem('name').value.trim().slice(0,90);
  const amount=ronnyBudgetAmount(add.elements.namedItem('amount').value);
  if(!name||amount===null){toast('נא להזין שם וסכום תקין');return}
  const dayId=add.elements.namedItem('dayId').value||null;
  ronnyBudgetExpenses().push({id:uid(),name,amount,
   dayId:state.days.some(day=>day.dayId===dayId)?dayId:null});
  save();redraw();
  container.querySelector('#ronny-expense-add [name="name"]')?.focus();
 });
 container.querySelectorAll('[data-budget-row]').forEach(row=>{
  const id=row.dataset.budgetRow;
  const getItem=()=>ronnyBudgetExpenses().find(item=>item.id===id);
  row.querySelectorAll('[data-budget-field]').forEach(field=>field.addEventListener('change',()=>{
   const item=getItem();if(!item)return;
   if(!field.reportValidity())return;
   if(field.dataset.budgetField==='name'){
    const value=field.value.trim().slice(0,90);
    if(!value){field.setCustomValidity('יש להזין שם להוצאה');field.reportValidity();return}
    field.setCustomValidity('');item.name=value;
   }else if(field.dataset.budgetField==='amount'){
    const value=ronnyBudgetAmount(field.value);
    if(value===null){field.setCustomValidity('יש להזין סכום תקין');field.reportValidity();return}
    field.setCustomValidity('');item.amount=value;
   }else{
    item.dayId=state.days.some(day=>day.dayId===field.value)?field.value:null;
   }
   save();redraw();
  }));
  row.querySelector('[data-budget-delete]')?.addEventListener('click',()=>{
   const index=ronnyBudgetExpenses().findIndex(item=>item.id===id);
   if(index<0)return;
   ronnyBudgetExpenses().splice(index,1);save();redraw();
  });
 });
}
function showBudget(){
 openDrawer('סקירת תקציב','BUDGET','סיכום התכנון הכספי של הטיול',
  ronnyBudgetMarkup(),'<button class="btn btn-primary" id="budget-close">סיום</button>');
 $('budget-close').onclick=closeDrawer;
 ronnyBudgetBind();
}
function showLodging(){const nights=ronnyNightIndex();const shared=nights.groups.map(g=>{const cost=TripModel.nightCost(g);return {...g.owner,cost:cost.total,day:g.members[0].day,ronnyCombined:!!state.days[g.members[0].day]?.loop,ronnyNight:g}});const single=state.days.flatMap((d,i)=>{const end=(d.stops||[]).filter(s=>s.type==='hotel'||(s.type==='end'&&!(d.loop&&s.autoLoopEnd)));const start=d.loop?(d.stops||[]).find(s=>s.type==='start'):null;return [...(start?[start]:[]),...end].filter(s=>!nights.byStop.has(s.id)).map(s=>({...s,day:i,ronnyCombined:!!(d.loop&&s===start)}))});const hotels=[...shared,...single].sort((a,b)=>a.day-b.day);const body=`<p class="footnote">רשימת המקומות שהוגדרו כלינה. לחץ על מלון כדי לערוך פרטי הזמנה, תאריכים והערות.</p>${hotels.map(s=>`<button data-lodge="${esc(s.id)}" style="width:100%;display:flex;align-items:center;gap:12px;text-align:right;border:1px solid #e5eef1;padding:15px;border-radius:13px;background:white;margin-bottom:12px;cursor:pointer"><span class="ronny-lodge-symbol">${pointSymbol(s.ronnyCombined?'loop':pointTypeAlias(s.type))}</span><span style="flex:1"><strong style="display:block">${esc(s.ronnyNight?(ronnyIsAutoEndpointName(s.name)?'לינה אחרי יום '+(s.day+1):s.name):s.ronnyCombined?'נקודת התחלה/סיום יום '+(s.day+1):s.type==='end'?'נקודת סיום יום '+(s.day+1):s.name)}</strong>${!s.ronnyNight&&!ronnyIsAutoEndpointName(s.name)&&s.type!=='hotel'?`<small class="ronny-lodge-place">${esc(s.name)}</small>`:''}<small style="color:#8194a0">${s.ronnyNight?`${s.ronnyNight.nights.length>1?s.ronnyNight.nights.length+' לילות':'לילה אחד'} · יום ${s.ronnyNight.members[0].day+1} ← יום ${s.ronnyNight.members.at(-1).day+1}`:`יום ${s.day+1}`} · ${esc(dayDate(s.day))}</small></span><strong>${money(s.cost)}</strong></button>`).join('')||'<div class="no-stops"><strong>לא הוגדרו מקומות לינה</strong><p>הוסף נקודה מסוג לינה כדי לרכז כאן את מקומות האירוח.</p></div>'}`;openDrawer('מקומות לינה','ACCOMMODATION','כל הלינות לאורך המסלול',body,`<button class="btn btn-primary" id="new-lodge">${icon('plus')} הוספת לינה</button>`);$('new-lodge').onclick=()=>openStopForm(null,null,'end');$('drawer-body').querySelectorAll('[data-lodge]').forEach(b=>b.onclick=()=>openPointQuick(b.dataset.lodge))}
/* RONNY version history is loaded from PATCH NOTES JSON files in the deployment. */
const RONNY_PATCH_INDEX_URL='./PATCH%20NOTES/index.json';
let ronnyPatchNotesCache=null;
let ronnyPatchNotesPromise=null;
