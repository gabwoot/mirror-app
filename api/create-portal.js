import { stripe, supabaseAdmin, getUser, siteUrl } from "./_lib/clients.js";

// POST (Bearer token) -> { url } for Stripe's customer portal, where members
// update their card, switch plans or cancel.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const user = await getUser(req);
    if (!user) return res.status(401).json({ error: "Log in first." });

    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!sub?.stripe_customer_id) {
      return res.status(404).json({ error: "No subscription found for this account." });
    }

    const portal = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${siteUrl(req)}/`,
    });
    return res.status(200).json({ url: portal.url });
  } catch (err) {
    console.error("create-portal failed:", err);
    return res.status(500).json({ error: "Could not open the billing portal." });
  }
}
