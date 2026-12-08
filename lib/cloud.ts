import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { ActivityEntry, DB, Role, Settings } from "./types";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export const TABLES = {
  customers: "customers",
  products: "products",
  quotations: "quotations",
  invoices: "invoices",
  payments: "payments",
  creditNotes: "credit_notes",
} as const;
export type CollKey = keyof typeof TABLES;
const COLLS = Object.keys(TABLES) as CollKey[];
const NUMBERED: CollKey[] = ["quotations", "invoices", "payments", "creditNotes"];

export interface Member {
  shopId: string;
  userId: string;
  role: Role;
  name: string;
  email: string;
}

export interface CloudInfo {
  client: SupabaseClient;
  shopId: string;
  member: Member;
}

export type SyncStatus = "synced" | "syncing" | "offline" | "error";

type Row = { id: string; data: Record<string, unknown> };
type Item = { id: string; number?: string } & Record<string, unknown>;

/** Provisional document numbers created on this device that the server must re-assign. */
export const pendingNumbers = new Set<string>();

/** Key-order-independent JSON (Postgres jsonb re-orders object keys). */
const json = (v: unknown): string =>
  JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, (val as Record<string, unknown>)[k]])) : val,
  );
const clone = <T,>(v: T): T => structuredClone(v);
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

async function fetchAll(client: SupabaseClient, table: string, shopId: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select("id,data").eq("shop_id", shopId).range(from, from + 999);
    if (error) throw error;
    out.push(...(data as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const byCreatedDesc = (a: Item, b: Item) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));

export async function loadShop(client: SupabaseClient, shopId: string, defaults: DB): Promise<DB> {
  const [shop, counters, activity, ...colls] = await Promise.all([
    client.from("shops").select("name,settings").eq("id", shopId).single(),
    client.from("shop_counters").select("key,value").eq("shop_id", shopId),
    client.from("activity").select("data").eq("shop_id", shopId).order("updated_at", { ascending: false }).limit(200),
    ...COLLS.map((c) => fetchAll(client, TABLES[c], shopId)),
  ]);
  if (shop.error) throw shop.error;
  if (counters.error) throw counters.error;

  const db: DB = clone(defaults);
  db.settings = { ...defaults.settings, ...((shop.data.settings as Partial<Settings>) ?? {}) };
  db.counters = Object.fromEntries((counters.data ?? []).map((r) => [r.key as string, r.value as number]));
  db.activity = (activity.data ?? []).map((r) => r.data as ActivityEntry);
  COLLS.forEach((c, i) => {
    const items = (colls[i] as Row[]).map((r) => r.data as Item);
    if (NUMBERED.includes(c)) items.sort(byCreatedDesc);
    else if (c === "customers") items.sort((a, b) => (a.id === "c-walkin" ? -1 : b.id === "c-walkin" ? 1 : String(a.name).localeCompare(String(b.name))));
    else items.sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name)));
    (db as unknown as Record<CollKey, Item[]>)[c] = items;
  });
  return db;
}

/* ------------------------------------------------------------------ */
/* Sync engine                                                         */
/* ------------------------------------------------------------------ */

/**
 * Keeps the server in step with the local DB.
 * `base` is what the server is known to hold; every flush pushes the difference
 * between the current DB and `base`. That makes retries after a network error safe
 * and coalesces quick successive edits into one request.
 */
export class CloudSync {
  base: DB;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private again = false;
  private channel: RealtimeChannel | null = null;
  private stopped = false;

  constructor(
    private info: CloudInfo,
    base: DB,
    private getCurrent: () => DB,
    /** Apply a change to the current DB (and base) without triggering a push. */
    private patch: (fn: (cur: DB, base: DB) => void) => void,
    private onStatus: (s: SyncStatus, error?: string) => void,
    /** Called when the server refused a change and it was undone locally. */
    private onRejected?: (message: string) => void,
  ) {
    this.base = clone(base);
  }

  schedule(delay = 300) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  hasPending(): boolean {
    const cur = this.getCurrent();
    if (json(cur.settings) !== json(this.base.settings)) return true;
    return COLLS.some((c) => collDiffers(cur[c] as unknown as Item[], this.base[c] as unknown as Item[])) || cur.activity.some((a) => !this.base.activity.some((b) => b.id === a.id));
  }

