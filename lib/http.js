import { auth } from './platform.js';
import formidable from 'formidable';
import fs from 'node:fs/promises';
export function withAuth(handler){return async function(req,res){
 try{
  const ct=req.headers['content-type']||'';
  if(ct.includes('multipart/form-data')){
   const form=formidable({maxFileSize:6*1024*1024, multiples:true, keepExtensions:true});
   const [fields,files]=await form.parse(req);
   req.body=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,Array.isArray(v)?v[0]:v]));
   req.files=[];
   for(const [field,items] of Object.entries(files)) for(const f of (Array.isArray(items)?items:[items])) req.files.push({field,buffer:await fs.readFile(f.filepath),contentType:f.mimetype||'application/octet-stream',name:f.originalFilename});
  } else if(!req.body || typeof req.body!=='object'){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);const raw=Buffer.concat(chunks).toString('utf8');req.body=raw?JSON.parse(raw):{};
  }
  const user=await auth.getUser(req); if(!user)return res.status(401).json({error:'Please sign in to continue.'}); req.user={id:user.id,email:user.email,name:user.user_metadata?.name||user.user_metadata?.full_name||user.email?.split('@')[0]};
  return await handler(req,res);
 }catch(e){console.error('API adapter error',e);return res.status(500).json({error:'Server configuration or request error.'});}
};}
