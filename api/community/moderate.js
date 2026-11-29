import { db } from '../../lib/platform.js';
import { getProfile, jsonBody, publishCommunity } from '../../lib/core.js';

export const access='user';
export const methods=['POST'];

async function handler(req,res){
  try{
    const profile=await getProfile(req.user);
    if(profile.role!=='organizer')return res.status(403).json({error:'Organizer access is required to moderate posts.'});
    const body=jsonBody(req),id=Number(body.post_id),status=String(body.status||'');
    if(!Number.isSafeInteger(id)||id<1||!['published','hidden'].includes(status))return res.status(400).json({error:'Choose a post and a moderation status.'});
    const {rows}=await db.query('UPDATE community_posts SET status=$1,updated_at=now() WHERE id=$2 RETURNING id,status',[status,id]);
    if(!rows.length)return res.status(404).json({error:'Post not found.'});
    await publishCommunity('posts',id);
    res.json({ok:true,status:rows[0].status});
  }catch(error){
    console.error('community moderation failed',error?.message||error);
    res.status(500).json({error:'Could not moderate the post.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