  async flush(): Promise<void> {
    if (this.stopped) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    this.rejected = [];
    this.onStatus("syncing");
    try {
      await this.pushOnce();
      if (this.rejected.length) {
        const msg = `Not saved — the server refused: ${this.rejected.join("; ")}. The change was undone.`;
        this.onStatus("error", msg);
        this.onRejected?.(msg);
      } else this.onStatus(this.hasPending() ? "syncing" : "synced");
    } catch (e) {
      const err = e as { message?: string; code?: string };
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      console.error("Sync failed", e);
      this.onStatus(offline || !err.code ? "offline" : "error", err.message ?? String(e));
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flush(), offline ? 5000 : 15000);
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        this.schedule(0);
      }
    }
  }

  private rejected: string[] = [];

  /** Undo local changes the server permanently refused (e.g. no permission), so they don't block the queue. */
  private revert(c: CollKey, ids: string[], why: string) {
    const baseMap = new Map((this.base[c] as unknown as Item[]).map((i) => [i.id, i]));
    this.patch((cur) => {
      let list = cur[c] as unknown as Item[];
      for (const id of ids) {
        const orig = baseMap.get(id);
        const idx = list.findIndex((i) => i.id === id);
        if (orig && idx >= 0) list[idx] = clone(orig);
        else if (orig) list = [clone(orig), ...list];
        else if (idx >= 0) list.splice(idx, 1);
      }
      (cur as unknown as Record<CollKey, Item[]>)[c] = list;
    });
    this.rejected.push(`${c} (${why})`);
  }

  private async pushOnce() {
    const { client, shopId } = this.info;
    const cur = this.getCurrent();

    // Settings (owner only)
    if (json(cur.settings) !== json(this.base.settings)) {
      const settings = clone(cur.settings);
      const { data, error } = await client.from("shops").update({ settings, name: settings.shopName }).eq("id", shopId).select("id");
      if (error && !isPermanent(error)) throw error;
      if (error || !data?.length) {
        this.patch((d, base) => void (d.settings = clone(base.settings)));
        this.rejected.push("settings (only the owner can change settings)");
      } else this.base.settings = settings;
    }

    for (const c of COLLS) {
      const table = TABLES[c];
      const curItems = this.getCurrent()[c] as unknown as Item[];
      const baseItems = this.base[c] as unknown as Item[];
      const curMap = new Map(curItems.map((i) => [i.id, i]));
      const baseMap = new Map(baseItems.map((i) => [i.id, i]));

      // 1) deletes first (so restored backups can re-use numbers)
      const removed = baseItems.filter((i) => !curMap.has(i.id)).map((i) => i.id);
      for (const ids of chunk(removed, 200)) {
        const { data, error } = await client.from(table).delete().eq("shop_id", shopId).in("id", ids).select("id");
        if (error && !isPermanent(error)) throw error;
        const gone = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
        const refused = error ? ids : ids.filter((id) => !gone.has(id));
        this.setBase(c, (list) => list.filter((i) => !gone.has(i.id)));
        if (refused.length) this.revert(c, refused, "no permission to delete");
      }

      // 2) inserts
      const added = curItems.filter((i) => !baseMap.has(i.id));
      for (const group of chunk(added, 200)) {
        const { data, error } = await client.from(table).insert(group.map((i) => this.toRow(i))).select("id,data");
        if (!error) {
          for (const r of data as Row[]) this.accept(c, r);
          continue;
        }
        if (!isPermanent(error)) throw error;
        // Resolve row by row (duplicates are renumbered; refused rows are undone)
        for (const item of group) {
          try {
            await this.insertOne(c, item);
          } catch (e) {
            if (!isPermanent(e as { code?: string })) throw e;
            this.revert(c, [item.id], (e as Error).message);
          }
        }
      }

      // 3) updates (upsert never renumbers: the trigger only renumbers rows flagged numberPending)
      const changed = curItems.filter((i) => baseMap.has(i.id) && json(i) !== json(baseMap.get(i.id)));
      for (const group of chunk(changed, 200)) {
        const rows = group.map((i) => ({ shop_id: shopId, id: i.id, data: clone(i) }));
        const { error } = await client.from(table).upsert(rows, { onConflict: "shop_id,id" });
        if (error && !isPermanent(error)) throw error;
        if (error) {
          this.revert(c, group.map((i) => i.id), error.code === "42501" ? "no permission" : error.message);
          continue;
        }
        const snap = new Map(group.map((i) => [i.id, clone(i)]));
        this.setBase(c, (list) => list.map((i) => snap.get(i.id) ?? i));
      }
    }

    // Activity: append-only
    const newActs = this.getCurrent().activity.filter((a) => !this.base.activity.some((b) => b.id === a.id));
    if (newActs.length) {
      const { error } = await client.from("activity").insert(newActs.map((a) => ({ shop_id: shopId, id: a.id, data: a })));
      if (error && !isPermanent(error)) throw error;
      this.base.activity = [...newActs, ...this.base.activity].slice(0, 400);
    }
  }

  private toRow(i: Item) {
    const data: Record<string, unknown> = clone(i);
    if (typeof i.number === "string" && pendingNumbers.has(i.number)) data.numberPending = true;
    return { shop_id: this.info.shopId, id: i.id, data };
  }

  private async insertOne(c: CollKey, item: Item) {
    const { client, shopId } = this.info;
    const table = TABLES[c];
    let row = this.toRow(item);
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await client.from(table).insert(row).select("id,data").single();
      if (!error) return this.accept(c, data as Row);
      if (error.code !== "23505") throw error;
      if (/pkey/i.test(error.message)) {
        // Already on the server (an earlier attempt succeeded) → just update it.
        const up = await client.from(table).update({ data: clone(item) }).eq("shop_id", shopId).eq("id", item.id).select("id,data").single();
        if (up.error) throw up.error;
        return this.accept(c, up.data as Row);
      }
      // Number already used by another device → ask the server for a fresh one.
      row = { ...row, data: { ...row.data, numberPending: true } };
    }
    throw Object.assign(new Error(`Could not save ${item.number ?? item.id}`), { code: "RETRY_EXHAUSTED" });
  }

  /** Server confirmed a row: record it in base, and adopt a server-assigned number locally. */
  private accept(c: CollKey, r: Row) {
    const serverItem = r.data as Item;
    const local = (this.getCurrent()[c] as unknown as Item[]).find((i) => i.id === r.id);
    if (local?.number && serverItem.number && local.number !== serverItem.number) {
      pendingNumbers.delete(local.number);
      const finalNo = serverItem.number;
      this.patch((cur) => {
        const it = (cur[c] as unknown as Item[]).find((i) => i.id === r.id);
        if (it) it.number = finalNo;
        bumpCounter(cur, finalNo);
      });
    } else if (local?.number) {
      pendingNumbers.delete(local.number);
    }
    // base = exactly what the server holds; any local edit made meanwhile still differs and is pushed next
    const snap = clone(serverItem);
    this.setBase(c, (list) => (list.some((i) => i.id === r.id) ? list.map((i) => (i.id === r.id ? snap : i)) : [snap, ...list]));
  }

  private setBase(c: CollKey, fn: (list: Item[]) => Item[]) {
    (this.base as unknown as Record<CollKey, Item[]>)[c] = fn(this.base[c] as unknown as Item[]);
  }

  /* ---------------- realtime ---------------- */

  subscribe() {
    const { client, shopId } = this.info;
    let ch = client.channel(`shop-${shopId}`);
    for (const c of COLLS) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table: TABLES[c], filter: `shop_id=eq.${shopId}` }, (p) =>
        this.applyRemote(c, p.eventType, p.new as { shop_id?: string; id?: string; data?: Item }, p.old as { shop_id?: string; id?: string }),
      );
    }
    ch = ch.on("postgres_changes", { event: "UPDATE", schema: "public", table: "shops", filter: `id=eq.${shopId}` }, (p) => {
      const settings = (p.new as { settings?: Settings }).settings;
      if (!settings) return;
      this.patch((cur, base) => {
        const merged = { ...base.settings, ...settings };
        if (json(cur.settings) === json(base.settings)) cur.settings = clone(merged);
        base.settings = clone(merged);
      });
    });
    this.channel = ch.subscribe();
  }

  private applyRemote(c: CollKey, ev: string, n: { shop_id?: string; id?: string; data?: Item }, o: { shop_id?: string; id?: string }) {
    const id = (n?.id ?? o?.id) as string | undefined;
    const shop = n?.shop_id ?? o?.shop_id;
    if (!id || (shop && shop !== this.info.shopId)) return;
    this.patch((cur, base) => {
      const baseList = base[c] as unknown as Item[];
      const curList = cur[c] as unknown as Item[];
      const b = baseList.find((i) => i.id === id);
      const l = curList.find((i) => i.id === id);
      const dirty = json(b) !== json(l); // local unsynced edit → keep it (it wins on next push)
      const set = (list: Item[], item: Item | null) => {
        const idx = list.findIndex((i) => i.id === id);
        if (item === null) {
          if (idx >= 0) list.splice(idx, 1);
        } else if (idx >= 0) list[idx] = clone(item);
        else list.unshift(clone(item));
      };
      if (ev === "DELETE") {
        set(baseList, null);
        if (!dirty) set(curList, null);
      } else if (n?.data) {
        set(baseList, n.data);
        if (!dirty) set(curList, n.data);
        if (typeof n.data.number === "string") bumpCounter(cur, n.data.number);
      }
    });
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.channel) void this.info.client.removeChannel(this.channel);
  }
}

