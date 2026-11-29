import { db, events } from './platform.js';

export async function getProfile(user) {
  const id = String(user.id);
  const email = String(user.email || '').trim().toLowerCase();
  const fallbackName = String(user.name || (email ? email.split('@')[0] : 'LifeLoop Maker')).slice(0, 80);
  const { rows } = await db.query(
    'INSERT INTO app_profiles (user_id, email, display_name) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, updated_at = now() RETURNING user_id, display_name, role, roles, life_points, streak, last_active_on, created_at',
    [id, email, fallbackName]
  );
  return rows[0];
}

export async function logActivity(userId, type, title, details = {}) {
  await db.query(
    'INSERT INTO activity_events (user_id, event_type, title, details) VALUES ($1, $2, $3, $4::jsonb)',
    [String(userId), type, String(title).slice(0, 180), JSON.stringify(details)]
  );
  await db.query(
    'UPDATE app_profiles SET streak = CASE WHEN last_active_on = CURRENT_DATE THEN streak WHEN last_active_on = CURRENT_DATE - 1 THEN streak + 1 ELSE 1 END, last_active_on = CURRENT_DATE, updated_at = now() WHERE user_id = $1',
    [String(userId)]
  );
}

export async function publishUser(userId, collection, id = null) {
  try { await events.publish('user:' + String(userId), 'changed', { collection, id }); }
  catch (error) { console.warn('user event publish failed', error?.message || error); }
}

export async function publishCommunity(collection, id = null) {
  try { await events.publish('community', 'changed', { collection, id }); }
  catch (error) { console.warn('community event publish failed', error?.message || error); }
}

export function jsonBody(req) {
  return req.body && typeof req.body === 'object' ? req.body : {};
}

export function boundedText(value, max, fallback = '') {
  return (typeof value === 'string' ? value : fallback).trim().slice(0, max);
}

export async function requireRole(user, allowed) {
  const profile = await getProfile(user);
  return allowed.includes(profile.role) ? profile : null;
}