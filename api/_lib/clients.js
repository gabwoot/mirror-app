import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Service-role client: bypasses row level security. Server-side only, never
// import this from anything under src/.
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// Verifies the Supabase access token sent as "Authorization: Bearer <jwt>"
// and returns the user, or null. Never trust a user id sent in a request body.
export async function getUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

// Where Stripe sends people back to. Set SITE_URL in Vercel (no trailing slash).
export function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return `https://${req.headers.host}`;
}

export const ACTIVE_STATUSES = ["active", "trialing", "past_due"];