/** Replay unsynced local edits (cachedCur vs cachedBase) on top of fresh server data. */
export function rebase(server: DB, cachedBase: DB, cachedCur: DB): DB {
  const out = clone(server);
  if (json(cachedCur.settings) !== json(cachedBase.settings)) out.settings = clone(cachedCur.settings);
  for (const c of COLLS) {
    const b = new Map((cachedBase[c] as unknown as Item[]).map((i) => [i.id, i]));
    const cur = cachedCur[c] as unknown as Item[];
    let list = out[c] as unknown as Item[];
    for (const i of cur) {
      if (json(i) === json(b.get(i.id))) continue;
      const idx = list.findIndex((x) => x.id === i.id);
      if (idx >= 0) list[idx] = clone(i);
      else list = [clone(i), ...list];
    }
    const curIds = new Set(cur.map((i) => i.id));
    const removed = [...b.keys()].filter((id) => !curIds.has(id));
    list = list.filter((i) => !removed.includes(i.id));
    (out as unknown as Record<CollKey, Item[]>)[c] = list;
  }
  const known = new Set(cachedBase.activity.map((a) => a.id));
  out.activity = [...cachedCur.activity.filter((a) => !known.has(a.id)), ...out.activity];
  return out;
}

/** A database error (has a code) is permanent; a network failure is not and will be retried. */
function isPermanent(e: { code?: string } | null | undefined): boolean {
  return !!e?.code;
}

