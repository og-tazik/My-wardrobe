import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const googleIntentKey = 'wardrobe-google-login';

export const supabase = url && key?.startsWith('sb_publishable_')
  ? createClient(url, key, {
      auth: {storage: sessionStorage, persistSession: true, flowType: 'pkce', detectSessionInUrl: false},
    })
  : null;

export async function startGoogleLogin(intent) {
  const {data, error} = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
      queryParams: {prompt: 'select_account'},
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) throw error || new Error('Missing Google sign-in URL');

  sessionStorage.setItem(googleIntentKey, JSON.stringify(intent));
  window.location.assign(data.url);
}

export function takeGoogleCallback() {
  const callback = new URL(window.location.href);
  const fragment = new URLSearchParams(callback.hash.slice(1));
  const errorParams = ['error', 'error_code', 'error_description'];
  const queryError = errorParams.some(name => callback.searchParams.has(name));
  const fragmentError = errorParams.some(name => fragment.has(name));
  const code = callback.searchParams.get('code');
  if (!callback.searchParams.has('code') && !queryError && !fragmentError) return null;

  const pendingIntent = sessionStorage.getItem(googleIntentKey);
  sessionStorage.removeItem(googleIntentKey);
  callback.searchParams.delete('code');
  for (const name of errorParams) callback.searchParams.delete(name);
  if (fragmentError) callback.hash = '';
  window.history.replaceState(window.history.state, '', callback);

  return {code: queryError || fragmentError ? null : code, intent: JSON.parse(pendingIntent)};
}
