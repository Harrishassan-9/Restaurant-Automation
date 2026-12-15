-- =============================================================================
-- 0016 · Table QR codes, QR ordering, tax invoices, guest menu
-- -----------------------------------------------------------------------------
--   restaurant_tables  a table at a branch with its own QR (/r/{branch}?t={code})
--   orders / order_items
--                      guest orders from the table QR; prices, tax and totals
--                      are computed here, never trusted from the browser
--   organizations.*    tax registration and rates (by payment method, as PRA /
--                      SRB / KPRA / FBR do), ordering switch, invoice numbering
--   guest_menu         public menu for the guest card (service role)
-- =============================================================================

create type public.order_status as enum ('placed', 'accepted', 'ready', 'served', 'closed', 'cancelled');
create type public.payment_method as enum ('cash', 'card', 'raast', 'easypaisa', 'jazzcash');
create type public.tax_authority as enum ('none', 'fbr', 'pra', 'srb', 'kpra', 'bra', 'ict');

-- -----------------------------------------------------------------------------
-- Restaurant settings
-- -----------------------------------------------------------------------------
alter table public.organizations
  add column ordering_enabled boolean not null default false,
  add column tax_authority public.tax_authority not null default 'none',
  add column ntn text check (ntn is null or ntn ~ '^[0-9A-Za-z-]{5,20}$'),
  add column strn text check (strn is null or strn ~ '^[0-9A-Za-z-]{5,20}$'),
  -- Basis points: 1600 = 16%. Pakistani provinces tax card/digital payments lower than cash.
  add column tax_rate_cash_bps int not null default 0 check (tax_rate_cash_bps between 0 and 3000),
  add column tax_rate_card_bps int not null default 0 check (tax_rate_card_bps between 0 and 3000),
  add column service_charge_bps int not null default 0 check (service_charge_bps between 0 and 2500),
  add column invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9]{1,8}$'),
  add column invoice_seq bigint not null default 0,
  add column order_seq bigint not null default 0;

alter table public.branches
  add column google_review_url text check (google_review_url is null or google_review_url ~ '^https://');

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.restaurant_tables (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  branch_id        uuid not null,
  label            text not null check (char_length(label) between 1 and 20),
  seats            smallint check (seats between 1 and 50),
  -- Public, unguessable code printed in the table QR.
  public_code      text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (organization_id, id),
  unique (branch_id, label),
  foreign key (organization_id, branch_id) references public.branches (organization_id, id) on delete cascade
);
create index restaurant_tables_org_branch_idx on public.restaurant_tables (organization_id, branch_id, label);

-- -----------------------------------------------------------------------------
-- Orders
-- -----------------------------------------------------------------------------
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  branch_id         uuid not null,
  table_id          uuid,
  customer_id       uuid,
  diner_id          uuid references public.diners (id) on delete set null,
  number            bigint not null,                      -- per restaurant, shown to staff and guest
  status            public.order_status not null default 'placed',
  note              text check (char_length(note) <= 300),
  subtotal_minor    bigint not null check (subtotal_minor >= 0),
  service_minor     bigint not null default 0 check (service_minor >= 0),
  tax_minor         bigint not null default 0 check (tax_minor >= 0),
  total_minor       bigint not null check (total_minor >= 0),
  tax_rate_bps      int not null default 0,
  payment_method    public.payment_method,
  invoice_no        text,
  visit_id          uuid,
  status_changed_at timestamptz not null default now(),
  closed_at         timestamptz,
  closed_by         uuid references auth.users (id) on delete set null,
  cancel_reason     text check (char_length(cancel_reason) <= 200),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, number),
  unique (organization_id, invoice_no),
  foreign key (organization_id, branch_id) references public.branches (organization_id, id) on delete cascade,
  foreign key (organization_id, table_id) references public.restaurant_tables (organization_id, id) on delete set null (table_id),
  foreign key (organization_id, customer_id) references public.customers (organization_id, id) on delete set null (customer_id)
);
create index orders_board_idx on public.orders (organization_id, branch_id, status, created_at desc);
create index orders_diner_idx on public.orders (diner_id, created_at desc);
create index orders_closed_idx on public.orders (organization_id, closed_at desc) where status = 'closed';

