-- BIGUER · 003 RPCs. Every business rule that touches money or status lives here.

create or replace function private.status_rank(s public.order_status) returns int
language sql immutable set search_path = '' as $$
  select case s when 'new' then 0 when 'confirmed' then 1 when 'preparing' then 2 when 'cooking' then 3
                when 'ready' then 4 when 'out_for_delivery' then 5 when 'delivered' then 6 else 99 end $$;

create or replace function private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := 'BG-';
    for i in 1..5 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.orders where code = c);
  end loop;
  return c;
end $$;

create or replace function private.store_open_at(s public.stores, at_local timestamp) returns boolean
language sql stable set search_path = '' as $$
  select extract(dow from at_local)::int = any (s.open_days)
     and at_local::time >= s.open_time and at_local::time < s.close_time $$;

-- ---------- place_order ----------
create or replace function public.place_order(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tz constant text := 'America/La_Paz';
  me public.staff := private.my_staff();
  is_staff boolean := me.user_id is not null;
  existing public.orders;
  st public.stores;
  v_channel public.order_channel;
  v_service public.service_type;
  v_phone text;
  v_name text := nullif(trim(payload ->> 'customer_name'), '');
  v_addr text := nullif(trim(payload ->> 'address'), '');
  v_lat double precision := nullif(payload ->> 'lat', '')::double precision;
  v_lng double precision := nullif(payload ->> 'lng', '')::double precision;
  v_sched timestamptz;
  v_local timestamp := (now() at time zone tz);
  v_day date := (now() at time zone tz)::date;
  it jsonb; mi public.menu_items; v_qty int;
  v_sub numeric(10,2) := 0; v_lines int := 0; v_mains int := 0; v_combos int := 0;
  v_cust uuid; v_no int; v_order public.orders; v_code text;
  v_items jsonb := '[]'::jsonb;
begin
  -- 1. idempotency
  select * into existing from public.orders where client_ref = payload ->> 'client_ref';
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'code', existing.code, 'order_no', existing.order_no, 'tracking_token', existing.tracking_token,
      'subtotal', existing.subtotal, 'delivery_fee', existing.delivery_fee, 'total', existing.total, 'status', existing.status, 'store', existing.store_id);
  end if;
  if coalesce(payload ->> 'client_ref', '') = '' or length(payload ->> 'client_ref') > 200 then raise exception using message = 'missing_client_ref'; end if;

  -- 2. caller and channel
  v_channel := coalesce(nullif(payload ->> 'channel', ''), 'web')::public.order_channel;
  if not is_staff and v_channel not in ('web', 'bigia') then raise exception using message = 'channel_not_allowed'; end if;

  -- 3. store and service
  select * into st from public.stores where (id = payload ->> 'store' or lower(name) = lower(payload ->> 'store')) and active;
  if not found then raise exception using message = 'unknown_store'; end if;
  if is_staff and not me.role in ('owner', 'admin') and me.store_id <> st.id then raise exception using message = 'not_your_store'; end if;
  v_service := coalesce(nullif(payload ->> 'service', ''), 'pickup')::public.service_type;
  if not is_staff then
    if st.is_paused and (st.paused_until is null or st.paused_until > now()) then raise exception using message = 'store_paused'; end if;
    if v_service = 'delivery' and not st.accepts_delivery then raise exception using message = 'delivery_unavailable'; end if;
    if v_service = 'pickup' and not st.accepts_pickup then raise exception using message = 'pickup_unavailable'; end if;
    if v_service = 'dine_in' then raise exception using message = 'channel_not_allowed'; end if;
  end if;

  -- 4. customer data
  v_phone := public.normalize_phone(payload ->> 'customer_phone');
  if not is_staff and v_phone is null then raise exception using message = 'invalid_phone'; end if;
  if v_name is null then raise exception using message = 'missing_name'; end if;
  if v_service = 'delivery' and v_addr is null and (v_lat is null or v_lng is null) then raise exception using message = 'missing_address'; end if;

  -- 5. schedule: HH:MM today (local) or ISO timestamp
  if coalesce(payload ->> 'scheduled_for', '') ~ '^\d{1,2}:\d{2}$' then
    v_sched := ((v_day::text || ' ' || (payload ->> 'scheduled_for'))::timestamp at time zone tz);
  elsif coalesce(payload ->> 'scheduled_for', '') <> '' then
    v_sched := (payload ->> 'scheduled_for')::timestamptz;
  end if;
  if not is_staff then
    if not private.store_open_at(st, coalesce(v_sched at time zone tz, v_local)) then raise exception using message = 'store_closed'; end if;
  end if;

  -- 6. anti-abuse
  if not is_staff then
    if (select count(*) from public.orders where customer_phone = v_phone and created_at > now() - interval '10 minutes' and created_by is null) >= 5 then
      raise exception using message = 'rate_limited';
    end if;
    if exists (select 1 from public.customers where phone = v_phone and blocked) then raise exception using message = 'customer_blocked'; end if;
  end if;

  -- 7. items, priced from menu_items only
  if jsonb_typeof(payload -> 'items') <> 'array' or jsonb_array_length(payload -> 'items') = 0 then raise exception using message = 'empty_order'; end if;
  if jsonb_array_length(payload -> 'items') > 30 then raise exception using message = 'too_many_lines'; end if;
  for it in select * from jsonb_array_elements(payload -> 'items') loop
    select * into mi from public.menu_items where id = it ->> 'id' and active;
    if not found then raise exception using message = 'unknown_item:' || coalesce(it ->> 'id', '?'); end if;
    if exists (select 1 from public.store_item_availability a where a.store_id = st.id and a.item_id = mi.id and not a.available) then
      raise exception using message = 'sold_out:' || mi.name;
    end if;
    v_qty := greatest(1, least(50, coalesce((it ->> 'qty')::int, 1)));
    v_sub := v_sub + mi.price * v_qty;
    if mi.kind = 'main' then v_mains := v_mains + v_qty; end if;
    if mi.kind = 'combo' then v_combos := v_combos + v_qty; end if;
    v_items := v_items || jsonb_build_object('id', mi.id, 'name', mi.name, 'unit_price', mi.price, 'qty', v_qty, 'line_total', mi.price * v_qty, 'notes', it ->> 'notes');
  end loop;
  if v_combos > v_mains then raise exception using message = 'combo_needs_biguer'; end if;

  -- 8. customer + address
  if v_phone is not null then
    insert into public.customers (phone, name, preferred_store, nit_ci, razon_social)
    values (v_phone, v_name, st.id, nullif(payload ->> 'invoice_nit', ''), nullif(payload ->> 'invoice_name', ''))
    on conflict (phone) do update set name = coalesce(excluded.name, public.customers.name), preferred_store = excluded.preferred_store,
      nit_ci = coalesce(excluded.nit_ci, public.customers.nit_ci), razon_social = coalesce(excluded.razon_social, public.customers.razon_social)
    returning id into v_cust;
    if v_service = 'delivery' and v_addr is not null then
      insert into public.customer_addresses (customer_id, address, reference, lat, lng)
      values (v_cust, v_addr, nullif(payload ->> 'reference', ''), v_lat, v_lng)
      on conflict (customer_id, address) do update set reference = excluded.reference, lat = coalesce(excluded.lat, public.customer_addresses.lat),
        lng = coalesce(excluded.lng, public.customer_addresses.lng), last_used_at = now();
    end if;
  end if;

  -- 9–10. order number, insert
  insert into public.store_daily_counters (store_id, day, last_no) values (st.id, v_day, 1)
  on conflict (store_id, day) do update set last_no = public.store_daily_counters.last_no + 1 returning last_no into v_no;
  v_code := private.new_code();
  insert into public.orders (code, client_ref, store_id, customer_id, channel, service, scheduled_for, customer_name, customer_phone,
    address, reference, lat, lng, notes, subtotal, delivery_fee, payment_method, created_by, order_no, business_day, possible_duplicate, invoice_nit, invoice_name)
  values (v_code, payload ->> 'client_ref', st.id, v_cust, v_channel, v_service, v_sched, v_name, v_phone,
    v_addr, nullif(payload ->> 'reference', ''), v_lat, v_lng, left(nullif(payload ->> 'notes', ''), 500), v_sub,
    case when v_service = 'delivery' then coalesce(st.delivery_fee, 0) else 0 end,
    case when is_staff then nullif(payload ->> 'payment_method', '')::public.payment_method end,
    me.user_id, v_no, v_day,
    exists (select 1 from public.orders o where o.customer_phone = v_phone and o.store_id = st.id and o.subtotal = v_sub and o.created_at > now() - interval '3 minutes'),
    nullif(payload ->> 'invoice_nit', ''), nullif(payload ->> 'invoice_name', ''))
  returning * into v_order;
  insert into public.order_items (order_id, item_id, name, unit_price, qty, line_total, notes)
  select v_order.id, x ->> 'id', x ->> 'name', (x ->> 'unit_price')::numeric, (x ->> 'qty')::int, (x ->> 'line_total')::numeric, x ->> 'notes'
  from jsonb_array_elements(v_items) x;
  insert into public.order_events (order_id, status, actor, note) values (v_order.id, 'new', me.user_id, v_channel::text);

  return jsonb_build_object('ok', true, 'code', v_order.code, 'order_no', v_order.order_no, 'tracking_token', v_order.tracking_token,
    'subtotal', v_order.subtotal, 'delivery_fee', v_order.delivery_fee, 'total', v_order.total, 'status', v_order.status,
    'store', st.name, 'store_whatsapp', st.whatsapp, 'items', (select jsonb_agg(jsonb_build_object('name', x ->> 'name', 'qty', (x ->> 'qty')::int, 'line_total', (x ->> 'line_total')::numeric)) from jsonb_array_elements(v_items) x));
