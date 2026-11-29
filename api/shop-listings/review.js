import { db } from '../../lib/platform.js';
import { getProfile, publishUser } from '../../lib/core.js';

export const access='user';
export const methods=['GET','POST'];
async function handler(req,res){
  try{
    const profile=await getProfile(req.user);
    if(profile.role!=='organizer')return res.status(403).json({error:'Organizer access is required to review shop listings.'});
    if(req.method==='GET'){
      const {rows}=await db.query("SELECT id,owner_user_id,name,category,address,phone,website,opening_hours,accepted_materials,lat,lng,created_at FROM recycler_listings WHERE status='pending' ORDER BY created_at ASC LIMIT 50");
      return res.json({listings:rows});
    }
    const id=Number(req.body?.id),status=String(req.body?.status||'');
    if(!Number.isSafeInteger(id)||id<1||!['approved','rejected'].includes(status))return res.status(400).json({error:'Choose a listing and a review outcome.'});
    const {rows}=await db.query('UPDATE recycler_listings SET status=$1,reviewed_by=$2,reviewed_at=now(),updated_at=now() WHERE id=$3 AND status=\'pending\' RETURNING id,owner_user_id,name,status',[status,String(req.user.id),id]);
    if(!rows.length)return res.status(404).json({error:'This listing is no longer pending review.'});
    await publishUser(rows[0].owner_user_id,'shop-listing',id);
    res.json({listing:rows[0]});
  }catch(error){
    console.error('shop listing review failed',error?.message||error);
    res.status(500).json({error:'Could not review this listing.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
