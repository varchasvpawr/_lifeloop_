import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
const { Pool } = pg;
let pool;
function getPool(){ if(!pool){ if(!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in Vercel Environment Variables.'); pool=new Pool({connectionString:process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL==='false'?false:{rejectUnauthorized:false}, max:5, idleTimeoutMillis:10000}); } return pool; }
export const db={query:(sql,params=[])=>getPool().query(sql,params)};
function supa(){ if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'); return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}}); }
const bucket=()=>process.env.SUPABASE_STORAGE_BUCKET||'lifeloop';
export const storage={
 async put(key,buffer,contentType){const {error}=await supa().storage.from(bucket()).upload(key,buffer,{contentType,upsert:true});if(error)throw error;},
 async url(key){if(!key)return null;const {data,error}=await supa().storage.from(bucket()).createSignedUrl(key,3600);if(error)throw error;return data.signedUrl;}
};
export const auth={async getUser(req){const h=req.headers?.authorization||'';const token=h.startsWith('Bearer ')?h.slice(7):'';if(!token)return null;const {data,error}=await supa().auth.getUser(token);if(error||!data.user)return null;return data.user;}};
export const events={async publish(){},async grant(){return {token:null,channels:[]};}};
const openai=()=>{if(!process.env.OPENAI_API_KEY)throw new Error('OPENAI_API_KEY is not configured');return new OpenAI({apiKey:process.env.OPENAI_API_KEY});};
export const ai={
 async fetch({path,body,timeoutMs=45000}){try{const c=openai();const r=await c.chat.completions.create(body,{timeout:timeoutMs});return {ok:true,status:200,json:async()=>({choices:[{message:{content:r.choices?.[0]?.message?.content||''}}]})};}catch(e){return {ok:false,status:e.status||503,json:async()=>({error:e.message})};}},
 async generateText({messages}){const r=await openai().chat.completions.create({model:process.env.OPENAI_MODEL||'gpt-4o-mini',messages});return {text:r.choices?.[0]?.message?.content||''};}
};
