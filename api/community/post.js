import { db } from '../../lib/platform.js';
import { jsonBody, boundedText, publishCommunity } from '../../lib/core.js';

export const access='user';
export const methods=['PATCH','DELETE'];

async function handler(req,res){
  const userId=String(req.user.id),body=jsonBody(req),id=Number(body.id);
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid post.'});
  try{
    const current=(await db.query("SELECT id,title,body,material FROM community_posts WHERE id=$1 AND user_id=$2 AND status='published'",[id,userId])).rows[0];
    if(!current)return res.status(404).json({error:'Your post was not found.'});
    if(req.method==='DELETE'){
      await db.query('DELETE FROM community_posts WHERE id=$1 AND user_id=$2',[id,userId]);
      await publishCommunity('posts',id);
      return res.json({ok:true});
    }
    const title=body.title===undefined?current.title:boundedText(body.title,120);
    const text=body.body===undefined?current.body:boundedText(body.body,1800);
    const material=body.material===undefined?current.material:boundedText(body.material,100);
    if(title.length<3||text.length<5)return res.status(400).json({error:'Add a clear title and a short description.'});
    const {rows}=await db.query('UPDATE community_posts SET title=$1,body=$2,material=$3,updated_at=now() WHERE id=$4 AND user_id=$5 RETURNING id,title,body,material,updated_at',[title,text,material,id,userId]);
    await publishCommunity('posts',id);
    res.json({post:rows[0]});
  }catch(error){
    console.error('community post route failed',error?.message||error);
    res.status(500).json({error:'Could not save this post.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
