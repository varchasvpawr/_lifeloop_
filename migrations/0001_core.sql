CREATE TABLE app_profiles (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'LifeLoop Maker',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','mentor','organizer')),
  roles JSONB NOT NULL DEFAULT '["student"]'::jsonb,
  life_points INTEGER NOT NULL DEFAULT 0 CHECK (life_points >= 0),
  streak INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
  last_active_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE role_requests (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  requested_role TEXT NOT NULL CHECK (requested_role IN ('mentor','organizer')),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (user_id, requested_role, status)
);
CREATE TABLE ideas_catalog (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  materials JSONB NOT NULL DEFAULT '[]'::jsonb,
  budget_inr INTEGER NOT NULL DEFAULT 0 CHECK (budget_inr >= 0),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Beginner','Intermediate','Advanced')),
  duration_minutes INTEGER NOT NULL DEFAULT 20 CHECK (duration_minutes > 0),
  description TEXT NOT NULL,
  instructions JSONB NOT NULL DEFAULT '[]'::jsonb,
  safety_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE saved_ideas (
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  idea_id BIGINT NOT NULL REFERENCES ideas_catalog(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idea_id)
);
CREATE TABLE waste_scans (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'unclassified',
  material TEXT NOT NULL DEFAULT 'Unclassified',
  confidence NUMERIC(5,4),
  ai_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending','classified','unavailable','failed')),
  explanation TEXT NOT NULL DEFAULT '',
  suggestions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE projects (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  material TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea','in_progress','completed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  image_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE TABLE challenges (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Reuse',
  points INTEGER NOT NULL DEFAULT 50 CHECK (points BETWEEN 1 AND 1000),
  starts_at DATE NOT NULL DEFAULT CURRENT_DATE,
  ends_at DATE NOT NULL DEFAULT (CURRENT_DATE + 7),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE challenge_entries (
  id BIGSERIAL PRIMARY KEY,
  challenge_id BIGINT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('joined','submitted','verified','rejected')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  project_id BIGINT REFERENCES projects(id) ON DELETE SET NULL,
  submission_note TEXT NOT NULL DEFAULT '',
  mentor_feedback TEXT NOT NULL DEFAULT '',
  mentor_feedback_by TEXT,
  submitted_at TIMESTAMPTZ,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, user_id)
);
CREATE TABLE point_events (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type, source_id)
);
CREATE FUNCTION lifeloop_apply_points() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE app_profiles SET life_points = life_points + NEW.points, updated_at = now() WHERE user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER point_events_apply
AFTER INSERT ON point_events
FOR EACH ROW EXECUTE FUNCTION lifeloop_apply_points();
CREATE TABLE achievements (
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  badge_code TEXT NOT NULL,
  title TEXT NOT NULL,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_code)
);
CREATE TABLE activity_events (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE impact_records (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reused_grams INTEGER NOT NULL CHECK (reused_grams >= 0),
  co2e_grams NUMERIC(10,2),
  assumption TEXT NOT NULL,
  period_key DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, project_id)
);
CREATE TABLE community_posts (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  material TEXT NOT NULL DEFAULT '',
  image_key TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE post_likes (
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  post_id BIGINT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE TABLE post_comments (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_profiles(user_id) ON DELETE CASCADE,
  post_id BIGINT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_scans_owner_created ON waste_scans(user_id, created_at DESC);
CREATE INDEX idx_projects_owner_updated ON projects(user_id, updated_at DESC);
CREATE INDEX idx_challenges_active_end ON challenges(active, ends_at);
CREATE INDEX idx_entries_challenge_status ON challenge_entries(challenge_id, status);
CREATE INDEX idx_entries_owner_created ON challenge_entries(user_id, created_at DESC);
CREATE INDEX idx_activity_owner_created ON activity_events(user_id, created_at DESC);
CREATE INDEX idx_impact_owner_period ON impact_records(user_id, period_key DESC);
CREATE INDEX idx_posts_status_created ON community_posts(status, created_at DESC);
CREATE INDEX idx_comments_post_created ON post_comments(post_id, created_at ASC);