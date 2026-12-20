import { ENV } from './env';
import { supabase } from './supabase';
import { mem } from './mem';
import { clearStaffData, stopLive } from './data';
import { draftStore, emptyDraft } from './store';

export const authStore = mem<{ status: 'loading' | 'out' | 'in' }>({ status: 'loading' });

let started = false;
export function initAuth() {
  if (started) return;
  started = true;
  if (!supabase) {
    authStore.set({ status: 'out' });
    return;
  }
  const sb = supabase;
  const apply = (session: { user?: { app_metadata?: Record<string, unknown> } } | null) => {
    const ok = !!session && session.user?.app_metadata?.role === 'staff';
    authStore.set({ status: ok ? 'in' : 'out' });
    // a signed-in account that is not staff gets no access at all
    if (session && !ok) setTimeout(() => void sb.auth.signOut(), 0);
    if (!session) {
      stopLive();
      clearStaffData();
    }
  };
  void sb.auth.getSession().then(({ data }) => apply(data.session));
  sb.auth.onAuthStateChange((_event, session) => apply(session));
}

let fails = 0;
let lockUntil = 0;

/** Returns an error message, or '' on success. */
export async function signIn(password: string): Promise<string> {
  const wait = Math.ceil((lockUntil - Date.now()) / 1000);
  if (wait > 0) return `Too many attempts. Wait ${wait}s.`;
  if (!supabase || !ENV.staffEmail) return 'Sign-in is not set up yet. Check the Cloudflare variables.';
  const { error } = await supabase.auth.signInWithPassword({ email: ENV.staffEmail, password });
  if (error) {
    if (error.status === 429 || /rate|too many/i.test(error.message)) return 'Too many attempts. Wait a minute and try again.';
    if (error.status === 400 || /invalid/i.test(error.message)) {
      fails += 1;
      if (fails >= 5) {
        fails = 0;
        lockUntil = Date.now() + 30000;
      }
      return 'Wrong password.';
    }
    return 'Could not sign in. Check your connection.';
  }
  fails = 0;
  return '';
}

export async function signOut() {
  stopLive();
  if (supabase) await supabase.auth.signOut();
  clearStaffData();
  draftStore.set(emptyDraft()); // the draft can hold customer phone numbers
  authStore.set({ status: 'out' });
}