/** Compare collections by id, ignoring order. */
function collDiffers(a: Item[], b: Item[]): boolean {
  if (a.length !== b.length) return true;
  const m = new Map(b.map((i) => [i.id, i]));
  return a.some((i) => !m.has(i.id) || json(i) !== json(m.get(i.id)));
}

function bumpCounter(d: DB, number: string) {
  const m = /^(.*)-(\d+)$/.exec(number);
  if (!m) return;
  d.counters[m[1]] = Math.max(d.counters[m[1]] ?? 0, Number(m[2]));
}

/* ------------------------------------------------------------------ */
/* Shop setup                                                          */
/* ------------------------------------------------------------------ */

/** Upload every record of `db` into a freshly created shop. */
export async function seedShop(client: SupabaseClient, shopId: string, db: DB) {
  for (const c of COLLS) {
    const items = db[c] as unknown as Item[];
    for (const group of chunk(items, 200)) {
      const { error } = await client.from(TABLES[c]).insert(group.map((i) => ({ shop_id: shopId, id: i.id, data: i })));
      if (error) throw error;
    }
  }
}

export const ROLE_TITLE: Record<Role, string> = {
  OWNER: "Owner – full access",
  MANAGER: "Manager",
  SALES: "Sales",
  ACCOUNTANT: "Accounts & Collections",
};
