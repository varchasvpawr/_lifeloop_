import { db, storage } from '../../lib/platform.js';
import { getProfile, jsonBody, boundedText, publishUser } from '../../lib/core.js';

export const access='user';
export const methods=['GET','POST'];

async function handler(req,res){
  try{
    const profile=await getProfile(req.user);
    if(!['mentor','organizer'].includes(profile.role))return res.status(403).json({error:'Mentor access is required.'});
    if(req.method==='GET'){
      const {rows}=await db.query("SELECT e.id AS entry_id,e.status,e.progress,e.submission_note,e.submitted_at,e.mentor_feedback,e.project_id,c.title AS challenge_title,p.user_id AS maker_id,p.display_name AS maker_name,j.title AS project_title,j.description AS project_description,j.material,j.image_key FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id JOIN app_profiles p ON p.user_id=e.user_id LEFT JOIN projects j ON j.id=e.project_id WHERE e.status='submitted' ORDER BY e.submitted_at ASC LIMIT 100");
      return res.json({reviews:await Promise.all(rows.map(async r=>({...r,image_url:r.image_key?await storage.url(r.image_key).catch(()=>null):null})))});
    }
    const body=jsonBody(req),id=Number(body.entry_id),feedback=boundedText(body.feedback,1000);
    if(!Number.isSafeInteger(id)||id<1||feedback.length<3)return res.status(400).json({error:'Choose a submission and add helpful feedback.'});
    const entry=(await db.query("SELECT id,user_id FROM challenge_entries WHERE id=$1 AND status='submitted'",[id])).rows[0];
    if(!entry)return res.status(404).json({error:'This submission is no longer waiting for feedback.'});
    await db.query('UPDATE challenge_entries SET mentor_feedback=$1,mentor_feedback_by=$2 WHERE id=$3',[feedback,String(req.user.id),id]);
    await db.query('INSERT INTO activity_events (user_id,event_type,title,details) VALUES ($1,\'mentor_feedback\',$2,$3::jsonb)',[entry.user_id,'A mentor left feedback on your challenge submission.',JSON.stringify({entry_id:id})]);
    await publishUser(entry.user_id,'challenges',id);
    res.json({ok:true});
  }catch(error){
    console.error('mentor review route failed',error?.message||error);
    res.status(500).json({error:'Could not save mentor feedback.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
