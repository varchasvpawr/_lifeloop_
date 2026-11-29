import { db, storage } from '../../lib/platform.js';
import { getProfile, logActivity, publishUser } from '../../lib/core.js';

export const access='user';
export const methods=['GET','POST'];
async function handler(req,res){
  try{
    const profile=await getProfile(req.user);
    if(profile.role!=='organizer')return res.status(403).json({error:'Organizer access is required to review final project photos.'});
    if(req.method==='GET'){
      const {rows}=await db.query("SELECT v.id,v.user_id,v.project_id,p.title AS project_title,p.material,v.storage_key,v.ai_status,v.match_score,v.assessment,v.evidence,v.created_at FROM project_verifications v JOIN projects p ON p.id=v.project_id WHERE v.review_status='pending' ORDER BY v.created_at ASC LIMIT 50");
      const reviews=await Promise.all(rows.map(async x=>({...x,image_url:await storage.url(x.storage_key).catch(()=>null)})));
      return res.json({reviews});
    }
    const id=Number(req.body?.id),status=String(req.body?.status||'');
    if(!Number.isSafeInteger(id)||id<1||!['approved','declined'].includes(status))return res.status(400).json({error:'Choose a photo and a review outcome.'});
    const note=String(req.body?.note||'').trim().slice(0,500);
    const {rows}=await db.query("UPDATE project_verifications SET review_status=$1,reviewed_by=$2,reviewed_at=now(),review_note=$3 WHERE id=$4 AND review_status='pending' RETURNING id,user_id,project_id,review_status",[status,String(req.user.id),note,id]);
    if(!rows.length)return res.status(404).json({error:'This photo is no longer waiting for review.'});
    await logActivity(rows[0].user_id,'project_photo_reviewed','Final project photo reviewed',{project_id:rows[0].project_id,status});
    await publishUser(rows[0].user_id,'project-verifications',id);
    res.json({review:rows[0]});
  }catch(error){
    console.error('project photo review failed',error?.message||error);
    res.status(500).json({error:'Could not review this project photo.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
