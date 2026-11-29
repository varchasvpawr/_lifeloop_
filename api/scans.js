import { db, storage, ai } from '../lib/platform.js';
import { logActivity, publishUser } from '../lib/core.js';

export const access = 'user';
export const methods = ['GET','POST'];
const MAX_BYTES = 5 * 1024 * 1024;
const MIME = new Set(['image/jpeg','image/png','image/webp']);

function parseClassification(raw) {
  const text = String(raw || '').replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
  const value = JSON.parse(text);
  const safeText = (x,n) => typeof x==='string' ? x.trim().slice(0,n) : '';
  const suggestions = Array.isArray(value.suggestions) ? value.suggestions.slice(0,4).map(x=>({
    title:safeText(x.title,100),description:safeText(x.description,400),difficulty:safeText(x.difficulty,20),
    estimated_cost_inr:Math.max(0,Math.min(5000,Number(x.estimated_cost_inr)||0))
  })).filter(x=>x.title&&x.description) : [];
  const component_parts = Array.isArray(value.component_parts) ? value.component_parts.slice(0,6).map(x=>({
    component:safeText(x.component,80),material:safeText(x.material,80),action:['reuse','recycle','special_dropoff','municipal_guidance','uncertain'].includes(x.action)?x.action:'uncertain',
    note:safeText(x.note,260),confidence:Math.max(0,Math.min(1,Number(x.confidence)||0))
  })).filter(x=>x.component&&x.material) : [];
  return {category:safeText(value.category,80)||'Unclassified',material:safeText(value.material,120)||'Unclassified',confidence:Math.min(1,Math.max(0,Number(value.confidence)||0)),explanation:safeText(value.explanation,500),suggestions,component_parts};
}

async function handler(req, res) {
  const userId=String(req.user.id);
  try {
    if (req.method === 'GET') {
      const { rows }=await db.query('SELECT id,storage_key,mime_type,category,material,confidence,ai_status,explanation,suggestions,component_parts,created_at FROM waste_scans WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[userId]);
      const scans=await Promise.all(rows.map(async x=>({...x,image_url:await storage.url(x.storage_key).catch(()=>null)})));
      return res.json({scans});
    }
    const file=(req.files||[]).find(f=>f.field==='file');
    if(!file)return res.status(400).json({error:'Choose an image first.'});
    if(!MIME.has(file.contentType))return res.status(415).json({error:'Use a JPG, PNG, or WebP image.'});
    if(file.buffer.length>MAX_BYTES)return res.status(413).json({error:'Image is too large. Resize it to under 5 MB and try again.'});
    const ext=file.contentType==='image/png'?'png':file.contentType==='image/webp'?'webp':'jpg';
    const key='lifeloop/scans/'+encodeURIComponent(userId)+'/'+crypto.randomUUID()+'.'+ext;
    await storage.put(key,file.buffer,file.contentType);
    const inserted=await db.query('INSERT INTO waste_scans (user_id,storage_key,mime_type) VALUES ($1,$2,$3) RETURNING id,storage_key,mime_type,category,material,confidence,ai_status,explanation,suggestions,component_parts,created_at',[userId,key,file.contentType]);
    const scan=inserted.rows[0];
    try {
      const encoded=Buffer.from(file.buffer).toString('base64');
      const response=await ai.fetch({provider:'openai',path:'/v1/chat/completions',timeoutMs:45000,purpose:'lifeloop-waste-classification',body:{
        model:'gpt-4o-mini',temperature:0.1,max_tokens:1000,
        messages:[
          {role:'system',content:'You classify visible discarded items for a reuse education app for teenagers. Return only JSON with category, material, confidence (0..1), explanation, suggestions (up to 3 objects with title, description, difficulty, estimated_cost_inr), and component_parts (up to 6 objects with component, material, action, note, confidence). action must be reuse, recycle, special_dropoff, municipal_guidance, or uncertain. Break a multi-material item into visible parts when possible. Be cautious: do not claim a local shop accepts something, since local rules vary. For batteries, e-waste, medical waste, aerosols, chemicals, and unknown contents, recommend a trusted adult and authorized local collection. Never recommend opening electronics, handling or reusing batteries, burning, heating plastics, mixing cleaners, food storage in unknown containers, or cutting glass/metal. If the photo is unclear or no waste item is visible, return Unclassified and explain why.'},
          {role:'user',content:[{type:'text',text:'Classify the visible waste and suggest safe next steps for each identifiable component. Keep local disposal claims uncertain unless supported by verified local listing data.'},{type:'image_url',image_url:{url:'data:'+file.contentType+';base64,'+encoded}}]}
        ]
      }});
      if(!response.ok){
        const unavailable=response.status===412;
        const explanation=unavailable?'AI provider is not configured. The photo is saved; add an OpenAI provider key in project Setup to classify images.':'The AI service did not return a classification. The photo is saved and no result is guessed.';
        await db.query('UPDATE waste_scans SET ai_status=$1,explanation=$2 WHERE user_id=$3 AND id=$4',[unavailable?'unavailable':'failed',explanation,userId,scan.id]);
        Object.assign(scan,{ai_status:unavailable?'unavailable':'failed',explanation});
      }else{
        const data=await response.json(),classified=parseClassification(data.choices?.[0]?.message?.content);
        await db.query("UPDATE waste_scans SET category=$1,material=$2,confidence=$3,ai_status='classified',explanation=$4,suggestions=$5::jsonb,component_parts=$6::jsonb WHERE user_id=$7 AND id=$8",[classified.category,classified.material,classified.confidence,classified.explanation,JSON.stringify(classified.suggestions),JSON.stringify(classified.component_parts),userId,scan.id]);
        Object.assign(scan,classified,{ai_status:'classified'});
      }
    }catch(error){
      console.error('waste classification unavailable',error?.message||error);
      const explanation='No verified AI result was returned. The photo is saved; check AI setup or try again later.';
      await db.query("UPDATE waste_scans SET ai_status='unavailable',explanation=$1 WHERE user_id=$2 AND id=$3",[explanation,userId,scan.id]);
      Object.assign(scan,{ai_status:'unavailable',explanation});
    }
    await logActivity(userId,'waste_scan','Saved waste scan',{scan_id:scan.id,ai_status:scan.ai_status});
    await publishUser(userId,'scans',scan.id);
    await publishUser(userId,'dashboard');
    scan.image_url=await storage.url(key).catch(()=>null);
    res.status(201).json({scan});
  }catch(error){
    console.error('scan route failed',error?.message||error);
    res.status(500).json({error:'Could not save this scan. Please try again.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
