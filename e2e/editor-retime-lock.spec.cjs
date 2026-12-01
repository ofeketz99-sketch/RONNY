'use strict';
// Patch 149: routing can retime a point while its editor is open. Closing the editor without touching
// the time must not save the old time shown in the field as a locked time.
const {test,expect}=require('@playwright/test');
const s=(id,type,lat,lng,extra={})=>({id,type,name:id,lat,lng,time:'09:00',duration:0,cost:0,...extra});
const trip={version:3,title:'בדיקת שעה ישנה בעורך',startDate:'2026-10-31',settings:{travelMode:'driving',mapStyle:'streets',planningResolution:'day'},
 days:[{label:'יום ניתוב',timeAnchor:{kind:'departure',stopId:'origin',time:'09:00'},departureUsesDefault:false,stops:[
  s('origin','start',32,34),
  s('cafe','food',32.3,34.3,{duration:30}),
  s('finish','end',32.31,34.31)
 ]}]};
async function saved(page){return page.evaluate(async()=>{
 const q=indexedDB.open('ronny-trip-library-v1',1);
 const db=await new Promise((ok,bad)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>bad(q.error)});
 try{const r=db.transaction('trips','readonly').objectStore('trips').getAll();
  const rows=await new Promise((ok,bad)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
  return rows.find(x=>x.id===localStorage.getItem('ronny-active-trip-v1'))?.trip;
 }finally{db.close()}
})}
const cafe=async page=>(await saved(page))?.days?.[0]?.stops?.find(x=>x.id==='cafe');
async function load(page,release){
 // Hold every routing request until the editor is open; then answer with a two-hour drive per leg.
 await page.route('**/route/v1/**',async route=>{
  await release;
  try{await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({code:'Ok',routes:[{distance:90000,duration:7200,
   geometry:{coordinates:[[34,32],[34.3,32.3],[34.31,32.31]]},legs:[{distance:90000,duration:7200},{distance:1500,duration:300}]}]})})}catch{}
 });
 await page.route(/tile|arcgisonline|opentopomap/,route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64')}));
 await page.addInitScript(data=>{if(location.hostname==='127.0.0.1'&&!localStorage.getItem('ronny-retime-lock-fixture')){localStorage.setItem('roam-trip-v2',JSON.stringify(data));localStorage.setItem('ronny-retime-lock-fixture','1')}},trip);
 await page.goto('/index.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#map.leaflet-container')).toBeVisible();
 await page.locator('#map-scope').evaluate(el=>{el.value='day';el.dispatchEvent(new Event('change',{bubbles:true}))});
}
async function openEditor(page,id){
 const marker=page.locator('.leaflet-marker-icon[data-ronny-stop-id="'+id+'"]'),panel=page.locator('#point-quick[data-mode="day"]');
 await expect(marker).toBeAttached();
 await expect(async()=>{await marker.evaluate(x=>{if(!x.isConnected)throw Error('marker was redrawn');x.click()});await expect(panel).toHaveClass(/open/,{timeout:1500})}).toPass({timeout:20000});
 await expect(panel.locator('#quick-time')).toBeVisible();
 return panel;
}

test('a point retimed while its editor is open is not locked on close',async({page})=>{
 let release;const held=new Promise(resolve=>{release=resolve});
 await load(page,held);
 const panel=await openEditor(page,'cafe');
 const shown=await panel.locator('#quick-time').inputValue();
 release();
 // Two hours of driving from a 09:00 departure: the cafe moves to 11:00, and the open editor shows it.
 await expect.poll(async()=>(await cafe(page))?.time,{timeout:20000}).toBe('11:00');
 expect(shown).not.toBe('11:00');
 await expect(panel.locator('#quick-time')).toHaveValue('11:00');
 await panel.locator('[data-quick-close]').click();
 await expect(page.locator('#point-quick')).not.toHaveClass(/\bopen\b/);
 await page.waitForTimeout(500);
 const after=await cafe(page);
 expect(after.timeLock).toBeUndefined();
 expect(after.time).toBe('11:00');
});

test('a time the user types is still locked after the schedule was retimed',async({page})=>{
 let release;const held=new Promise(resolve=>{release=resolve});
 await load(page,held);
 const panel=await openEditor(page,'cafe');
 release();
 await expect.poll(async()=>(await cafe(page))?.time,{timeout:20000}).toBe('11:00');
 await panel.locator('#quick-time').fill('12:30');
 await panel.locator('#quick-time').press('Tab');
 await expect.poll(async()=>(await cafe(page))?.timeLock).toBe('12:30');
});
