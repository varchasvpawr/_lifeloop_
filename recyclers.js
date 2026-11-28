import { db } from 'hatchable';

export const access = 'user';
export const methods = ['GET'];

const distanceKm=(a,b,c,d)=>{
  const rad=x=>x*Math.PI/180,dLat=rad(c-a),dLng=rad(d-b);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(dLng/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
};
const clean=(x,n=160)=>String(x||'').trim().slice(0,n);
function fromOSM(element){
  const t=element.tags||{},center=element.center||{},lat=Number(element.lat||center.lat),lng=Number(element.lon||center.lon);
  if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
  const accepted=Object.entries(t).filter(([k,v])=>k.startsWith('recycling:')&&String(v).toLowerCase()==='yes').map(([k])=>k.slice(10).replace(/_/g,' '));
  const address=clean(t['addr:full']||[t['addr:housenumber'],t['addr:street'],t['addr:city']].filter(Boolean).join(' '),220);
  return {id:'osm-'+element.type+'-'+element.id,name:clean(t.name,120)||'Unnamed recycling point',category:clean(t.amenity==='recycling'?'Recycling centre':t.shop==='recycling'?'Recycling shop':'Material collection point',80),address,phone:clean(t['contact:phone']||t.phone,60),website:clean(t['contact:website']||t.website,180),opening_hours:clean(t.opening_hours,120),accepted_materials:accepted.join(', '),lat,lng,source:'OpenStreetMap'};
}
async function lookupOSM(lat,lng,radius){
  const q='[out:json][timeout:12];(nwr(around:'+radius+','+lat+','+lng+')["amenity"="recycling"];nwr(around:'+radius+','+lat+','+lng+')["shop"="recycling"];nwr(around:'+radius+','+lat+','+lng+')["recycling_type"="centre"];);out center tags 40;';
  const hosts=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.osm.ch/api/interpreter'];
  let lastError;
  for(const url of hosts){
    try{
      const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','User-Agent':'LifeLoop AI recycling finder https://lifeloop-ai-d20q.hatchable.site'},body:'data='+encodeURIComponent(q),timeout_ms:12000});
      if(!r.ok){lastError=new Error('Map provider returned '+r.status);continue}
      const data=await r.json();return (data.elements||[]).map(fromOSM).filter(Boolean);
    }catch(error){lastError=error}
  }
  throw lastError||new Error('Map providers unavailable.');
}
export default async function(req,res){
  const lat=Number(req.query?.lat),lng=Number(req.query?.lng),radius=Math.min(20000,Math.max(1000,Number(req.query?.radius)||10000));
  if(!Number.isFinite(lat)||lat < -85||lat>85||!Number.isFinite(lng)||lng < -180||lng>180)return res.status(400).json({error:'Use Find near me to search around your current location.'});
  let local={rows:[]},osm=[],warning='';
  try{
    local=await db.query('SELECT id,name,category,address,phone,website,opening_hours,accepted_materials,lat,lng FROM recycler_listings WHERE status=\'approved\' AND lat BETWEEN $1 AND $2 AND lng BETWEEN $3 AND $4 ORDER BY updated_at DESC LIMIT 60',[lat-radius/111,lat+radius/111,lng-radius/75,lng+radius/75]);
  }catch(error){console.error('approved recycler lookup failed',error?.message||error)}
  try{osm=await lookupOSM(lat,lng,radius)}catch(error){console.warn('OpenStreetMap lookup unavailable',error?.message||error);warning='OpenStreetMap search is temporarily unavailable. Showing approved LifeLoop listings only.'}
  const partnerPlaces=local.rows.map(x=>({...x,id:'shop-'+x.id,source:'LifeLoop partner'}));
  const places=[...partnerPlaces,...osm].map(x=>({...x,distance_km:distanceKm(lat,lng,Number(x.lat),Number(x.lng))}))
    .filter(x=>x.distance_km<=radius/1000).sort((a,b)=>a.distance_km-b.distance_km).slice(0,40);
  res.json({places,center:{lat,lng},radius_m:radius,attribution:'© OpenStreetMap contributors',privacy:'Your coordinates were used for this search only and are not saved by LifeLoop. Confirm accepted materials and opening times with a shop before travelling.',warning});
}