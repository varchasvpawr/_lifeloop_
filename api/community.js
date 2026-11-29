import { db, storage } from '../lib/platform.js';
import { jsonBody, boundedText, logActivity, publishUser, publishCommunity } from '../lib/core.js';

export const access='user';
export const methods=['GET','POST'];
const MIME=new Set(['image/jpeg','image/png','image/webp']);
const MAX_BYTES=5*1024*1024;

async function handler(req,res){
  const userId=String(req.user.id);
  try{
    if(req.method==='GET'){
      const {rows}=await db.query("SELECT p.id,p.user_id,p.title,p.body,p.material,p.image_key,p.created_at,p.updated_at,a.display_name,(SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id=p.id) AS likes,(SELECT COUNT(*)::int FROM post_comments c WHERE c.post_id=p.id) AS comments,EXISTS(SELECT 1 FROM post_likes ml WHERE ml.post_id=p.id AND ml.user_id=$1) AS liked FROM community_posts p JOIN app_profiles a ON a.user_id=p.user_id WHERE p.status='published' ORDER BY p.created_at DESC LIMIT 100",[userId]);
      return res.json({posts:await Promise.all(rows.map(async p=>({...p,image_url:p.image_key?await storage.url(p.image_key).catch(()=>null):null,owned:p.user_id===userId})))});
    }
    const body=jsonBody(req),title=boundedText(body.title,120),text=boundedText(body.body,1800),material=boundedText(body.material,100);
    if(title.length<3||text.length<5)return res.status(400).json({error:'Add a clear title and a short description.'});
    let imageKey=null;
    const file=(req.files||[]).find(f=>f.field==='image');
    if(file){
      if(!MIME.has(file.contentType))return res.status(415).json({error:'Use a JPG, PNG, or WebP image.'});
      if(file.buffer.length>MAX_BYTES)return res.status(413).json({error:'Image is too large. Choose a file under 5 MB.'});
      const ext=file.contentType==='image/png'?'png':file.contentType==='image/webp'?'webp':'jpg';
      imageKey='lifeloop/community/'+encodeURIComponent(userId)+'/'+crypto.randomUUID()+'.'+ext;
      await storage.put(imageKey,file.buffer,file.contentType);
    }
    const {rows}=await db.query('INSERT INTO community_posts (user_id,title,body,material,image_key) VALUES ($1,$2,$3,$4,$5) RETURNING id,user_id,title,body,material,image_key,created_at,updated_at',[userId,title,text,material,imageKey]);
    await logActivity(userId,'community_post','Shared a community post',{post_id:rows[0].id});
    await publishCommunity('posts',rows[0].id);
    await publishUser(userId,'community',rows[0].id);
    await publishUser(userId,'dashboard');
    rows[0].display_name=(await db.query('SELECT display_name FROM app_profiles WHERE user_id=$1',[userId])).rows[0]?.display_name;
    rows[0].likes=0;rows[0].comments=0;rows[0].liked=false;rows[0].owned=true;rows[0].image_url=imageKey?await storage.url(imageKey).catch(()=>null):null;
    return res.status(201).json({post:rows[0]});
  }catch(error){
    console.error('community route failed',error?.message||error);
    return res.status(500).json({error:'Could not update the community feed.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
