import { stripe } from "./_lib/clients.js";

// GET /api/claim?session_id=cs_...
// Used by the guest one-time flow. The original tab polls this until Stripe
// reports the checkout as paid. The session id is only known to the tab that
// created the session, and we verify with Stripe directly (not the browser).
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const id = String(req.query.session_id || "");
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) {
    return res.status(400).json({ error: "Bad session id." });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (session.mode !== "payment" || session.metadata?.app !== "mirror") {
      return res.status(400).json({ error: "Not a one-time Mirror purchase." });
    }
    // "no_payment_required" is a checkout fully covered by a 100% promo code.
    const paid = ["paid", "no_payment_required"].includes(session.payment_status);
    return res.status(200).json({ paid });
  } catch (err) {
    console.error("claim failed:", err);
    return res.status(404).json({ error: "Session not found." });
  }
}