end $$;

-- ---------- track_order (public, no personal data) ----------
create or replace function public.track_order(token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', o.code, 'order_no', o.order_no, 'status', o.status, 'service', o.service,
    'first_name', split_part(o.customer_name, ' ', 1), 'created_at', o.created_at, 'scheduled_for', o.scheduled_for,
    'total', o.total, 'delivery_fee', o.delivery_fee,
    'cancel_reason', (select label from public.cancel_reasons where code = o.cancel_reason),
    'store', jsonb_build_object('name', s.name, 'whatsapp', s.whatsapp, 'prep_minutes', s.prep_minutes),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty) order by i.id), '[]') from public.order_items i where i.order_id = o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'at', e.created_at) order by e.created_at), '[]') from public.order_events e where e.order_id = o.id))
  from public.orders o join public.stores s on s.id = o.store_id
  where o.tracking_token = token $$;

-- ---------- set_order_status (staff) ----------
create or replace function public.set_order_status(p_order uuid, p_status public.order_status, p_note text default null, p_cancel_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); o public.orders; mgr boolean; cr public.cancel_reasons;
begin
  if me.user_id is null then raise exception using message = 'not_staff'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception using message = 'not_found'; end if;
  if not (me.role in ('owner', 'admin') or me.store_id = o.store_id) then raise exception using message = 'not_your_store'; end if;
  mgr := me.role in ('owner', 'admin', 'manager');
  if o.status = p_status then return jsonb_build_object('ok', true, 'status', o.status); end if;
  if o.status in ('delivered', 'cancelled') and not mgr then raise exception using message = 'closed_needs_manager'; end if;
  if me.role = 'kitchen' and p_status not in ('confirmed', 'preparing', 'cooking', 'ready') then raise exception using message = 'role_not_allowed'; end if;
  if me.role = 'rider' and p_status not in ('out_for_delivery', 'delivered') then raise exception using message = 'role_not_allowed'; end if;
  if p_status = 'out_for_delivery' and o.service <> 'delivery' then raise exception using message = 'not_delivery'; end if;
  if p_status = 'cancelled' then
    select * into cr from public.cancel_reasons where code = p_cancel_reason;
    if not found then raise exception using message = 'cancel_reason_required'; end if;
    if cr.needs_note and coalesce(trim(p_note), '') = '' then raise exception using message = 'cancel_note_required'; end if;
    if private.status_rank(o.status) >= private.status_rank('preparing') and not mgr then raise exception using message = 'cancel_needs_manager'; end if;
  elsif o.status not in ('delivered', 'cancelled') and private.status_rank(p_status) < private.status_rank(o.status) and not mgr then
    raise exception using message = 'recall_needs_manager';
  end if;
  update public.orders set
    status = p_status,
    cancel_reason = case when p_status = 'cancelled' then p_cancel_reason else cancel_reason end,
    confirmed_at = case when p_status = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
    started_at = case when p_status = 'preparing' then coalesce(started_at, now()) else started_at end,
    cooking_at = case when p_status = 'cooking' then coalesce(cooking_at, now()) else cooking_at end,
    ready_at = case when p_status = 'ready' then coalesce(ready_at, now()) else ready_at end,
    dispatched_at = case when p_status = 'out_for_delivery' then coalesce(dispatched_at, now()) else dispatched_at end,
    delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
    cancelled_at = case when p_status = 'cancelled' then coalesce(cancelled_at, now()) else cancelled_at end,
    rider_id = case when me.role = 'rider' and p_status = 'out_for_delivery' then me.user_id else rider_id end
  where id = p_order;
  insert into public.order_events (order_id, status, note, actor) values (p_order, p_status, nullif(trim(p_note), ''), me.user_id);
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

