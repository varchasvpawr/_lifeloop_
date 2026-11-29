import { db } from '../../lib/platform.js';
import { jsonBody, boundedText, logActivity, publishUser, publishCommunity } from '../../lib/core.js';

export const access='user';
export const methods=['GET','POST','DELETE'];

async function handler(req,res){
  const userId=String(req.user.id);
  try{
    const body=jsonBody(req);
    if(req.method==='GET'){
      const postId=Number(req.query?.post_id);
      if(!Number.isSafeInteger(postId)||postId<1)return res.status(400).json({error:'Choose a post first.'});
      const {rows}=await db.query("SELECT c.id,c.user_id,c.post_id,c.body,c.created_at,p.display_name,(c.user_id=$2) AS owned FROM post_comments c JOIN app_profiles p ON p.user_id=c.user_id WHERE c.post_id=$1 AND EXISTS(SELECT 1 FROM community_posts cp WHERE cp.id=$1 AND cp.status='published') ORDER BY c.created_at ASC LIMIT 200",[postId,userId]);
      return res.json({comments:rows});
    }
    if(req.method==='DELETE'){
      const id=Number(body.id);
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a comment.'});
      const removed=await db.query('DELETE FROM post_comments WHERE id=$1 AND user_id=$2 RETURNING post_id',[id,userId]);
      if(!removed.rows.length)return res.status(404).json({error:'Your comment was not found.'});
      await publishCommunity('comments',removed.rows[0].post_id);
      return res.json({ok:true});
    }
    const postId=Number(body.post_id),text=boundedText(body.body,800);
    if(!Number.isSafeInteger(postId)||postId<1||text.length<2)return res.status(400).json({error:'Choose a post and write a short comment.'});
    const exists=await db.query("SELECT id,user_id FROM community_posts WHERE id=$1 AND status='published'",[postId]);
    if(!exists.rows.length)return res.status(404).json({error:'Post not found.'});
    const {rows}=await db.query('INSERT INTO post_comments (user_id,post_id,body) VALUES ($1,$2,$3) RETURNING id,user_id,post_id,body,created_at',[userId,postId,text]);
    const name=(await db.query('SELECT display_name FROM app_profiles WHERE user_id=$1',[userId])).rows[0]?.display_name||'Maker';
    rows[0].display_name=name;rows[0].owned=true;
    await logActivity(userId,'comment_added','Commented on a community post',{post_id:postId});
    await publishCommunity('comments',postId);
    await publishUser(userId,'community',postId);
    await publishUser(userId,'dashboard');
    res.status(201).json({comment:rows[0]});
  }catch(error){
    console.error('community comments route failed',error?.message||error);
    res.status(500).json({error:'Could not update comments.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
