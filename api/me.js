import { db } from '../lib/platform.js';
import { getProfile, jsonBody, boundedText, logActivity, publishUser } from '../lib/core.js';

export const access = 'user';
export const methods = ['GET', 'PATCH', 'POST'];

async function handler(req, res) {
  try {
    const profile = await getProfile(req.user);
    if (req.method === 'GET') {
      return res.json({ user: { id: profile.user_id, name: profile.display_name, role: profile.role, roles: profile.roles, points: profile.life_points, streak: profile.streak } });
    }
    const body = jsonBody(req);
    if (req.method === 'PATCH') {
      const name = boundedText(body.name, 80);
      if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
      const { rows } = await db.query('UPDATE app_profiles SET display_name=$1, updated_at=now() WHERE user_id=$2 RETURNING user_id, display_name, role, roles, life_points, streak', [name, String(req.user.id)]);
      await logActivity(req.user.id, 'profile_updated', 'Updated profile details');
      await publishUser(req.user.id, 'profile');
      return res.json({ user: { id: rows[0].user_id, name: rows[0].display_name, role: rows[0].role, roles: rows[0].roles, points: rows[0].life_points, streak: rows[0].streak } });
    }
    const role = boundedText(body.role, 20);
    if (!['student','mentor','organizer'].includes(role)) return res.status(400).json({ error: 'Choose a valid LifeLoop role.' });
    const roles = Array.isArray(profile.roles) ? profile.roles : ['student'];
    if (!roles.includes(role)) return res.status(403).json({ error: 'That role has not been approved for this account yet.' });
    const { rows } = await db.query('UPDATE app_profiles SET role=$1, updated_at=now() WHERE user_id=$2 RETURNING user_id, display_name, role, roles, life_points, streak', [role, String(req.user.id)]);
    await publishUser(req.user.id, 'profile');
    return res.json({ user: { id: rows[0].user_id, name: rows[0].display_name, role: rows[0].role, roles: rows[0].roles, points: rows[0].life_points, streak: rows[0].streak } });
  } catch (error) {
    console.error('me route failed', error?.message || error);
    return res.status(500).json({ error: 'Could not load your account right now.' });
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
