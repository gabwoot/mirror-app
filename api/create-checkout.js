import { stripe, supabaseAdmin, getUser, siteUrl, ACTIVE_STATUSES } from "./_lib/clients.js";

// POST { plan: "subscription" | "one_time" }
// - subscription: requires a logged-in user (Bearer token)
// - one_time: works for guests; if a token is sent, the purchase is tagged to that user
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { plan } = req.body || {};
    const user = await getUser(req);
    const base = siteUrl(req);

    if (plan === "subscription") {
      if (!user) return res.status(401).json({ error: "Log in to subscribe." });

      const { data: existing } = await supabaseAdmin
        .from("subscriptions")
        .select("status, stripe_customer_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing && ACTIVE_STATUSES.includes(existing.status)) {
        return res.status(409).json({ error: "You already have an active subscription." });
      }

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: process.env.STRIPE_PRICE_SUBSCRIPTION, quantity: 1 }],
        client_reference_id: user.id,
        ...(existing?.stripe_customer_id
          ? { customer: existing.stripe_customer_id }
          : { customer_email: user.email }),
        subscription_data: { metadata: { user_id: user.id, app: "mirror" } },
        metadata: { user_id: user.id, app: "mirror" },
        allow_promotion_codes: true,
        success_url: `${base}/?checkout=done`,
        cancel_url: `${base}/?checkout=cancel`,
      });
      return res.status(200).json({ url: session.url });
    }

    if (plan === "one_time") {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [{ price: process.env.STRIPE_PRICE_ONE_TIME, quantity: 1 }],
        ...(user?.email ? { customer_email: user.email } : {}),
        metadata: { user_id: user?.id || "", app: "mirror" },
        allow_promotion_codes: true,
        success_url: `${base}/?checkout=done`,
        cancel_url: `${base}/?checkout=cancel`,
      });
      // The browser tab that started checkout keeps the session id and polls /api/claim.
      return res.status(200).json({ url: session.url, sessionId: session.id });
    }

    return res.status(400).json({ error: "Unknown plan." });
  } catch (err) {
    console.error("create-checkout failed:", err);
    return res.status(500).json({ error: "Could not start checkout." });
  }
}
