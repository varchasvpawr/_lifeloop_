import { db, storage } from '../lib/platform.js';
import { jsonBody, boundedText, logActivity, publishUser } from '../lib/core.js';

export const access = 'user';
export const methods = ['GET','POST','PATCH','DELETE'];

const gramsByMaterial = [
  { test: /glass/i, grams: 350 },
  { test: /cardboard|paper/i, grams: 150 },
  { test: /fabric|textile|cotton/i, grams: 100 },
  { test: /alumin|can/i, grams: 15 },
  { test: /plastic|pet bottle/i, grams: 30 }
];

async function handler(req, res) {
  const userId = String(req.user.id);
  try {
    if (req.method === 'GET') {
      const { rows } = await db.query('SELECT id,title,description,material,status,progress,image_key,created_at,updated_at,completed_at FROM projects WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 100', [userId]);
      const projects = await Promise.all(rows.map(async x => ({ ...x, image_url: x.image_key ? await storage.url(x.image_key).catch(() => null) : null })));
      return res.json({ projects });
    }
    const body = jsonBody(req);
    if (req.method === 'POST') {
      const title = boundedText(body.title, 100);
      const description = boundedText(body.description, 2000);
      const material = boundedText(body.material, 120);
      if (title.length < 3) return res.status(400).json({ error: 'Project title must be at least 3 characters.' });
      if (!material) return res.status(400).json({ error: 'Choose a material.' });
      const status = ['idea','in_progress','completed'].includes(body.status) ? body.status : 'idea';
      const progress = status === 'completed' ? 100 : Math.min(99,Math.max(0,Number(body.progress)||0));
      const completedAt = status === 'completed' ? new Date().toISOString() : null;
      const { rows } = await db.query('INSERT INTO projects (user_id,title,description,material,status,progress,completed_at) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,title,description,material,status,progress,created_at,updated_at,completed_at', [userId,title,description,material,status,progress,completedAt]);
      await logActivity(userId, 'project_created', status === 'completed' ? 'Recorded a completed project: ' + title : 'Started a project: ' + title, { project_id: rows[0].id });
      if (status === 'completed') {
        const grams = (gramsByMaterial.find(x=>x.test.test(material))||{grams:175}).grams;
        const basis = 'One completed project counts as one reused item. Approximate item mass: '+grams+' g for material '+material+'; no avoided-CO2 estimate is claimed because local production and recycling factors are not verified.';
        await db.query('INSERT INTO impact_records (user_id,project_id,reused_grams,co2e_grams,assumption) VALUES ($1,$2,$3,NULL,$4) ON CONFLICT (user_id,project_id) DO NOTHING', [userId,rows[0].id,grams,basis]);
        await db.query('INSERT INTO achievements (user_id,badge_code,title) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [userId,'first_loop','First Loop']);
      }
      await publishUser(userId, 'projects', rows[0].id);
      await publishUser(userId, 'dashboard');
      return res.status(201).json({ project: rows[0] });
    }
    const id = Number(body.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Choose a valid project.' });
    const previous = (await db.query('SELECT id,title,description,material,status,progress FROM projects WHERE user_id=$1 AND id=$2', [userId,id])).rows[0];
    if (!previous) return res.status(404).json({ error: 'Project not found.' });
    if (req.method === 'DELETE') {
      await db.query('DELETE FROM projects WHERE user_id=$1 AND id=$2', [userId,id]);
      await logActivity(userId, 'project_deleted', 'Removed project: ' + previous.title, { project_id: id });
      await publishUser(userId, 'projects', id);
      await publishUser(userId, 'dashboard');
      return res.json({ ok: true });
    }
    const title = body.title === undefined ? previous.title : boundedText(body.title, 100);
    const description = body.description === undefined ? previous.description : boundedText(body.description, 2000);
    const material = body.material === undefined ? previous.material : boundedText(body.material, 120);
    const status = body.status === undefined ? previous.status : String(body.status);
    if (title.length < 3 || !material) return res.status(400).json({ error: 'Add a title and material.' });
    if (!['idea','in_progress','completed'].includes(status)) return res.status(400).json({ error: 'Choose a valid project status.' });
    const progress = status === 'completed' ? 100 : Math.min(99,Math.max(0,Number(body.progress ?? previous.progress)||0));
    const { rows } = await db.query('UPDATE projects SET title=$1,description=$2,material=$3,status=$4,progress=$5,updated_at=now(),completed_at=CASE WHEN $4=\'completed\' THEN COALESCE(completed_at,now()) ELSE NULL END WHERE user_id=$6 AND id=$7 RETURNING id,title,description,material,status,progress,created_at,updated_at,completed_at', [title,description,material,status,progress,userId,id]);
    if (status === 'completed' && previous.status !== 'completed') {
      const grams = (gramsByMaterial.find(x=>x.test.test(material))||{grams:175}).grams;
      const basis = 'One completed project counts as one reused item. Approximate item mass: '+grams+' g for material "'+material+'"; no avoided-CO2 estimate is claimed because local production and recycling factors are not verified.';
      await db.query('INSERT INTO impact_records (user_id,project_id,reused_grams,co2e_grams,assumption) VALUES ($1,$2,$3,NULL,$4) ON CONFLICT (user_id,project_id) DO NOTHING', [userId,id,grams,basis]);
      await logActivity(userId, 'project_completed', 'Completed project: ' + title, { project_id:id, reused_grams:grams });
      await db.query('INSERT INTO achievements (user_id,badge_code,title) VALUES ($1,\'first_loop\',\'First Loop\') ON CONFLICT DO NOTHING', [userId]);
    } else if (status !== 'completed' && previous.status === 'completed') {
      await db.query('DELETE FROM impact_records WHERE user_id=$1 AND project_id=$2', [userId,id]);
      await logActivity(userId, 'project_reopened', 'Reopened project: ' + title, { project_id:id });
    } else {
      await logActivity(userId, 'project_updated', 'Updated project: ' + title, { project_id:id, status });
    }
    await publishUser(userId,'projects',id);
    await publishUser(userId,'dashboard');
    res.json({ project: rows[0] });
  } catch (error) {
    console.error('projects route failed', error?.message || error);
    res.status(500).json({ error: 'Could not save this project.' });
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
