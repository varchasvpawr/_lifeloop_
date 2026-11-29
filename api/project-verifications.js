import { db, storage, ai } from '../lib/platform.js';
import { logActivity, publishUser } from '../lib/core.js';

export const access='user';
export const methods=['GET','POST'];
const MIME=new Set(['image/jpeg','image/png','image/webp']);
function safeAI(raw){
  const text=String(raw||'').replace(/^\`\`\`(?:json)?/i,'').replace(/\`\`\`$/,'').trim();
  const x=JSON.parse(text),clamp=n=>Math.max(0,Math.min(1,Number(n)||0));
  return {match_score:clamp(x.match_score),assessment:String(x.assessment||'').slice(0,600),evidence:Array.isArray(x.evidence)?x.evidence.slice(0,5).map(v=>String(v).slice(0,160)):[]};
}
async function handler(req,res){
  const userId=String(req.user.id);
  try{
    if(req.method==='GET'){
      const {rows}=await db.query('SELECT v.id,v.project_id,p.title AS project_title,v.storage_key,v.ai_status,v.review_status,v.match_score,v.assessment,v.evidence,v.created_at FROM project_verifications v JOIN projects p ON p.id=v.project_id WHERE v.user_id=$1 ORDER BY v.created_at DESC LIMIT 30',[userId]);
      const verifications=await Promise.all(rows.map(async x=>({...x,image_url:await storage.url(x.storage_key).catch(()=>null)})));
      return res.json({verifications});
    }
    const projectId=Number(req.body?.project_id),file=(req.files||[]).find(f=>f.field==='file');
    if(!Number.isSafeInteger(projectId)||projectId<1)return res.status(400).json({error:'Choose one of your saved projects.'});
    if(!file)return res.status(400).json({error:'Take or select a final project photo first.'});
    if(!MIME.has(file.contentType))return res.status(415).json({error:'Use a JPG, PNG, or WebP photo.'});
    if(file.buffer.length>5*1024*1024)return res.status(413).json({error:'Compressed photo must be under 5 MB.'});
    const project=(await db.query('SELECT id,title,description,material FROM projects WHERE id=$1 AND user_id=$2',[projectId,userId])).rows[0];
    if(!project)return res.status(404).json({error:'Project not found on your account.'});
    const ext=file.contentType==='image/png'?'png':file.contentType==='image/webp'?'webp':'jpg';
    const key='lifeloop/verifications/'+encodeURIComponent(userId)+'/'+crypto.randomUUID()+'.'+ext;
    await storage.put(key,file.buffer,file.contentType);
    const {rows}=await db.query("INSERT INTO project_verifications (user_id,project_id,storage_key,mime_type) VALUES ($1,$2,$3,$4) RETURNING id,project_id,ai_status,review_status,created_at",[userId,projectId,key,file.contentType]);
    const record=rows[0];
    try{
      const image=Buffer.from(file.buffer).toString('base64');
      const response=await ai.fetch({provider:'openai',path:'/v1/chat/completions',timeoutMs:45000,purpose:'lifeloop-project-photo-assessment',body:{
        model:'gpt-4o-mini',temperature:0.1,max_tokens:400,
        messages:[
          {role:'system',content:'Review a teen DIY project photo against its saved project description. The photo is evidence for a human review, never proof of safety or completion. Do not award points or claim verification. Be cautious and mention uncertainty. Return only JSON with match_score 0..1, assessment, evidence (array of visible observations). Never infer hidden steps, material safety, or ownership.'},
          {role:'user',content:[{type:'text',text:'Project title: '+project.title+'\nDescription: '+project.description+'\nMaterial: '+project.material+'\nCompare only what is visibly supported by the photo.'},{type:'image_url',image_url:{url:'data:'+file.contentType+';base64,'+image}}]}
        ]
      }});
      if(response.ok){
        const data=await response.json(),assessment=safeAI(data.choices?.[0]?.message?.content);
        await db.query("UPDATE project_verifications SET ai_status='assessed',match_score=$1,assessment=$2,evidence=$3::jsonb WHERE user_id=$4 AND id=$5",[assessment.match_score,assessment.assessment,JSON.stringify(assessment.evidence),userId,record.id]);
        Object.assign(record,{ai_status:'assessed',...assessment});
      }else{
        const unavailable=response.status===412;
        const assessment=unavailable?'AI photo review is not connected. The photo is saved for a human review.':'AI could not assess this photo. It is saved for a human review.';
        await db.query('UPDATE project_verifications SET ai_status=$1,assessment=$2 WHERE user_id=$3 AND id=$4',[unavailable?'unavailable':'failed',assessment,userId,record.id]);
        Object.assign(record,{ai_status:unavailable?'unavailable':'failed',assessment});
      }
    }catch(error){
      console.warn('project photo AI assessment unavailable',error?.message||error);
      const assessment='No AI result was returned. The photo is saved for a human review; it is not verified.';
      await db.query("UPDATE project_verifications SET ai_status='unavailable',assessment=$1 WHERE user_id=$2 AND id=$3",[assessment,userId,record.id]);
      Object.assign(record,{ai_status:'unavailable',assessment});
    }
    await logActivity(userId,'project_photo_submitted','Submitted a final project photo',{project_id:projectId,verification_id:record.id});
    await publishUser(userId,'project-verifications',record.id);
    const image_url=await storage.url(key).catch(()=>null);
    res.status(201).json({verification:{...record,project_title:project.title,image_url}});
  }catch(error){
    console.error('project verification route failed',error?.message||error);
    res.status(500).json({error:'Could not save the final project photo.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
