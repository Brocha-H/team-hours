/* --------------------------------------------------------------------------
   Supabase connection settings.

   1. Create a free project at https://supabase.com
   2. Project Settings → Data API (or API) → copy the two values below.
   3. Paste them in, save, and commit/deploy.

   NOTE: The "anon" (publishable) key is SAFE to commit and expose publicly.
   It is a public client key, and your data is protected by the Row Level
   Security rules in schema.sql. Do NOT ever put the "service_role" / secret
   key in this file.
   -------------------------------------------------------------------------- */
window.APP_CONFIG = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",        // e.g. https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
};
