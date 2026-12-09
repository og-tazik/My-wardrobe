import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const supabase = url && key?.startsWith('sb_publishable_')
  ? createClient(url, key, {
      auth: {storage: sessionStorage, persistSession: true, detectSessionInUrl: false},
    })
  : null;
