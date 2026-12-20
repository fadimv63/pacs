-- ════════════════════════════════════════════════════════════════
-- CRUMB · Supabase setup. Paste the whole file into
-- Supabase Dashboard → SQL Editor → New query → Run. Safe to re-run.
-- ════════════════════════════════════════════════════════════════

-- ── Tables ──────────────────────────────────────────────────────
create table if not exists public.products (
  id     text primary key,
  name   text not null,
  price  integer not null check (price >= 0),
  stock  integer not null default 0 check (stock >= 0),
  sort   integer not null default 0
);

create sequence if not exists public.order_no_seq start 101;

create table if not exists public.orders (
  no            integer primary key default nextval('public.order_no_seq'),
  client_id     uuid not null unique,              -- makes a retried request safe (no duplicate orders)
  created_at    timestamptz not null default now(),
  customer_name text not null default '' check (char_length(customer_name) <= 40),
  phone         text not null default '' check (char_length(phone) <= 16),
  items         jsonb not null,
  jars          integer not null check (jars > 0),
  total         integer not null check (total >= 0),
  method        text not null check (method in ('UPI', 'Cash')),
  cash_received integer check (cash_received is null or cash_received >= 0),
  upi_ref       text not null default '' check (char_length(upi_ref) <= 4),
  status        text not null default 'open' check (status in ('open', 'collected', 'void')),
  collected_at  timestamptz,
  wa_sent       boolean not null default false
);

-- ── Who counts as staff ─────────────────────────────────────────
-- A signed-in user whose *app_metadata* says role = staff. Users cannot edit
-- app_metadata themselves, so a stray sign-up can never become staff.
create or replace function public.is_staff()
returns boolean
language sql stable
set search_path = public, pg_temp
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff', false)
$$;

-- ── Row level security + least-privilege grants ─────────────────
alter table public.products enable row level security;
alter table public.orders   enable row level security;

revoke all on public.products from anon, authenticated;
revoke all on public.orders   from anon, authenticated;
grant select on public.products to anon, authenticated;       -- the public menu reads live stock
grant update (stock) on public.products to authenticated;     -- staff can only change stock
grant select on public.orders to authenticated;               -- staff read orders; nobody writes directly

drop policy if exists "products are public"      on public.products;
drop policy if exists "staff set stock"          on public.products;
drop policy if exists "staff read orders"        on public.orders;

create policy "products are public" on public.products
  for select to anon, authenticated using (true);
create policy "staff set stock" on public.products
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff read orders" on public.orders
  for select to authenticated using (public.is_staff());

-- ── Order functions (all writes to orders go through these) ─────
create or replace function public.place_order(
  p_client_id uuid,
  p_name      text,
  p_phone     text,
  p_method    text,
  p_cash      integer,
  p_upi_ref   text,
  p_items     jsonb
) returns public.orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing public.orders;
  v_order    public.orders;
  v_item     jsonb;
  v_prod     public.products;
  v_qty      integer;
  v_sweet    text;
  v_total    integer := 0;
  v_jars     integer := 0;
  v_lines    jsonb := '[]'::jsonb;
begin
  if not public.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  -- same ticket sent twice (double tap, retry after a bad connection): return the first order
  select * into v_existing from public.orders where client_id = p_client_id;
  if found then
    return v_existing;
  end if;

  if p_method not in ('UPI', 'Cash') then
    raise exception 'Bad payment method';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Bad items';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty   := (v_item ->> 'qty')::integer;
    v_sweet := coalesce(v_item ->> 'sweetness', 'standard');
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'Bad quantity';
    end if;
    if v_sweet not in ('light', 'standard', 'rich') then
      raise exception 'Bad sweetness';
    end if;

    select * into v_prod from public.products where id = (v_item ->> 'product_id') for update;
    if not found then
      raise exception 'Unknown product';
    end if;
    if v_prod.stock < v_qty then
      raise exception '% has only % left', v_prod.name, v_prod.stock;
    end if;

    -- decrement as we go so two lines of the same product are checked together
    update public.products set stock = stock - v_qty where id = v_prod.id;

    v_total := v_total + v_prod.price * v_qty;      -- price always comes from the table, never the client
    v_jars  := v_jars + v_qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_prod.id,
      'name',       v_prod.name,
      'qty',        v_qty,
      'unit',       v_prod.price,
      'total',      v_prod.price * v_qty,
      'sweetness',  v_sweet
    ));
  end loop;

  if p_method = 'Cash' and coalesce(p_cash, v_total) < v_total then
    raise exception 'Cash received is less than the total';
  end if;

  insert into public.orders
    (client_id, customer_name, phone, items, jars, total, method, cash_received, upi_ref)
  values (
    p_client_id,
    left(btrim(coalesce(p_name, '')), 40),
    left(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), 16),
    v_lines,
    v_jars,
    v_total,
    p_method,
    case when p_method = 'Cash' then coalesce(p_cash, v_total) else null end,
    case when p_method = 'UPI' then left(regexp_replace(coalesce(p_upi_ref, ''), '[^0-9]', '', 'g'), 4) else '' end
  )
  returning * into v_order;

  return v_order;
