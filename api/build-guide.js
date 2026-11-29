import { ai, db } from '../lib/platform.js';

export const access='user';
export const methods=['POST'];
async function handler(req,res){
  const id=Number(req.body?.idea_id);
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a saved project idea.'});
  try{
    const {rows}=await db.query('SELECT id,title,category,materials,description,instructions,safety_note FROM ideas_catalog WHERE id=$1',[id]);
    const idea=rows[0];
    if(!idea)return res.status(404).json({error:'Idea not found.'});
    try{
      const result=await ai.generateText({
        purpose:'lifeloop-build-walkthrough',
        model:'gpt-mini',
        userId:String(req.user.id),
        messages:[
          {role:'system',content:'Create a concise voiceover introduction for a safe reuse DIY walkthrough for a teenager. Use only the supplied idea, materials, steps and safety note. Do not add tools, materials, cuts, heat or electrical steps. In 2 to 4 short sentences, explain what they will make and the most important safety reminder.'},
          {role:'user',content:JSON.stringify({title:idea.title,materials:idea.materials,steps:idea.instructions,safety:idea.safety_note})}
        ]
      });
      return res.json({idea,narration:String(result.text||'').slice(0,1200),ai_generated:true,format:'guided-storyboard'});
    }catch(error){
      console.error('AI guide unavailable',error?.message||error);
      return res.json({idea,narration:'Follow the saved steps one at a time. '+idea.safety_note,ai_generated:false,format:'guided-storyboard',note:'AI narration is unavailable. The saved project instructions are shown instead.'});
    }
  }catch(error){
    console.error('build guide failed',error?.message||error);
    res.status(500).json({error:'Could not load this build guide.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
