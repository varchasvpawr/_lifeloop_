import { db } from '../lib/platform.js';
import { getProfile, jsonBody, boundedText, logActivity, publishUser, publishCommunity } from '../lib/core.js';

export const access='user';
export const methods=['GET','POST','PATCH','DELETE'];

async function handler(req,res){
  const userId=String(req.user.id);
  try{
    const profile=await getProfile(req.user);
    if(req.method==='GET'){
      const [challenges,board]=await Promise.all([
        db.query('SELECT c.id,c.title,c.description,c.category,c.points,c.starts_at,c.ends_at,c.active,e.status AS entry_status,e.progress AS entry_progress,e.project_id FROM challenges c LEFT JOIN challenge_entries e ON e.challenge_id=c.id AND e.user_id=$1 WHERE c.active=TRUE ORDER BY c.ends_at,c.id',[userId]),
        db.query('SELECT p.user_id,p.display_name,p.life_points FROM app_profiles p WHERE p.life_points>0 ORDER BY p.life_points DESC,p.created_at ASC LIMIT 10')
      ]);
      return res.json({challenges:challenges.rows,leaderboard:board.rows.map((x,i)=>({...x,rank:i+1}))});
    }
    const body=jsonBody(req),action=String(body.action||'');
    const isOrganizer=profile.role==='organizer';
    if(['create','update','delete'].includes(action)&&!isOrganizer)return res.status(403).json({error:'Organizer access is required to manage challenges.'});
    if(action==='create'){
      const title=boundedText(body.title,100),description=boundedText(body.description,1200);
      const points=Number(body.points);
      if(title.length<4||description.length<10||!Number.isInteger(points)||points<1||points>1000)return res.status(400).json({error:'Add a title, a clear description, and 1–1000 points.'});
      const {rows}=await db.query('INSERT INTO challenges (title,description,category,points,ends_at,active,created_by) VALUES ($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE+7),TRUE,$6) RETURNING id,title,description,category,points,starts_at,ends_at,active',[title,description,boundedText(body.category,40)||'Reuse',points,body.ends_at||null,userId]);
      await publishCommunity('challenges',rows[0].id);
      return res.status(201).json({challenge:rows[0]});
    }
    if(action==='update'||action==='delete'){
      const id=Number(body.id);
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid challenge.'});
      if(action==='delete'){
        await db.query('DELETE FROM challenges WHERE id=$1',[id]);
        await publishCommunity('challenges',id);
        return res.json({ok:true});
      }
      const title=boundedText(body.title,100),description=boundedText(body.description,1200),points=Number(body.points);
      if(title.length<4||description.length<10||!Number.isInteger(points)||points<1||points>1000)return res.status(400).json({error:'Check the challenge title, description, and points.'});
      const {rows}=await db.query('UPDATE challenges SET title=$1,description=$2,category=$3,points=$4,ends_at=COALESCE($5::date,CURRENT_DATE+7),active=$6 WHERE id=$7 RETURNING id,title,description,category,points,starts_at,ends_at,active',[title,description,boundedText(body.category,40)||'Reuse',points,body.ends_at||null,body.active!==false,id]);
      if(!rows.length)return res.status(404).json({error:'Challenge not found.'});
      await publishCommunity('challenges',id);
      return res.json({challenge:rows[0]});
    }
    const challengeId=Number(body.challenge_id);
    if(!Number.isSafeInteger(challengeId)||challengeId<1)return res.status(400).json({error:'Choose an active challenge.'});
    const challenge=(await db.query('SELECT id,title,points FROM challenges WHERE id=$1 AND active=TRUE',[challengeId])).rows[0];
    if(!challenge)return res.status(404).json({error:'Challenge is not available.'});
    if(action==='join'){
      await db.query('INSERT INTO challenge_entries (challenge_id,user_id) VALUES ($1,$2) ON CONFLICT (challenge_id,user_id) DO NOTHING',[challengeId,userId]);
      await logActivity(userId,'challenge_joined','Joined challenge: '+challenge.title,{challenge_id:challengeId});
      await publishUser(userId,'challenges',challengeId);
      await publishUser(userId,'dashboard');
      await publishCommunity('leaderboard');
      return res.json({ok:true});
    }
    if(action==='progress'){
      const progress=Math.max(0,Math.min(99,Number(body.progress)||0));
      const {rows}=await db.query("UPDATE challenge_entries SET progress=$1 WHERE challenge_id=$2 AND user_id=$3 AND status='joined' RETURNING id",[progress,challengeId,userId]);
      if(!rows.length)return res.status(409).json({error:'Join the challenge before updating progress.'});
      await publishUser(userId,'challenges',challengeId);
      return res.json({ok:true,progress});
    }
    if(action==='submit'){
      const projectId=Number(body.project_id);
      const note=boundedText(body.note,500);
      if(!Number.isSafeInteger(projectId)||projectId<1)return res.status(400).json({error:'Choose one of your completed projects as proof.'});
      const project=(await db.query("SELECT id,title FROM projects WHERE user_id=$1 AND id=$2 AND status='completed'",[userId,projectId])).rows[0];
      if(!project)return res.status(400).json({error:'Only your completed projects can be submitted.'});
      const {rows}=await db.query("UPDATE challenge_entries SET status='submitted',project_id=$1,submission_note=$2,submitted_at=now(),progress=100 WHERE challenge_id=$3 AND user_id=$4 AND status IN ('joined','rejected') RETURNING id",[projectId,note,challengeId,userId]);
      if(!rows.length)return res.status(409).json({error:'Join the challenge first. Submissions already being reviewed cannot be changed.'});
      await logActivity(userId,'challenge_submitted','Submitted “'+challenge.title+'” for review',{challenge_id:challengeId,project_id:projectId});
      await publishUser(userId,'challenges',challengeId);
      await publishUser(userId,'dashboard');
      await publishCommunity('submissions');
      return res.json({ok:true,status:'submitted'});
    }
    return res.status(400).json({error:'Choose a supported challenge action.'});
  }catch(error){
    console.error('challenges route failed',error?.message||error);
    res.status(500).json({error:'Could not update challenges right now.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