exception
  when unique_violation then
    select * into v_existing from public.orders where client_id = p_client_id;
    if found then
      return v_existing;
    end if;
    raise;
end;
$$;

create or replace function public.set_order_status(p_no integer, p_status text)
returns public.orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders;
  v_item  jsonb;
begin
  if not public.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_status not in ('open', 'collected', 'void') then
    raise exception 'Bad status';
  end if;

  select * into v_order from public.orders where no = p_no for update;
  if not found then
    raise exception 'No such order';
  end if;
  if v_order.status = p_status then
    return v_order;
  end if;

  if p_status = 'void' then
    -- a voided order gives its jars back
    for v_item in select * from jsonb_array_elements(v_order.items) loop
      update public.products set stock = stock + (v_item ->> 'qty')::integer
        where id = (v_item ->> 'product_id');
    end loop;
  elsif v_order.status = 'void' then
    -- restoring a voided order takes the jars again
    for v_item in select * from jsonb_array_elements(v_order.items) loop
      update public.products set stock = stock - (v_item ->> 'qty')::integer
        where id = (v_item ->> 'product_id') and stock >= (v_item ->> 'qty')::integer;
      if not found then
        raise exception 'Not enough stock to restore this order';
      end if;
    end loop;
  end if;

  update public.orders
     set status = p_status,
         collected_at = case when p_status = 'collected' then now() else null end
   where no = p_no
   returning * into v_order;
  return v_order;
end;
$$;

create or replace function public.mark_wa_sent(p_no integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.orders set wa_sent = true where no = p_no;
end;
$$;

-- only signed-in staff may call these (functions are executable by everyone by default)
revoke execute on function public.place_order(uuid, text, text, text, integer, text, jsonb) from public, anon, authenticated;
revoke execute on function public.set_order_status(integer, text) from public, anon, authenticated;
revoke execute on function public.mark_wa_sent(integer) from public, anon, authenticated;
grant  execute on function public.place_order(uuid, text, text, text, integer, text, jsonb) to authenticated;
grant  execute on function public.set_order_status(integer, text) to authenticated;
grant  execute on function public.mark_wa_sent(integer) to authenticated;

-- ── Menu ────────────────────────────────────────────────────────
-- ids must match src/data/flavors.ts. Prices here are the ones that are charged.
insert into public.products (id, name, price, stock, sort) values
  ('chocolate', 'Chocolate',  90, 40, 1),
  ('redvelvet', 'Red Velvet', 90, 40, 2)
on conflict (id) do nothing;

-- ── Live updates for the collection screen and menu stock ───────
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; when undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- ════════════════════════════════════════════════════════════════
-- AFTER running this file, create the staff login (see README):
--   1. Authentication → Users → Add user → Create new user
--      email  = the STAFF_EMAIL you will put in Cloudflare
--      password = your master password, tick "Auto Confirm User"
--   2. Run this once (use the same email):
--      update auth.users
--         set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"staff"}'
--       where email = 'staff@example.com';
--   3. Authentication → Sign In / Providers → turn OFF "Allow new users to sign up".
-- ════════════════════════════════════════════════════════════════
