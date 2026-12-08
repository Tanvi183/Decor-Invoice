"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { StoreProvider } from "@/lib/store";
import { seedShop, type CloudInfo, type Member } from "@/lib/cloud";
import { freshDB } from "@/lib/seed";
import type { DB, Role } from "@/lib/types";
import { Btn, Field, inputCls } from "./ui";
import { Icon } from "./Icon";

const LOCAL_KEY = "shop-billing-db-v1";
const SHOP_KEY = "selected-shop-id";

/** Decides between local mode, the login screens, shop creation, and the signed-in app. */
export function AuthGate({ children }: { children: ReactNode }) {
  if (!supabase) return <StoreProvider>{children}</StoreProvider>;
  return <CloudGate>{children}</CloudGate>;
}

type Phase = { kind: "loading" } | { kind: "login" } | { kind: "recovery" } | { kind: "create" } | { kind: "error"; message: string } | { kind: "ready"; member: Member; shops: Member[] };

function CloudGate({ children }: { children: ReactNode }) {
  const client = supabase!;
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      // Ignore token refreshes for the same user so the app doesn't reload mid-work.
      setSession((prev) => (prev?.user.id === s?.user.id && event === "TOKEN_REFRESHED" ? prev : s));
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  const userId = session?.user.id;
  const known = session !== undefined;
  useEffect(() => {
    if (!known || !userId) return;
    let cancelled = false;
    (async () => {
      setPhase({ kind: "loading" });
      try {
        await client.rpc("accept_invites");
        const { data, error } = await client.from("shop_members").select("shop_id,user_id,role,name,email").eq("user_id", userId);
        if (error) throw error;
        const shops: Member[] = (data ?? []).map((r) => ({ shopId: r.shop_id, userId: r.user_id, role: r.role as Role, name: r.name, email: r.email }));
        if (cancelled) return;
        if (!shops.length) return setPhase({ kind: "create" });
        const saved = localStorage.getItem(SHOP_KEY);
        const member = shops.find((s) => s.shopId === saved) ?? shops[0];
        setPhase({ kind: "ready", member, shops });
      } catch (e) {
        if (!cancelled) setPhase({ kind: "error", message: (e as Error).message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, userId, known, reload]);

  const member = phase.kind === "ready" ? phase.member : null;
  const cloud = useMemo<CloudInfo | null>(() => (member ? { client, shopId: member.shopId, member } : null), [client, member]);

  if (recovery) return <AuthShell title="Set a new password"><NewPassword onDone={() => setRecovery(false)} /></AuthShell>;
  if (!known) return <Splash text="Connecting to your shop…" />;
  if (!userId) return <Login />;
  // phase may still describe a previous user for one render after switching accounts
  if (phase.kind === "loading" || phase.kind === "login" || (phase.kind === "ready" && phase.member.userId !== userId)) return <Splash text="Connecting to your shop…" />;
  if (phase.kind === "error")
    return (
      <AuthShell title="Could not connect">
        <p className="text-xs text-red-300">{phase.message}</p>
        <p className="text-[11px] text-slate-500">If you just set up Supabase, check that you ran supabase/schema.sql.</p>
        <Btn variant="amber" onClick={() => setReload((n) => n + 1)}>Try again</Btn>
        <Btn onClick={() => client.auth.signOut()}>Sign out</Btn>
      </AuthShell>
    );
  if (phase.kind === "create") return <CreateShop email={session?.user.email ?? ""} onCreated={() => setReload((n) => n + 1)} />;
  return (
    <StoreProvider key={cloud!.shopId} cloud={cloud}>
      {children}
    </StoreProvider>
  );
}

/* ------------------------------------------------------------------ */

function Splash({ text }: { text: string }) {
  return (
    <div className="flex-1 flex items-center justify-center min-h-screen">
      <div className="flex items-center gap-3 text-slate-400 text-sm">
        <div className="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
        {text}
      </div>
    </div>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="flex-1 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-3">
          <div className="inline-block bg-white rounded-2xl p-3 shadow-xl shadow-slate-950/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Logo" className="h-16" style={{ width: "auto" }} />
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Invoice &amp; Billing System</p>
            <h1 className="text-xl font-black text-white tracking-tight mt-1">{title}</h1>
            {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
          </div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl shadow-slate-950/30 space-y-4">{children}</div>
      </div>
    </div>
  );
}

function Login() {
  const client = supabase!;
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Use at least 8 characters for the password.");
        const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ tone: "ok", text: "Account created. Check your e-mail and click the confirmation link, then sign in." });
      } else {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ tone: "ok", text: "If that e-mail has an account, a reset link is on its way." });
      }
    } catch (err) {
      setMsg({ tone: "err", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Reset password"}
      subtitle={mode === "signup" ? "Staff: use the e-mail address your owner invited." : undefined}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="E-mail">
          <input type="email" required autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {mode !== "forgot" && (
          <Field label="Password">
            <input
              type="password"
              required
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {msg && <p className={`text-xs ${msg.tone === "ok" ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
        <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 disabled:opacity-50">
          {busy && <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950 border-t-transparent animate-spin" />}
          {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
        </button>
      </form>
      <div className="flex justify-between text-[11px]">
        {mode !== "signin" ? (
          <button className="text-amber-400 hover:text-amber-300 py-2 px-1 -my-2" onClick={() => setMode("signin")}>← Back to sign in</button>
        ) : (
          <>
            <button className="text-amber-400 hover:text-amber-300 py-2 px-1 -my-2" onClick={() => setMode("signup")}>Create an account</button>
            <button className="text-slate-400 hover:text-white py-2 px-1 -my-2" onClick={() => setMode("forgot")}>Forgot password?</button>
          </>
        )}
      </div>
    </AuthShell>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const save = async () => {
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    const { error } = await supabase!.auth.updateUser({ password: pw });
    if (error) return setErr(error.message);
    onDone();
  };
  return (
    <>
      <Field label="New password">
        <input type="password" autoComplete="new-password" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      {err && <p className="text-xs text-red-300">{err}</p>}
      <Btn variant="amber" className="w-full" onClick={save}>Save password</Btn>
    </>
  );
}

function localData(): DB | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as DB) : null;
  } catch {
    return null;
  }
}

function CreateShop({ email, onCreated }: { email: string; onCreated: () => void }) {
  const client = supabase!;
  const [local] = useState(localData);
  const localCount = local ? local.quotations.length + local.invoices.length + local.payments.length + local.customers.length - 1 : 0;
  const [shopName, setShopName] = useState(local?.settings.shopName ?? "Decor Culture");
  const [yourName, setYourName] = useState("");
  const [importLocal, setImportLocal] = useState(localCount > 0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const create = async () => {
    if (!shopName.trim() || !yourName.trim()) return setErr("Enter the shop name and your name.");
    setBusy(true);
    setErr("");
    try {
      const source: DB = importLocal && local ? { ...freshDB(), ...local } : freshDB();
      const settings = { ...freshDB().settings, ...source.settings, shopName: shopName.trim() };
      const { data: shopId, error } = await client.rpc("create_shop", { p_name: shopName.trim(), p_settings: settings, p_member_name: yourName.trim() });
      if (error) throw error;
      await seedShop(client, shopId as string, source);
      localStorage.setItem(SHOP_KEY, shopId as string);
      onCreated();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Set up your shop" subtitle={`Signed in as ${email}`}>
      <p className="text-xs text-slate-400">
        You&apos;ll be the <b className="text-amber-300">OWNER</b>. After this you can invite staff from Settings. Staff who were invited should <b>not</b> create a shop. Ask your owner to invite this e-mail
        address instead.
      </p>
      <Field label="Shop name">
        <input className={inputCls} value={shopName} onChange={(e) => setShopName(e.target.value)} />
      </Field>
      <Field label="Your name">
        <input className={inputCls} value={yourName} onChange={(e) => setYourName(e.target.value)} placeholder="e.g. Sheikh Sayeed Imon" />
      </Field>
      {localCount > 0 && (
        <label className="flex items-start gap-2 text-xs text-slate-300 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
          <input type="checkbox" className="accent-amber-500 mt-0.5" checked={importLocal} onChange={(e) => setImportLocal(e.target.checked)} />
          <span>
            Upload the data already saved in this browser ({local!.quotations.length} quotations, {local!.invoices.length} invoices, {local!.payments.length} receipts, {local!.customers.length} customers,
            products &amp; settings).
          </span>
        </label>
      )}
      {err && <p className="text-xs text-red-300">{err}</p>}
      <Btn variant="amber" icon={busy ? undefined : "building"} className="w-full" disabled={busy} onClick={create}>
        {busy ? "Creating…" : "Create shop"}
      </Btn>
      <button className="w-full text-[11px] text-slate-400 hover:text-white flex items-center justify-center gap-1" onClick={() => client.auth.signOut()}>
        <Icon name="arrow-right" size={12} /> Use a different account
      </button>
    </AuthShell>
  );
}
