import { db, storage } from '../lib/platform.js';
import { getProfile } from '../lib/core.js';

export const access = 'user';
export const methods = ['GET'];

async function handler(req, res) {
  try {
    const userId = String(req.user.id);
    const profile = await getProfile(req.user);
    const period = req.query?.period === 'month' ? 'month' : 'week';
    const cutoff = period === 'month' ? "now() - interval '30 days'" : "now() - interval '6 days'";
    const [summary, recent, series, recommendations, badges, scans, projects] = await Promise.all([
      db.query("SELECT (SELECT COUNT(*) FROM waste_scans WHERE user_id=$1 AND ai_status='classified')::int AS scans, (SELECT COUNT(*) FROM projects WHERE user_id=$1 AND status='completed')::int AS completed_projects, (SELECT COUNT(*) FROM projects WHERE user_id=$1)::int AS project_count, (SELECT COALESCE(SUM(reused_grams),0) FROM impact_records WHERE user_id=$1)::int AS reused_grams, (SELECT COALESCE(SUM(co2e_grams),0) FROM impact_records WHERE user_id=$1)::numeric AS co2e_grams", [userId]),
      db.query('SELECT event_type, title, details, created_at FROM activity_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 8', [userId]),
      db.query(`SELECT date_trunc('${period === 'month' ? 'week' : 'day'}', completed_at) AS bucket, COUNT(*)::int AS completed FROM projects WHERE user_id=$1 AND status='completed' AND completed_at >= ${cutoff} GROUP BY bucket ORDER BY bucket`, [userId]),
      db.query("SELECT i.id, i.title, i.category, i.materials, i.budget_inr, i.difficulty, i.duration_minutes, i.description, (s.idea_id IS NOT NULL) AS saved FROM ideas_catalog i LEFT JOIN saved_ideas s ON s.idea_id=i.id AND s.user_id=$1 WHERE i.materials::text ILIKE (SELECT '%'||material||'%' FROM waste_scans WHERE user_id=$1 AND ai_status='classified' ORDER BY created_at DESC LIMIT 1) OR i.id IN (SELECT id FROM ideas_catalog ORDER BY created_at DESC LIMIT 3) ORDER BY saved DESC, i.created_at DESC LIMIT 4", [userId]),
      db.query('SELECT badge_code, title, earned_at FROM achievements WHERE user_id=$1 ORDER BY earned_at DESC LIMIT 8', [userId]),
      db.query('SELECT id, category, material, ai_status, confidence, created_at FROM waste_scans WHERE user_id=$1 ORDER BY created_at DESC LIMIT 4', [userId]),
      db.query('SELECT id, title, material, status, progress, image_key, updated_at FROM projects WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 5', [userId])
    ]);
    const withImages = await Promise.all(projects.rows.map(async p => ({ ...p, image_url: p.image_key ? await storage.url(p.image_key).catch(() => null) : null })));
    return res.json({ period, user: { id: profile.user_id, name: profile.display_name, role: profile.role, roles: profile.roles, points: profile.life_points, streak: profile.streak }, stats: { scans: Number(summary.rows[0].scans), completed_projects: Number(summary.rows[0].completed_projects), project_count: Number(summary.rows[0].project_count), reused_grams: Number(summary.rows[0].reused_grams), co2e_grams: Number(summary.rows[0].co2e_grams), points: profile.life_points, streak: profile.streak }, recent: recent.rows, chart: series.rows, recommendations: recommendations.rows, badges: badges.rows, scans: scans.rows, projects: withImages });
  } catch (error) {
    console.error('dashboard route failed', error?.message || error);
    return res.status(500).json({ error: 'Could not load your dashboard.' });
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
