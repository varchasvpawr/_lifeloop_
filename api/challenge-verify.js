import { db } from '../lib/platform.js';
import { getProfile, jsonBody, logActivity, publishUser, publishCommunity } from '../lib/core.js';

export const access='user';
export const methods=['POST'];

async function handler(req,res){
  try{
    const profile=await getProfile(req.user);
    if(profile.role!=='organizer')return res.status(403).json({error:'Organizer access is required to verify challenge entries.'});
    const id=Number(jsonBody(req).entry_id);
    if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a challenge submission.'});
    const entry=(await db.query("SELECT e.id,e.user_id,e.challenge_id,c.points,c.title AS challenge_title FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id WHERE e.id=$1 AND e.status='submitted'",[id])).rows[0];
    if(!entry)return res.status(404).json({error:'This entry is no longer waiting for verification.'});
    const changed=await db.query("UPDATE challenge_entries SET status='verified',verified_by=$1,verified_at=now() WHERE id=$2 AND status='submitted' RETURNING id",[String(req.user.id),id]);
    if(!changed.rowCount)return res.status(409).json({error:'Another organizer already reviewed this entry.'});
    const award=await db.query("INSERT INTO point_events (user_id,source_type,source_id,points) VALUES ($1,'challenge',$2,$3) ON CONFLICT (user_id,source_type,source_id) DO NOTHING RETURNING id", [entry.user_id,String(entry.challenge_id),Number(entry.points)]);
    if(award.rowCount){
      await db.query('INSERT INTO achievements (user_id,badge_code,title) VALUES ($1,\'challenge_maker\',\'Challenge Maker\') ON CONFLICT DO NOTHING',[entry.user_id]);
      await logActivity(entry.user_id,'challenge_verified','Challenge verified: '+entry.challenge_title,{challenge_id:entry.challenge_id,points:Number(entry.points)});
    }
    await publishUser(entry.user_id,'challenges',entry.challenge_id);
    await publishUser(entry.user_id,'dashboard');
    await publishCommunity('leaderboard');
    res.json({ok:true,points_awarded:award.rowCount?Number(entry.points):0});
  }catch(error){
    console.error('challenge verification failed',error?.message||error);
    res.status(500).json({error:'Could not verify this entry.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
