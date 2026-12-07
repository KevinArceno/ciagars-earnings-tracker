import { createClient } from '@supabase/supabase-js';
import { authConfigError } from './auth-config';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const configError = authConfigError(url, key);
function initialize() {
  if (configError || !url || !key) return null;
  try { return createClient(url, key); } catch { return null; }
}
export const supabase = initialize();
export const supabaseConfigError = configError || (!supabase ? 'Supabase client initialization failed. Check the project URL and public key.' : null);
