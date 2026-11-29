import { db } from '../../lib/platform.js';
import { jsonBody, publishCommunity } from '../../lib/core.js';

export const access='user';
export const methods=['POST','DELETE'];

async function handler(req,res){
  const body=jsonBody(req),id=Number(body.post_id),userId=String(req.user.id);
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a post first.'});
  try{
    const post=(await db.query("SELECT id FROM community_posts WHERE id=$1 AND status='published'",[id])).rows[0];
    if(!post)return res.status(404).json({error:'Post not found.'});
    if(req.method==='POST')await db.query('INSERT INTO post_likes (user_id,post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',[userId,id]);
    else await db.query('DELETE FROM post_likes WHERE user_id=$1 AND post_id=$2',[userId,id]);
    const result=await db.query('SELECT COUNT(*)::int AS likes FROM post_likes WHERE post_id=$1',[id]);
    await publishCommunity('likes',id);
    res.json({liked:req.method==='POST',likes:Number(result.rows[0].likes)});
  }catch(error){
    console.error('community like route failed',error?.message||error);
    res.status(500).json({error:'Could not update this like.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