-- ---------- staff administration ----------
create or replace function public.admin_create_staff(p_email text, p_password text, p_full_name text, p_role public.staff_role, p_store text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); uid uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if me.role is null or me.role not in ('owner', 'admin') then raise exception using message = 'not_allowed'; end if;
  if p_role = 'owner' and me.role <> 'owner' then raise exception using message = 'only_owner'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception using message = 'weak_password'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception using message = 'invalid_email'; end if;
  if exists (select 1 from auth.users where email = em) then raise exception using message = 'email_exists'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_full_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  insert into public.staff (user_id, full_name, email, phone, role, store_id) values (uid, p_full_name, em, p_phone, p_role, case when p_role in ('owner', 'admin') then p_store else p_store end);
  return uid;
end $$;

create or replace function public.admin_update_staff(p_user uuid, p_role public.staff_role, p_store text, p_active boolean, p_full_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); t public.staff;
begin
  if me.role is null or me.role not in ('owner', 'admin') then raise exception using message = 'not_allowed'; end if;
  select * into t from public.staff where user_id = p_user;
  if not found then raise exception using message = 'not_found'; end if;
  if (t.role = 'owner' or p_role = 'owner') and me.role <> 'owner' then raise exception using message = 'only_owner'; end if;
  if p_user = me.user_id and (p_role <> me.role or not p_active) then raise exception using message = 'not_yourself'; end if;
  update public.staff set role = p_role, store_id = p_store, active = p_active, full_name = coalesce(nullif(trim(p_full_name), ''), full_name) where user_id = p_user;
