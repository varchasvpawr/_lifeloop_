import { db, events } from '../../lib/platform.js';

export const access='admin';
export const methods=['GET','POST'];

async function handler(req,res){
  try{
    if(req.method==='GET'){
      const [profiles,requests]=await Promise.all([
        db.query('SELECT user_id,email,display_name,role,roles,life_points,created_at FROM app_profiles ORDER BY created_at DESC LIMIT 200'),
        db.query("SELECT r.id,r.user_id,r.requested_role,r.note,r.status,r.created_at,p.display_name,p.email FROM role_requests r JOIN app_profiles p ON p.user_id=r.user_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 200")
      ]);
      return res.json({profiles:profiles.rows,requests:requests.rows});
    }
    const body=req.body||{},id=Number(body.request_id),decision=String(body.decision||'');
    if(!Number.isSafeInteger(id)||id<1||!['approve','reject'].includes(decision))return res.status(400).json({error:'Choose a role request and an action.'});
    const request=(await db.query("SELECT id,user_id,requested_role FROM role_requests WHERE id=$1 AND status='pending'",[id])).rows[0];
    if(!request)return res.status(404).json({error:'That pending request no longer exists.'});
    await db.query('UPDATE role_requests SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3',['approve'===decision?'approved':'rejected',String(req.member?.id||'operator'),id]);
    if(decision==='approve'){
      const profile=(await db.query('SELECT roles FROM app_profiles WHERE user_id=$1',[request.user_id])).rows[0];
      const roles=Array.isArray(profile?.roles)?profile.roles:['student'];
      if(!roles.includes(request.requested_role))roles.push(request.requested_role);
      await db.query('UPDATE app_profiles SET roles=$1::jsonb,role=$2,updated_at=now() WHERE user_id=$3',[JSON.stringify(roles),request.requested_role,request.user_id]);
      await db.query('INSERT INTO activity_events (user_id,event_type,title,details) VALUES ($1,\'role_approved\',$2,$3::jsonb)',[request.user_id,'Your '+request.requested_role+' role request was approved.',JSON.stringify({role:request.requested_role})]);
    }
    try{await events.publish('user:'+request.user_id,'changed',{collection:'profile'});}catch(error){console.warn('role approval event failed',error?.message||error)}
    res.json({ok:true,decision});
  }catch(error){
    console.error('operator role route failed',error?.message||error);
    res.status(500).json({error:'Could not review roles.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
