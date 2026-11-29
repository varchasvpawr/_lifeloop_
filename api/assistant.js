import { ai } from '../lib/platform.js';
import { boundedText } from '../lib/core.js';

export const access='user';
export const methods=['POST'];
async function handler(req,res){
  const question=boundedText(req.body?.question,500);
  if(question.length<3)return res.status(400).json({error:'Ask a short question about sorting, reusing, or one of your project ideas.'});
  try{
    const result=await ai.generateText({
      purpose:'lifeloop-voice-assistant',
      model:'gpt-mini',
      userId:String(req.user.id),
      messages:[
        {role:'system',content:'You are LifeLoop, a friendly recycling and DIY helper for teenagers. Answer in 2 to 5 short sentences. Be careful and practical. Never advise opening electronics, handling or reusing batteries, heating plastics, burning waste, mixing cleaners, using flames, or cutting glass/metal. For hazardous, medical, chemical, or unclear waste, tell the user to ask a trusted adult and check local authority guidance. Recycling rules differ by place: do not claim a material is accepted locally unless the user has provided a verified shop listing. Do not request a home address, school, phone number, or precise personal details.'},
        {role:'user',content:question}
      ]
    });
    res.json({answer:String(result.text||'').slice(0,1800),model:'AI assistant'});
  }catch(error){
    console.error('assistant unavailable',error?.message||error);
    res.status(503).json({error:'The AI assistant is not connected right now. Add an AI provider key in project Setup, then try again.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
