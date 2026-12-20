import { createClient } from '@supabase/supabase-js';
import { ENV } from './env';

const okUrl = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(ENV.supabaseUrl);

/** null when the build has no (valid) Supabase settings: the menu still works, the POS says what is missing. */
export const supabase =
  okUrl && ENV.anonKey
    ? createClient(ENV.supabaseUrl, ENV.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 5 } },
      })
    : null;

export const backendConfigured = !!supabase;
