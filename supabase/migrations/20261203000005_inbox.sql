-- T5 · Inbox unificado (WhatsApp, Instagram, Messenger).
-- Entrada: solo el webhook con service role (inbox_ingest). Salida: Edge Function meta-send (service role).
-- El staff lee y usa RPC para marcar leído / vincular cliente. Los tokens de Meta NUNCA van en tablas.

create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  channel              text not null check (channel in ('whatsapp', 'instagram', 'messenger')),
  external_id          text not null check (length(btrim(external_id)) between 1 and 100),
  contact_name         text check (length(contact_name) <= 120),
  client_id            uuid references public.clients (id) on delete set null,
  last_message_at      timestamptz,
  last_message_preview text check (length(last_message_preview) <= 200),
  unread_count         integer not null default 0 check (unread_count >= 0),
  created_at           timestamptz not null default now(),
  unique (channel, external_id)
);
create index conversations_recent on public.conversations (last_message_at desc nulls last);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction       text not null check (direction in ('in', 'out')),
  body            text not null check (length(body) between 1 and 4096),
  external_id     text unique check (length(external_id) <= 200),
  status          text not null default 'received' check (status in ('received', 'sent', 'delivered', 'read', 'failed')),
  sent_by         uuid references auth.users (id) on delete set null,
  sent_at         timestamptz not null default now(),
  created_at      timestamptz not null default now()
);
create index messages_conversation on public.messages (conversation_id, sent_at);

create function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.conversations c set
    last_message_at = greatest(coalesce(c.last_message_at, new.sent_at), new.sent_at),
    last_message_preview = case when c.last_message_at is null or new.sent_at >= c.last_message_at
                                then left(new.body, 200) else c.last_message_preview end,
    unread_count = c.unread_count + case when new.direction = 'in' then 1 else 0 end
  where c.id = new.conversation_id;
  return null;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Ingesta del webhook: upsert de conversación + mensaje idempotente por id externo.
create function public.inbox_ingest(
  p_channel text, p_from text, p_name text, p_msg_id text, p_body text, p_sent_at timestamptz
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare conv uuid; msg uuid;
begin
  insert into public.conversations (channel, external_id, contact_name)
  values (p_channel, p_from, nullif(left(btrim(p_name), 120), ''))
  on conflict (channel, external_id) do update
    set contact_name = coalesce(excluded.contact_name, public.conversations.contact_name)
  returning id into conv;

  insert into public.messages (conversation_id, direction, body, external_id, status, sent_at)
  values (conv, 'in', p_body, p_msg_id, 'received', coalesce(p_sent_at, now()))
  on conflict (external_id) do nothing
  returning id into msg;
  return msg;
end $$;
revoke execute on function public.inbox_ingest(text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.inbox_ingest(text, text, text, text, text, timestamptz) to service_role;

create function public.mark_conversation_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  update public.conversations set unread_count = 0 where id = p_conversation;
end $$;

create function public.link_conversation_client(p_conversation uuid, p_client uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  update public.conversations set client_id = p_client where id = p_conversation;
end $$;

revoke execute on function public.mark_conversation_read(uuid), public.link_conversation_client(uuid, uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid), public.link_conversation_client(uuid, uuid) to authenticated;

revoke all on public.conversations, public.messages from anon;
revoke insert, update, delete, truncate on public.conversations, public.messages from authenticated;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
create policy conversations_read on public.conversations for select to authenticated using (public.is_staff());
create policy messages_read on public.messages for select to authenticated using (public.is_staff());

-- Estado de la conexión con Meta (una fila). Solo CEO. Sin tokens: viven en secretos de Edge Functions.
create table public.meta_connection (
  id                  smallint primary key default 1 check (id = 1),
  whatsapp_connected  boolean not null default false,
  instagram_connected boolean not null default false,
  messenger_connected boolean not null default false,
  page_name           text check (length(page_name) <= 120),
  whatsapp_number     text check (length(whatsapp_number) <= 30),
  updated_at          timestamptz not null default now()
);
insert into public.meta_connection (id) values (1);

revoke all on public.meta_connection from anon;
revoke insert, delete, truncate on public.meta_connection from authenticated;
alter table public.meta_connection enable row level security;
create policy meta_connection_read on public.meta_connection for select to authenticated using (public.is_ceo());
create policy meta_connection_update on public.meta_connection for update to authenticated using (public.is_ceo()) with check (public.is_ceo());

alter publication supabase_realtime add table public.conversations, public.messages;
