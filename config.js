/* --------------------------------------------------------------------------
   Supabase connection settings.

   1. Create a free project at https://supabase.com
   2. Project Settings → Data API  →  copy your Project URL.
      Project Settings → API Keys   →  copy a "publishable" key.
   3. Paste them below, save, and commit/deploy.

   NOTE: The "publishable" (anon) key is SAFE to commit and expose publicly.
   It is a public client key, and your data is protected by the Row Level
   Security rules in schema.sql. Do NOT ever put a "secret" / service_role
   key in this file.

   The URL must be the BASE project URL (https://<ref>.supabase.co) — do NOT
   include a /rest/v1/ path; the client adds that itself.
   -------------------------------------------------------------------------- */
window.APP_CONFIG = {
  SUPABASE_URL: "https://iatvohrfkhvtmdtyvfof.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_S0UmSmNvKmjLSNiERqwUHQ_4SvYPoqv",
};