create trigger orders_touch before update on public.orders
  for each row execute function private.touch_updated_at();

create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  order_id          uuid not null,
  menu_item_id      uuid references public.menu_items (id) on delete set null,
  name              text not null,                        -- snapshot: survives menu edits
  unit_price_minor  bigint not null check (unit_price_minor >= 0),
  quantity          smallint not null check (quantity between 1 and 50),
  note              text check (char_length(note) <= 120),
  line_total_minor  bigint not null check (line_total_minor >= 0),
  foreign key (organization_id, order_id) references public.orders (organization_id, id) on delete cascade
);
create index order_items_order_idx on public.order_items (order_id);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.restaurant_tables enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.restaurant_tables, public.orders, public.order_items from anon;

create policy "tables: members read" on public.restaurant_tables
  for select to authenticated using ((select private.is_org_member(organization_id)));
create policy "tables: owners and managers write" on public.restaurant_tables
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])))
  with check ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

-- Orders are read by branch staff; every write goes through the RPCs below.
create policy "orders: branch members read" on public.orders
  for select to authenticated using ((select private.can_access_branch(organization_id, branch_id)));
create policy "order_items: members read" on public.order_items
  for select to authenticated using ((select private.is_org_member(organization_id)));

-- -----------------------------------------------------------------------------
-- Tax helper: rate for a payment method under the restaurant's settings.
-- -----------------------------------------------------------------------------
create or replace function private.tax_rate_for(p_org public.organizations, p_method public.payment_method)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_org.tax_authority = 'none' then 0
    when p_method is null or p_method = 'cash' then p_org.tax_rate_cash_bps
    else p_org.tax_rate_card_bps
  end;
$$;

-- Recomputes service charge, tax and total of an order (amounts in minor units, rounded half up).
create or replace function private.price_order(p_order uuid, p_method public.payment_method)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_org   public.organizations;
  v_sub   bigint;
  v_svc   bigint;
  v_rate  int;
  v_tax   bigint;
begin
  select * into v_order from public.orders where id = p_order;
  select * into v_org from public.organizations where id = v_order.organization_id;
  select coalesce(sum(line_total_minor), 0) into v_sub from public.order_items where order_id = p_order;
  v_svc  := round(v_sub * v_org.service_charge_bps / 10000.0);
  v_rate := private.tax_rate_for(v_org, p_method);
  v_tax  := round((v_sub + v_svc) * v_rate / 10000.0);
  update public.orders set
    subtotal_minor = v_sub, service_minor = v_svc, tax_rate_bps = v_rate, tax_minor = v_tax,
    total_minor = v_sub + v_svc + v_tax
  where id = p_order;
end;
$$;
revoke all on function private.tax_rate_for, private.price_order from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Guest RPCs (service role only, called by our server after phone OTP)
-- -----------------------------------------------------------------------------

-- Public menu of a branch's restaurant: active categories, items with prices.
create or replace function public.guest_menu(p_branch_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (select organization_id from public.branches where public_code = p_branch_code and is_active)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'description', c.description,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', i.id, 'name', i.name, 'description', i.description, 'price_minor', i.price_minor,
          'image_path', i.image_path, 'tags', i.tags, 'is_available', i.is_available, 'is_featured', i.is_featured)
          order by i.is_featured desc, i.sort_order, i.created_at)
        from public.menu_items i where i.category_id = c.id
      ), '[]'::jsonb))
      order by c.sort_order, c.created_at), '[]'::jsonb)
  from public.menu_categories c, b
  where c.organization_id = b.organization_id and c.is_active;
$$;

