-- =====================================================================
-- Decor Culture billing — Supabase schema
-- Run once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to re-run: everything is "create ... if not exists" / "or replace".
-- =====================================================================

-- ---------- Shops, members, invites, counters ----------
create table if not exists public.shops (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  settings    jsonb not null default '{}'::jsonb,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.shop_members (
  shop_id     uuid not null references public.shops (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('OWNER', 'MANAGER', 'SALES', 'ACCOUNTANT')),
  name        text not null default '',
  email       text not null default '',
  created_at  timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index if not exists shop_members_user_idx on public.shop_members (user_id);

create table if not exists public.shop_invites (
  shop_id     uuid not null references public.shops (id) on delete cascade,
  email       text not null,
  role        text not null check (role in ('OWNER', 'MANAGER', 'SALES', 'ACCOUNTANT')),
  name        text not null default '',
  invited_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (shop_id, email)
);

create table if not exists public.shop_counters (
  shop_id  uuid not null references public.shops (id) on delete cascade,
  key      text not null,          -- e.g. 'QT-2627', 'INV-2627'
  value    integer not null default 0,
  primary key (shop_id, key)
);

-- ---------- Business records (one JSON document per row) ----------
do $$
declare t text;
begin
  foreach t in array array['customers', 'products', 'quotations', 'invoices', 'payments', 'credit_notes', 'activity'] loop
    execute format($f$
      create table if not exists public.%I (
        shop_id     uuid not null references public.shops (id) on delete cascade,
        id          text not null,
        data        jsonb not null,
        updated_at  timestamptz not null default now(),
        updated_by  uuid default auth.uid(),
        primary key (shop_id, id)
      )$f$, t);
  end loop;
end $$;

-- A document number can only be used once per shop.
create unique index if not exists quotations_number_uq   on public.quotations   (shop_id, (data ->> 'number'));
create unique index if not exists invoices_number_uq     on public.invoices     (shop_id, (data ->> 'number'));
create unique index if not exists payments_number_uq     on public.payments     (shop_id, (data ->> 'number'));
create unique index if not exists credit_notes_number_uq on public.credit_notes (shop_id, (data ->> 'number'));

-- ---------- Helpers used by the security policies ----------
create or replace function public.member_role(p_shop uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.shop_members where shop_id = p_shop and user_id = auth.uid()
$$;

create or replace function public.is_member(p_shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shop_members where shop_id = p_shop and user_id = auth.uid())
$$;

-- ---------- Gap-free document numbers (assigned by the server) ----------
-- The app sends a provisional number such as 'QT-2627-00007' plus "numberPending": true.
-- This trigger replaces it with the next number from shop_counters, so two devices
-- can never issue the same number. Imported documents (no flag) keep their number and
-- simply move the counter forward.
create or replace function public.assign_doc_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_num    text := new.data ->> 'number';
  v_prefix text;
  v_seq    integer;
  v_next   integer;
begin
  if v_num is null then
    return new;
  end if;
  v_prefix := substring(v_num from '^(.*)-[0-9]+$');
  v_seq    := substring(v_num from '-([0-9]+)$')::integer;
  if v_prefix is null then
    return new;
  end if;

  if coalesce((new.data ->> 'numberPending')::boolean, false) then
    insert into public.shop_counters as c (shop_id, key, value)
      values (new.shop_id, v_prefix, 1)
      on conflict (shop_id, key) do update set value = c.value + 1
      returning value into v_next;
    new.data := jsonb_set(new.data - 'numberPending', '{number}', to_jsonb(v_prefix || '-' || lpad(v_next::text, 5, '0')));
  else
    insert into public.shop_counters as c (shop_id, key, value)
      values (new.shop_id, v_prefix, coalesce(v_seq, 0))
      on conflict (shop_id, key) do update set value = greatest(c.value, excluded.value);
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['quotations', 'invoices', 'payments', 'credit_notes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_number', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.assign_doc_number()', t || '_number', t);
  end loop;
end $$;

-- keep updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['customers', 'products', 'quotations', 'invoices', 'payments', 'credit_notes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ---------- RPCs ----------
-- Create a shop; the caller becomes its OWNER.
create or replace function public.create_shop(p_name text, p_settings jsonb, p_member_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.shops (name, settings, created_by) values (p_name, coalesce(p_settings, '{}'::jsonb), auth.uid())
    returning id into v_id;
  insert into public.shop_members (shop_id, user_id, role, name, email)
    values (v_id, auth.uid(), 'OWNER', coalesce(nullif(p_member_name, ''), 'Owner'), coalesce(auth.jwt() ->> 'email', ''));
  return v_id;
end $$;

-- Join every shop that invited the caller's e-mail address.
create or replace function public.accept_invites()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_count integer := 0;
  r record;
begin
  if auth.uid() is null or v_email = '' then
    return 0;
  end if;
  for r in select * from public.shop_invites where lower(email) = v_email loop
    insert into public.shop_members (shop_id, user_id, role, name, email)
      values (r.shop_id, auth.uid(), r.role, coalesce(nullif(r.name, ''), split_part(v_email, '@', 1)), v_email)
      on conflict (shop_id, user_id) do nothing;
    delete from public.shop_invites where shop_id = r.shop_id and email = r.email;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Owner only: restart numbering (used by "Clear Transactions").
create or replace function public.reset_counters(p_shop uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.member_role(p_shop) is distinct from 'OWNER' then
    raise exception 'Only the owner can reset numbering';
  end if;
  delete from public.shop_counters where shop_id = p_shop;
end $$;

-- ---------- Row Level Security ----------
alter table public.shops         enable row level security;
alter table public.shop_members  enable row level security;
alter table public.shop_invites  enable row level security;
alter table public.shop_counters enable row level security;

drop policy if exists shops_select on public.shops;
create policy shops_select on public.shops for select using (public.is_member(id));
drop policy if exists shops_update on public.shops;
create policy shops_update on public.shops for update using (public.member_role(id) = 'OWNER') with check (public.member_role(id) = 'OWNER');

drop policy if exists members_select on public.shop_members;
create policy members_select on public.shop_members for select using (public.is_member(shop_id));
drop policy if exists members_update on public.shop_members;
create policy members_update on public.shop_members for update using (public.member_role(shop_id) = 'OWNER') with check (public.member_role(shop_id) = 'OWNER');
drop policy if exists members_delete on public.shop_members;
create policy members_delete on public.shop_members for delete using (public.member_role(shop_id) = 'OWNER' and user_id <> auth.uid());

drop policy if exists invites_all on public.shop_invites;
create policy invites_all on public.shop_invites for all using (public.member_role(shop_id) = 'OWNER') with check (public.member_role(shop_id) = 'OWNER');

drop policy if exists counters_select on public.shop_counters;
create policy counters_select on public.shop_counters for select using (public.is_member(shop_id));

do $$
declare t text;
begin
  -- Everyone in the shop can read and write documents; only OWNER/MANAGER can delete.
  foreach t in array array['customers', 'quotations', 'invoices', 'payments', 'credit_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (public.is_member(shop_id))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert with check (public.is_member(shop_id))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update using (public.is_member(shop_id)) with check (public.is_member(shop_id))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete using (public.member_role(shop_id) in (''OWNER'', ''MANAGER''))', t || '_delete', t);
  end loop;
end $$;

-- Products (price list): everyone reads, only OWNER/MANAGER change.
alter table public.products enable row level security;
drop policy if exists products_select on public.products;
create policy products_select on public.products for select using (public.is_member(shop_id));
drop policy if exists products_write on public.products;
create policy products_write on public.products for all using (public.member_role(shop_id) in ('OWNER', 'MANAGER')) with check (public.member_role(shop_id) in ('OWNER', 'MANAGER'));

-- Activity log: append-only.
alter table public.activity enable row level security;
drop policy if exists activity_select on public.activity;
create policy activity_select on public.activity for select using (public.is_member(shop_id));
drop policy if exists activity_insert on public.activity;
create policy activity_insert on public.activity for insert with check (public.is_member(shop_id));

-- Table privileges: newer Supabase projects don't grant access to new tables automatically.
-- Signed-in users get table access (rows are still filtered by the RLS policies above);
-- anonymous visitors get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.shops, public.shop_members, public.shop_invites, public.shop_counters,
  public.customers, public.products, public.quotations, public.invoices,
  public.payments, public.credit_notes, public.activity
  to authenticated;
revoke all on
  public.shops, public.shop_members, public.shop_invites, public.shop_counters,
  public.customers, public.products, public.quotations, public.invoices,
  public.payments, public.credit_notes, public.activity
  from anon;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.member_role(uuid) to authenticated;

-- RPC permissions
revoke all on function public.create_shop(text, jsonb, text) from public, anon;
revoke all on function public.accept_invites() from public, anon;
revoke all on function public.reset_counters(uuid) from public, anon;
grant execute on function public.create_shop(text, jsonb, text) to authenticated;
grant execute on function public.accept_invites() to authenticated;
grant execute on function public.reset_counters(uuid) to authenticated;

-- ---------- Realtime (live updates between devices) ----------
do $$
declare t text;
begin
  foreach t in array array['shops', 'customers', 'products', 'quotations', 'invoices', 'payments', 'credit_notes'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
             when undefined_object then null;  -- publication missing (non-Supabase Postgres)
    end;
  end loop;
end $$;
