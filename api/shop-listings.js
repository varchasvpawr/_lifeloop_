import { db } from '../lib/platform.js';
import { boundedText, publishUser } from '../lib/core.js';

export const access='user';
export const methods=['GET','POST'];

const validUrl=value=>{
  if(!value)return '';
  try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.toString().slice(0,180):null}catch{return null}
};
async function handler(req,res){
  const userId=String(req.user.id);
  try{
    if(req.method==='GET'){
      const {rows}=await db.query('SELECT id,name,category,address,phone,website,opening_hours,accepted_materials,lat,lng,status,created_at,updated_at FROM recycler_listings WHERE owner_user_id=$1',[userId]);
      return res.json({listing:rows[0]||null});
    }
    const b=req.body||{},name=boundedText(b.name,120),category=boundedText(b.category,80),address=boundedText(b.address,240),phone=boundedText(b.phone,60),opening=boundedText(b.opening_hours,120),accepted=boundedText(b.accepted_materials,240),lat=Number(b.lat),lng=Number(b.lng),website=validUrl(b.website);
    if(name.length<3||category.length<3||address.length<6)return res.status(400).json({error:'Add the shop name, recycling type, and public business address.'});
    if(!Number.isFinite(lat)||lat < -85||lat>85||!Number.isFinite(lng)||lng < -180||lng>180)return res.status(400).json({error:'Enter valid map coordinates for the shop.'});
    if(website===null)return res.status(400).json({error:'Website must start with https:// or http://.'});
    const {rows}=await db.query("INSERT INTO recycler_listings (owner_user_id,name,category,address,phone,website,opening_hours,accepted_materials,lat,lng,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending') ON CONFLICT(owner_user_id) DO UPDATE SET name=EXCLUDED.name,category=EXCLUDED.category,address=EXCLUDED.address,phone=EXCLUDED.phone,website=EXCLUDED.website,opening_hours=EXCLUDED.opening_hours,accepted_materials=EXCLUDED.accepted_materials,lat=EXCLUDED.lat,lng=EXCLUDED.lng,status='pending',reviewed_by=NULL,reviewed_at=NULL,updated_at=now() RETURNING id,name,category,address,phone,website,opening_hours,accepted_materials,lat,lng,status,created_at,updated_at",[userId,name,category,address,phone,website,opening,accepted,lat,lng]);
    await publishUser(userId,'shop-listing',rows[0].id);
    res.status(201).json({listing:rows[0],message:'Listing sent for organizer review. It will appear on the public map after approval.'});
  }catch(error){
    console.error('shop listing failed',error?.message||error);
    res.status(500).json({error:'Could not save this shop listing.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
