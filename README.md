# LifeLoop AI — Vercel edition

This is a Vercel-port of the supplied Hatchable project. The original project used Hatchable-managed auth, database, storage, AI, and realtime. This port replaces those server integrations with Supabase (Auth, Postgres, Storage) and OpenAI. Realtime notifications are disabled; refresh-based updates remain available.

## Required setup before deployment
1. Create a Supabase project.
2. In Supabase SQL Editor, run `migrations/0001_core.sql`, then `0002_catalog.sql`, then `0003_dynamic_features.sql`, then `seed.sql`.
3. Create a **private** Storage bucket named `lifeloop`.
4. In Vercel → Project → Settings → Environment Variables, set `DATABASE_URL` (Supabase Postgres connection string), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=lifeloop`, and `OPENAI_API_KEY`.
5. Set the Supabase Auth Site URL to your Vercel domain and add that domain to the allowed redirect URLs. Enable Email OTP in Supabase Auth.
6. Upload this folder/ZIP to Vercel with the project root set to this folder. Redeploy after setting variables.

`SUPABASE_SERVICE_ROLE_KEY` is server-only. Never put it in public files or expose it to the browser.

## Notes
- API routes require a valid Supabase bearer token.
- AI features require `OPENAI_API_KEY`; without it, the rest of the app can still run but AI classification/assistant functions will be unavailable.
- Supabase SQL migrations must be applied manually. Vercel does not create a database automatically.
- The original Hatchable realtime service is replaced with a no-op adapter; UI data refreshes when users navigate or refresh.