end $$;

create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); t public.staff;
begin
  if length(coalesce(p_password, '')) < 8 then raise exception using message = 'weak_password'; end if;
  if p_user <> me.user_id then
    if me.role is null or me.role not in ('owner', 'admin') then raise exception using message = 'not_allowed'; end if;
    select * into t from public.staff where user_id = p_user;
    if t.role = 'owner' and me.role <> 'owner' then raise exception using message = 'only_owner'; end if;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- ---------- reports ----------
create or replace function public.report_summary(p_from date, p_to date, p_store text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); v_store text := p_store; r jsonb;
begin
  if me.user_id is null or me.role not in ('owner', 'admin', 'manager', 'cashier') then raise exception using message = 'not_allowed'; end if;
  if me.role not in ('owner', 'admin') then v_store := me.store_id; end if;
  with o as (
    select * from public.orders
    where business_day between p_from and p_to and (v_store is null or store_id = v_store)
  ), ok as (select * from o where status <> 'cancelled')
  select jsonb_build_object(
    'orders', (select count(*) from ok),
    'revenue', (select coalesce(sum(total), 0) from ok),
    'avg_ticket', (select coalesce(round(avg(total), 2), 0) from ok),
    'cancelled', (select count(*) from o where status = 'cancelled'),
    'cancelled_pct', (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where status = 'cancelled') / count(*), 1) end from o),
    'customers', (select count(distinct customer_id) from ok),
    'new_customers', (select count(*) from public.customers c where (c.first_order_at at time zone 'America/La_Paz')::date between p_from and p_to
                       and exists (select 1 from ok where ok.customer_id = c.id)),
    'avg_prep_min', (select round(avg(extract(epoch from ready_at - confirmed_at) / 60)::numeric, 1) from ok where ready_at is not null and confirmed_at is not null),
    'avg_out_min', (select round(avg(extract(epoch from dispatched_at - created_at) / 60)::numeric, 1) from ok where dispatched_at is not null),
    'avg_delivery_min', (select round(avg(extract(epoch from delivered_at - created_at) / 60)::numeric, 1) from ok where delivered_at is not null and service = 'delivery'),
    'late_pct', (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where delivered_at - created_at > interval '45 minutes') / count(*), 1) end from ok where delivered_at is not null),
    'by_day', (select coalesce(jsonb_agg(x order by x.day), '[]') from (select business_day as day, count(*) as orders, sum(total) as revenue from ok group by 1) x),
    'by_hour', (select coalesce(jsonb_agg(x order by x.hour), '[]') from (select extract(hour from created_at at time zone 'America/La_Paz')::int as hour, count(*) as orders from ok group by 1) x),
    'by_store', (select coalesce(jsonb_agg(x), '[]') from (select store_id as store, count(*) as orders, sum(total) as revenue from ok group by 1) x),
    'by_channel', (select coalesce(jsonb_agg(x), '[]') from (select channel, count(*) as orders, sum(total) as revenue from ok group by 1) x),
    'by_service', (select coalesce(jsonb_agg(x), '[]') from (select service, count(*) as orders, sum(total) as revenue from ok group by 1) x),
    'top_items', (select coalesce(jsonb_agg(x), '[]') from (select i.name, sum(i.qty) as qty, sum(i.line_total) as revenue from public.order_items i join ok on ok.id = i.order_id group by 1 order by 2 desc limit 15) x),
    'cancel_reasons', (select coalesce(jsonb_agg(x), '[]') from (select coalesce(c.label, o.cancel_reason) as reason, count(*) as n from o left join public.cancel_reasons c on c.code = o.cancel_reason where o.status = 'cancelled' group by 1 order by 2 desc) x)
  ) into r;
  return r;
end $$;

-- ---------- grants ----------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.place_order(jsonb), public.track_order(uuid), public.normalize_phone(text) to anon, authenticated;
grant execute on function public.set_order_status(uuid, public.order_status, text, text), public.admin_create_staff(text, text, text, public.staff_role, text, text),
  public.admin_update_staff(uuid, public.staff_role, text, boolean, text), public.admin_set_password(uuid, text),
  public.report_summary(date, date, text) to authenticated;
-- RLS policies call these helpers
grant execute on function private.my_staff(), private.is_admin(), private.is_staff(), private.can_store(text), private.has_role(public.staff_role[]) to anon, authenticated;
grant execute on function public.touch_updated_at() to anon, authenticated;
