import { db, auth } from '../lib/platform.js';

export const access = 'public';
export const methods = ['GET'];

export default async function (req, res) {
  const q = String(req.query?.q || '').trim().slice(0, 100);
  const category = String(req.query?.category || '').trim().slice(0, 40);
  const sort = String(req.query?.sort || 'recent');
  const user=await auth.getUser(req).catch(()=>null);
  const userId=user?String(user.id):null;
  const order = sort === 'budget' ? 'i.budget_inr ASC, i.id DESC'
    : sort === 'difficulty' ? "CASE i.difficulty WHEN 'Beginner' THEN 1 WHEN 'Intermediate' THEN 2 ELSE 3 END, i.id DESC"
    : sort === 'random' ? 'random()' : 'i.id DESC';
  try {
    const { rows } = await db.query(`SELECT i.id, i.title, i.category, i.materials, i.budget_inr, i.difficulty, i.duration_minutes, i.description, i.instructions, i.safety_note, (s.idea_id IS NOT NULL) AS saved
      FROM ideas_catalog i LEFT JOIN saved_ideas s ON s.idea_id=i.id AND s.user_id=$1
      WHERE ($2='' OR i.title ILIKE '%'||$2||'%' OR i.description ILIKE '%'||$2||'%' OR i.materials::text ILIKE '%'||$2||'%')
      AND ($3='' OR i.category=$3) ORDER BY ${order} LIMIT 100`, [userId, q, category]);
    res.json({ ideas: rows, personalized: !!user });
  } catch (error) {
    console.error('ideas route failed', error?.message || error);
    res.status(500).json({ error: 'Could not load ideas.' });
  }
}