-- Resolves a table QR to its label (null when the code doesn't belong to the branch).
create or replace function public.guest_table(p_branch_code text, p_table_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', t.id, 'label', t.label)
  from public.restaurant_tables t
  join public.branches b on b.id = t.branch_id
  where b.public_code = p_branch_code and b.is_active and t.public_code = p_table_code and t.is_active;
$$;

/*
 * Places an order from the table QR. p_items: [{ "id": menu_item_id, "qty": n, "note": "..." }].
 * Validates everything server-side: the restaurant takes orders and is paid,
 * items belong to it and are available, quantities and order rate are sane.
 */
create or replace function public.guest_place_order(
  p_branch_code text,
  p_table_code text,
  p_diner uuid,
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branch   public.branches;
  v_org      public.organizations;
  v_plan     public.plan_tier;
  v_table    public.restaurant_tables;
  v_customer uuid;
  v_order    uuid;
  v_number   bigint;
  v_item     jsonb;
  v_menu     public.menu_items;
  v_qty      int;
  v_lines    int := 0;
  v_result   public.orders;
begin
  select * into v_branch from public.branches where public_code = p_branch_code and is_active;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002', hint = 'branch_not_found';
  end if;
  select * into v_org from public.organizations where id = v_branch.organization_id for update;
  select plan into v_plan from public.subscriptions where organization_id = v_org.id;
  if v_org.status <> 'active' or not v_org.ordering_enabled or v_plan is distinct from 'pro' then
    raise exception 'Ordering is not available' using errcode = 'P0001', hint = 'ordering_disabled';
  end if;

  select * into v_table from public.restaurant_tables
    where branch_id = v_branch.id and public_code = p_table_code and is_active;
  if not found then
    raise exception 'Table not found' using errcode = 'P0002', hint = 'table_not_found';
  end if;

  if not exists (select 1 from public.diners where id = p_diner) then
    raise exception 'Diner not found' using errcode = 'P0002';
  end if;

  -- Abuse guard: at most 6 orders per guest per 30 minutes.
  if (select count(*) from public.orders where diner_id = p_diner and created_at > now() - interval '30 minutes') >= 6 then
    raise exception 'Too many orders' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Invalid items' using errcode = '22023', hint = 'invalid_items';
  end if;

  select id into v_customer from public.customers where organization_id = v_org.id and diner_id = p_diner;

  v_number := v_org.order_seq + 1;
  update public.organizations set order_seq = v_number where id = v_org.id;

  insert into public.orders (organization_id, branch_id, table_id, customer_id, diner_id, number, note, subtotal_minor, total_minor)
  values (v_org.id, v_branch.id, v_table.id, v_customer, p_diner, v_number, nullif(left(trim(p_note), 300), ''), 0, 0)
  returning id into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_item ->> 'qty')::int;
    exception when others then
      raise exception 'Invalid quantity' using errcode = '22023', hint = 'invalid_items';
    end;
    if v_qty is null or v_qty < 1 or v_qty > 20 then
      raise exception 'Invalid quantity' using errcode = '22023', hint = 'invalid_items';
    end if;

    select * into v_menu from public.menu_items i
      where i.id = (v_item ->> 'id')::uuid and i.organization_id = v_org.id and i.is_available
        and exists (select 1 from public.menu_categories c where c.id = i.category_id and c.is_active);
    if not found then
      raise exception 'Item unavailable' using errcode = 'P0001', hint = 'item_unavailable';
    end if;

    insert into public.order_items (organization_id, order_id, menu_item_id, name, unit_price_minor, quantity, note, line_total_minor)
    values (v_org.id, v_order, v_menu.id, v_menu.name, v_menu.price_minor, v_qty,
            nullif(left(trim(v_item ->> 'note'), 120), ''), v_menu.price_minor * v_qty);
    v_lines := v_lines + 1;
  end loop;

  perform private.price_order(v_order, null);
  select * into v_result from public.orders where id = v_order;

  insert into public.audit_logs (organization_id, actor_type, action, entity_type, entity_id, metadata)
  values (v_org.id, 'diner', 'order.placed', 'order', v_order::text,
          jsonb_build_object('table', v_table.label, 'lines', v_lines, 'total_minor', v_result.total_minor));

  return jsonb_build_object('id', v_order, 'number', v_number, 'total_minor', v_result.total_minor);
end;
$$;

-- The guest's orders at this branch in the last 12 hours (their own only).
create or replace function public.guest_orders(p_branch_code text, p_diner uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'number', o.number, 'status', o.status, 'table', t.label,
      'subtotal_minor', o.subtotal_minor, 'service_minor', o.service_minor, 'tax_minor', o.tax_minor,
      'total_minor', o.total_minor, 'invoice_no', o.invoice_no, 'created_at', o.created_at,
      'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'quantity', oi.quantity, 'line_total_minor', oi.line_total_minor) order by oi.name)
                from public.order_items oi where oi.order_id = o.id))
      order by o.created_at desc), '[]'::jsonb)
  from public.orders o
  join public.branches b on b.id = o.branch_id
  left join public.restaurant_tables t on t.id = o.table_id
  where b.public_code = p_branch_code and o.diner_id = p_diner and o.created_at > now() - interval '12 hours';
