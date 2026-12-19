import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { supabase } from "./lib/supabase.js";
import { api } from "./lib/api.js";

const ACTIVE = ["active", "trialing", "past_due"];

// Safe defaults so the app still works if accounts aren't configured.
const AuthCtx = createContext({
  enabled: false, user: null, subscribed: false,
  openAuth: () => {}, refreshSubscription: async () => false, signOut: async () => {},
});
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [subscribed, setSubscribed] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const user = session?.user ?? null;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    // Keep this callback synchronous; do the data fetching in the effect below.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshSubscription = useCallback(async () => {
    if (!supabase || !user) { setSubscribed(false); return false; }
    const { data } = await supabase
      .from("subscriptions").select("status").eq("user_id", user.id).maybeSingle();
    const active = !!data && ACTIVE.includes(data.status);
    setSubscribed(active);
    return active;
  }, [user]);

  useEffect(() => { refreshSubscription(); }, [refreshSubscription]);

  const signOut = async () => { await supabase?.auth.signOut(); setSubscribed(false); };

  return (
    <AuthCtx.Provider value={{
      enabled: !!supabase, user, subscribed,
      openAuth: () => setShowAuth(true), refreshSubscription, signOut,
    }}>
      {children}
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </AuthCtx.Provider>
  );
}

const inputStyle = {
  width: "100%", boxSizing: "border-box", background: "#111", border: "1px solid #333",
  color: "#fff", borderRadius: 8, padding: "12px 14px", fontSize: 15, outline: "none",
};
const primaryBtn = {
  width: "100%", background: "#e8c547", color: "#000", border: "none", borderRadius: 8,
  padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 12,
};

// Passwordless: email a code, member types it here. They never leave the page,
// so an analysis that's already on screen is not lost.
function AuthModal({ onClose }) {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sendCode = async () => {
    if (!email.includes("@")) { setError("Enter a valid email."); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(), options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (err) setError(err.message); else setStep("code");
  };

  const verify = async () => {
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.verifyOtp({
      email: email.trim(), token: code.trim(), type: "email",
    });
    setBusy(false);
    if (err) setError("That code didn't work. Check it and try again."); else onClose();
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 100,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: "100%", maxWidth: 360, background: "#0e0e0e", border: "1px solid #e8c547",
        borderRadius: 14, padding: 24, fontFamily: "'DM Sans', sans-serif", color: "#fff",
      }}>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
          {step === "email" ? "Log in or create an account" : "Check your email"}
        </div>
        <div style={{ fontSize: 12, color: "#666", lineHeight: 1.6, marginBottom: 16 }}>
          {step === "email"
            ? "No password needed. We'll email you a sign-in code."
            : `We sent a code to ${email}. Enter it below.`}
        </div>
        {step === "email" ? (
          <>
            <input type="email" autoFocus value={email} placeholder="you@example.com"
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendCode()} style={inputStyle} />
            <button onClick={sendCode} disabled={busy} style={primaryBtn}>
              {busy ? "Sending…" : "Email me a code"}
            </button>
          </>
        ) : (
          <>
            <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={8}
              value={code} placeholder="Code" onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              style={{ ...inputStyle, letterSpacing: 6, textAlign: "center", fontFamily: "monospace" }} />
            <button onClick={verify} disabled={busy} style={primaryBtn}>
              {busy ? "Checking…" : "Sign in"}
            </button>
            <button onClick={() => { setStep("email"); setCode(""); setError(""); }}
              style={{ background: "none", border: "none", color: "#555", fontSize: 12, cursor: "pointer", marginTop: 12 }}>
              Use a different email
            </button>
          </>
        )}
        {error && <div style={{ color: "#e85447", fontSize: 12, marginTop: 12 }}>{error}</div>}
      </div>
    </div>
  );
}

const linkBtn = {
  background: "none", border: "none", color: "#777", fontSize: 11, cursor: "pointer",
  fontFamily: "monospace", textDecoration: "underline", padding: 0,
};

// Slim strip pinned to the top right on every screen.
export function AccountBar() {
  const { enabled, user, subscribed, openAuth, signOut } = useAuth();
  const [err, setErr] = useState("");
  if (!enabled) return null;

  const openPortal = async () => {
    setErr("");
    try {
      const { url } = await api("/api/create-portal", { method: "POST" });
      window.open(url, "_blank", "noopener");
    } catch (e) { setErr(e.message); }
  };

  return (
    <div style={{
      position: "fixed", top: 8, right: 12, zIndex: 50, display: "flex", gap: 12,
      alignItems: "center", fontSize: 11, color: "#555", fontFamily: "monospace",
    }}>
      {err && <span style={{ color: "#e85447" }}>{err}</span>}
      {user ? (
        <>
          <span>{user.email}{subscribed ? " · member" : ""}</span>
          {subscribed && <button style={linkBtn} onClick={openPortal}>billing</button>}
          <button style={linkBtn} onClick={signOut}>log out</button>
        </>
      ) : (
        <button style={linkBtn} onClick={openAuth}>log in</button>
      )}
    </div>
  );
}

// ── Saved analyses ───────────────────────────────────────────────────────────
// JSON turns Dates into strings; turn the known date fields back into Dates.
export function reviveResult(r) {
  const d = (x) => new Date(x);
  return {
    ...r,
    firstDate: d(r.firstDate),
    lastDate: d(r.lastDate),
    silences: r.silences
      ? { ...r.silences, top10: (r.silences.top10 || []).map((s) => ({ ...s, start: d(s.start), end: d(s.end) })) }
      : r.silences,
  };
}

export async function saveAnalysis({ user, data, unlocked }) {
  const { error } = await supabase.from("analyses").insert({
    user_id: user.id,
    title: `${data.labelA} + ${data.labelB}`,
    unlocked,
    result: data,
  });
  if (error) throw error;
}

export function SavedList({ onOpen }) {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);

  const load = useCallback(async () => {
    if (!supabase || !user) { setRows(null); return; }
    const { data } = await supabase
      .from("analyses").select("id, title, unlocked, created_at, result")
      .order("created_at", { ascending: false });
    setRows(data || []);
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const remove = async (id) => {
    await supabase.from("analyses").delete().eq("id", id);
    load();
  };

  if (!user || !rows || rows.length === 0) return null;
  return (
    <div style={{ marginTop: 48, maxWidth: 440, width: "100%" }}>
      <div style={{ fontSize: 10, letterSpacing: 3, color: "#333", textTransform: "uppercase", fontFamily: "monospace", marginBottom: 12 }}>
        Your saved analyses
      </div>
      {rows.map((r) => (
        <div key={r.id} style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          border: "1px solid #1f1f1f", borderRadius: 10, padding: "10px 14px", marginBottom: 8,
        }}>
          <button onClick={() => onOpen(r)} style={{ background: "none", border: "none", color: "#ccc", fontSize: 14, cursor: "pointer", textAlign: "left" }}>
            {r.title}
            <span style={{ color: "#444", fontSize: 11, marginLeft: 10, fontFamily: "monospace" }}>
              {new Date(r.created_at).toLocaleDateString()}
            </span>
          </button>
          <button onClick={() => remove(r.id)} style={linkBtn}>delete</button>
        </div>
      ))}
    </div>
  );
}
