import { db } from '../lib/platform.js';
import { getProfile, jsonBody, boundedText, logActivity, publishUser } from '../lib/core.js';

export const access='user';
export const methods=['GET','POST'];

async function handler(req,res){
  const userId=String(req.user.id);
  try{
    await getProfile(req.user);
    if(req.method==='GET'){
      const {rows}=await db.query('SELECT id,requested_role,note,status,created_at,reviewed_at FROM role_requests WHERE user_id=$1 ORDER BY created_at DESC',[userId]);
      return res.json({requests:rows});
    }
    const body=jsonBody(req),role=String(body.role||'');
    if(!['mentor','organizer'].includes(role))return res.status(400).json({error:'Choose Mentor or Organizer.'});
    const pending=(await db.query("SELECT id FROM role_requests WHERE user_id=$1 AND requested_role=$2 AND status='pending'",[userId,role])).rows[0];
    if(pending)return res.status(409).json({error:'You already have a request waiting for review.'});
    const {rows}=await db.query("INSERT INTO role_requests (user_id,requested_role,note) VALUES ($1,$2,$3) RETURNING id,requested_role,note,status,created_at",[userId,role,boundedText(body.note,500)]);
    await logActivity(userId,'role_requested','Requested '+role+' access',{request_id:rows[0].id});
    await publishUser(userId,'role-requests');
    return res.status(201).json({request:rows[0]});
  }catch(error){
    console.error('role requests route failed',error?.message||error);
    return res.status(500).json({error:'Could not save your role request.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
