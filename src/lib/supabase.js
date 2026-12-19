import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// If the env vars are missing the app still runs; accounts are just switched off.
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
