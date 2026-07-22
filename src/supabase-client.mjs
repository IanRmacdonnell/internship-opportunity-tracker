import { createClient } from "@supabase/supabase-js";

export function readSupabaseConfig(environment = {}) {
  const url = environment.VITE_SUPABASE_URL?.trim();
  const publishableKey = environment.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  return { url, publishableKey, configured: Boolean(url && publishableKey) };
}

export function createOpportunityClient(config) {
  if (!config?.configured) throw new Error("Supabase URL and publishable key are required.");
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
}
