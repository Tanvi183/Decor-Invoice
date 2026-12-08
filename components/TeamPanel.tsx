"use client";

import { useCallback, useEffect, useState } from "react";
import { Btn, inputCls } from "./ui";
import { confirmDialog, toast } from "./dialogs";
import { Icon } from "./Icon";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";

const ROLES: Role[] = ["OWNER", "MANAGER", "SALES", "ACCOUNTANT"];
type MemberRow = { user_id: string; role: Role; name: string; email: string };
type InviteRow = { email: string; role: Role; name: string };

/** Online team management: members (real logins) and pending e-mail invites. */
export function TeamPanel() {
  const { cloud, me } = useStore();
  const client = cloud!.client;
  const shopId = cloud!.shopId;
  const isOwner = me.role === "OWNER";
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [form, setForm] = useState<InviteRow>({ email: "", role: "SALES", name: "" });
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      client.from("shop_members").select("user_id,role,name,email").eq("shop_id", shopId).order("created_at"),
      isOwner ? client.from("shop_invites").select("email,role,name").eq("shop_id", shopId).order("created_at") : Promise.resolve({ data: [], error: null }),
    ]);
    if (m.error || i.error) return setErr((m.error ?? i.error)!.message);
    setMembers(m.data as MemberRow[]);
    setInvites(i.data as InviteRow[]);
  }, [client, shopId, isOwner]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading remote data
    void load();
  }, [load]);

  const run = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await p;
    if (error) setErr(error.message);
    else {
      setErr("");
      await load();
    }
  };

  const invite = () => {
    const email = form.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr("Enter a valid e-mail address.");
    if (members.some((m) => m.email.toLowerCase() === email)) return setErr("That person is already a member.");
    void run(client.from("shop_invites").upsert({ shop_id: shopId, email, role: form.role, name: form.name.trim() })).then(() => toast(`Invite saved for ${email}`, "success"));
    setForm({ email: "", role: "SALES", name: "" });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
        {members.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">
                {m.name} {m.user_id === me.id && <span className="text-[10px] text-amber-400">(you)</span>}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{m.email}</p>
            </div>
            <select
              className={inputCls + " w-32 py-1 text-xs"}
              value={m.role}
              disabled={!isOwner || m.user_id === me.id}
              onChange={(e) => void run(client.from("shop_members").update({ role: e.target.value }).eq("shop_id", shopId).eq("user_id", m.user_id))}
            >
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            {isOwner && m.user_id !== me.id && (
              <button
                aria-label="Remove member"
                className="text-slate-500 hover:text-red-400"
                onClick={async () => {
                  if (await confirmDialog("They will lose access immediately and can't sign in to this shop any more.", { title: `Remove ${m.name}?`, confirmLabel: "Remove", danger: true })) {
                    await run(client.from("shop_members").delete().eq("shop_id", shopId).eq("user_id", m.user_id));
                    toast(`${m.name} removed`, "success");
                  }
                }}
              >
                <Icon name="trash" size={14} />
              </button>
            )}
          </div>
        ))}
        {invites.map((i) => (
          <div key={i.email} className="flex items-center gap-2 px-3 py-2 bg-amber-500/5">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-300 truncate">
                {i.name || i.email} <span className="text-[10px] text-amber-400">invited · {i.role}</span>
              </p>
              <p className="text-[11px] text-slate-500 truncate">{i.email} — waiting for them to create an account</p>
            </div>
            <button aria-label="Cancel invite" className="text-slate-500 hover:text-red-400" onClick={() => void run(client.from("shop_invites").delete().eq("shop_id", shopId).eq("email", i.email))}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
      {isOwner && (
        <div className="grid grid-cols-[1fr_1fr_120px_auto] gap-2">
          <input className={inputCls} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={inputCls} placeholder="email@example.com" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <Btn size="sm" variant="amber" icon="plus" onClick={invite}>
            Invite
          </Btn>
        </div>
      )}
      {err && <p className="text-xs text-red-300">{err}</p>}
      <p className="text-[11px] text-slate-500">
        Invited staff open this app, choose <b>Create an account</b> with the same e-mail, and join your shop automatically. Roles are enforced by the database: Sales can&apos;t delete records or change prices, and only the Owner can change settings.
      </p>
    </div>
  );
}
