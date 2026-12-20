// These come from Cloudflare Pages → Settings → Variables (build time).
// The anon key is meant to be public. NEVER put the service_role key here.
export const ENV = {
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  anonKey: process.env.SUPABASE_ANON_KEY ?? '',
  staffEmail: process.env.STAFF_EMAIL ?? '',
};
