// Environment variable validation
function getEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const env = {
  get RECALL_API_KEY() { return getEnvVar('RECALL_API_KEY'); },
  get RECALL_WEBHOOK_SECRET() { return process.env.RECALL_WEBHOOK_SECRET || ''; },
  get DEEPGRAM_API_KEY() { return getEnvVar('DEEPGRAM_API_KEY'); },
  get ANTHROPIC_API_KEY() { return getEnvVar('ANTHROPIC_API_KEY'); },
  get SUPABASE_URL() { return getEnvVar('NEXT_PUBLIC_SUPABASE_URL'); },
  get SUPABASE_ANON_KEY() { return getEnvVar('NEXT_PUBLIC_SUPABASE_ANON_KEY'); },
  get SUPABASE_SERVICE_ROLE_KEY() { return getEnvVar('SUPABASE_SERVICE_ROLE_KEY'); },
};
