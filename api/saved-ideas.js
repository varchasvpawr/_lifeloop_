import { db } from '../lib/platform.js';
import { jsonBody, publishUser } from '../lib/core.js';

export const access = 'user';
export const methods = ['GET', 'POST', 'DELETE'];

async function handler(req, res) {
  const userId = String(req.user.id);
  try {
    if (req.method === 'GET') {
      const { rows } = await db.query('SELECT i.id, i.title, i.category, i.materials, i.budget_inr, i.difficulty, i.duration_minutes, i.description, i.instructions, i.safety_note FROM saved_ideas s JOIN ideas_catalog i ON i.id=s.idea_id WHERE s.user_id=$1 ORDER BY s.created_at DESC', [userId]);
      return res.json({ ideas: rows });
    }
    const id = Number(jsonBody(req).idea_id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Choose a valid idea.' });
    if (req.method === 'POST') {
      const exists = await db.query('SELECT id FROM ideas_catalog WHERE id=$1', [id]);
      if (!exists.rows.length) return res.status(404).json({ error: 'Idea not found.' });
      await db.query('INSERT INTO saved_ideas (user_id, idea_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, id]);
    } else {
      await db.query('DELETE FROM saved_ideas WHERE user_id=$1 AND idea_id=$2', [userId, id]);
    }
    await publishUser(userId, 'saved-ideas', id);
    res.json({ ok: true, saved: req.method === 'POST' });
  } catch (error) {
    console.error('saved ideas route failed', error?.message || error);
    res.status(500).json({ error: 'Could not update saved ideas.' });
  }
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