$$;

revoke all on function public.guest_menu, public.guest_table, public.guest_place_order, public.guest_orders from public, anon, authenticated;
grant execute on function public.guest_menu, public.guest_table, public.guest_place_order, public.guest_orders to service_role;

-- -----------------------------------------------------------------------------
-- Staff RPCs
-- -----------------------------------------------------------------------------

/* Moves an order along the kitchen flow (placed → accepted → ready → served) or cancels it. */
create or replace function public.staff_set_order_status(p_order uuid, p_status public.order_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
begin
  select * into v from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if not private.can_access_branch(v.organization_id, v.branch_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v.status in ('closed', 'cancelled') then
    raise exception 'Order is finished' using errcode = 'P0001', hint = 'order_finished';
  end if;
  if p_status = 'closed' then
    raise exception 'Use staff_close_order' using errcode = '22023';
  end if;
  if p_status = 'cancelled' and char_length(coalesce(trim(p_reason), '')) < 3 then
    raise exception 'A reason is required' using errcode = '22023', hint = 'reason_required';
  end if;

  update public.orders set status = p_status, status_changed_at = now(),
    cancel_reason = case when p_status = 'cancelled' then trim(p_reason) else cancel_reason end
  where id = p_order;

  perform private.write_audit(v.organization_id, 'order.' || p_status::text, 'order', p_order::text,
    jsonb_build_object('status', v.status), jsonb_build_object('status', p_status, 'reason', p_reason));
end;
$$;

/*
 * Takes payment: applies the tax rate for the payment method, issues the next
 * invoice number, and (when the guest is a loyalty member) records the visit
 * so the stamp is earned without a separate check-in code.
 */
create or replace function public.staff_close_order(p_order uuid, p_method public.payment_method, p_stamp boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.orders;
  v_org   public.organizations;
  v_seq   bigint;
  v_inv   text;
  v_visit jsonb;
begin
  select * into v from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if not private.can_access_branch(v.organization_id, v.branch_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v.status in ('closed', 'cancelled') then
    raise exception 'Order is finished' using errcode = 'P0001', hint = 'order_finished';
  end if;

  perform private.price_order(p_order, p_method);

  -- Gapless, per-restaurant invoice numbers (row lock on the organization).
  select * into v_org from public.organizations where id = v.organization_id for update;
  v_seq := v_org.invoice_seq + 1;
  update public.organizations set invoice_seq = v_seq where id = v_org.id;
  v_inv := v_org.invoice_prefix || '-' || lpad(v_seq::text, 6, '0');

  update public.orders set status = 'closed', status_changed_at = now(), payment_method = p_method,
    invoice_no = v_inv, closed_at = now(), closed_by = (select auth.uid())
  where id = p_order
  returning * into v;

  if p_stamp and v.customer_id is not null and exists (
    select 1 from public.loyalty_programs where organization_id = v.organization_id and is_current
  ) then
    v_visit := private.record_visit(v.organization_id, v.branch_id, v.customer_id, v.subtotal_minor);
    update public.orders set visit_id = (v_visit ->> 'visit_id')::uuid where id = p_order;
  end if;

  perform private.write_audit(v.organization_id, 'order.closed', 'order', p_order::text, null,
    jsonb_build_object('invoice_no', v_inv, 'payment_method', p_method, 'total_minor', v.total_minor));

  return jsonb_build_object('invoice_no', v_inv, 'total_minor', v.total_minor, 'tax_minor', v.tax_minor, 'visit', v_visit);
end;
$$;

revoke all on function public.staff_set_order_status, public.staff_close_order from public, anon;
grant execute on function public.staff_set_order_status, public.staff_close_order to authenticated;
