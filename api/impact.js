import { db } from '../lib/platform.js';

export const access='user';
export const methods=['GET'];

async function handler(req,res){
  const userId=String(req.user.id),period=['week','month','all'].includes(req.query?.period)?req.query.period:'week';
  const days=period==='all'?'100 years':period==='month'?'30 days':'6 days';
  const bucket=period==='all'?'month':period==='month'?'week':'day';
  try{
    const [totals,series,records]=await Promise.all([
      db.query(`SELECT COUNT(*)::int AS projects,COALESCE(SUM(reused_grams),0)::int AS reused_grams,SUM(co2e_grams)::numeric AS co2e_grams FROM impact_records WHERE user_id=$1 AND period_key >= CURRENT_DATE - INTERVAL '${days}'`,[userId]),
      db.query(`SELECT date_trunc('${bucket}',period_key::timestamp) AS bucket,COUNT(*)::int AS projects,SUM(reused_grams)::int AS reused_grams FROM impact_records WHERE user_id=$1 AND period_key >= CURRENT_DATE - INTERVAL '${days}' GROUP BY bucket ORDER BY bucket`,[userId]),
      db.query('SELECT i.reused_grams,i.co2e_grams,i.assumption,i.period_key,p.title,p.material FROM impact_records i JOIN projects p ON p.id=i.project_id WHERE i.user_id=$1 ORDER BY i.created_at DESC LIMIT 50',[userId])
    ]);
    res.json({period,totals:totals.rows[0],series:series.rows,records:records.rows,methodology:{mass:'Approximate one-object mass: plastic bottle 30 g, cardboard or paper 150 g, fabric 100 g, aluminium can 15 g, glass jar 350 g, other materials 175 g.',emissions:'Avoided CO2e is not calculated. Production, transport, local recycling, and what each project replaces are unknown; no unsupported emissions savings are claimed.'}});
  }catch(error){
    console.error('impact route failed',error?.message||error);
    res.status(500).json({error:'Could not calculate your impact report.'});
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
