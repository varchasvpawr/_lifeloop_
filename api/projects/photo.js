import { db, storage } from '../../lib/platform.js';
import { jsonBody, publishUser } from '../../lib/core.js';

export const access='user';
export const methods=['POST'];
const MIME=new Set(['image/jpeg','image/png','image/webp']);

async function handler(req,res){
  const userId=String(req.user.id),id=Number(jsonBody(req).project_id),file=(req.files||[]).find(x=>x.field==='image');
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a project.'});
  if(!file)return res.status(400).json({error:'Choose a photo first.'});
  if(!MIME.has(file.contentType))return res.status(415).json({error:'Use a JPG, PNG, or WebP image.'});
  if(file.buffer.length>5*1024*1024)return res.status(413).json({error:'Image is too large. Choose a file under 5 MB.'});
  try{
    const project=(await db.query('SELECT id FROM projects WHERE user_id=$1 AND id=$2',[userId,id])).rows[0];
    if(!project)return res.status(404).json({error:'Project not found.'});
    const ext=file.contentType==='image/png'?'png':file.contentType==='image/webp'?'webp':'jpg';
    const key='lifeloop/projects/'+encodeURIComponent(userId)+'/'+id+'/'+crypto.randomUUID()+'.'+ext;
    await storage.put(key,file.buffer,file.contentType);
    await db.query('UPDATE projects SET image_key=$1,updated_at=now() WHERE user_id=$2 AND id=$3',[key,userId,id]);
    await publishUser(userId,'projects',id);
    res.json({ok:true,image_url:await storage.url(key)});
  }catch(error){
    console.error('project photo route failed',error?.message||error);
    res.status(500).json({error:'Could not save this project photo.'});
  }
}
import { withAuth } from '../../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
