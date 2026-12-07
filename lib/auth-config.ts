export function authConfigError(url?: string, key?: string): string | null {
  if (!url?.trim() || !key?.trim() || /YOUR[-_]EXISTING/i.test(url + key)) return 'Missing or example Supabase credentials. Set the real project URL and publishable key in .env.local.';
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost','127.0.0.1'].includes(parsed.hostname))) return 'Supabase URL must use HTTPS (except local development).';
    if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== '')) return 'Use the Supabase project base URL, not an API endpoint.';
  } catch { return 'Invalid Supabase project URL. Check .env.local.'; }
  if (key.startsWith('sb_secret_')) return 'Use a publishable or legacy anon key, never a secret key.';
  return null;
}
