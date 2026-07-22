create extension if not exists pgcrypto;

create table public.workspaces (
  workspace_id text primary key,
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  schema_version integer not null default 2 check (schema_version > 0),
  revision bigint not null default 0 check (revision >= 0),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.opportunities (
  opportunity_id text not null,
  workspace_id text not null references public.workspaces(workspace_id) on update cascade on delete cascade,
  position integer not null default 0,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, opportunity_id)
);

create table public.opportunity_events (
  event_id text not null,
  workspace_id text not null references public.workspaces(workspace_id) on update cascade on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, event_id)
);

create table public.reminders (
  reminder_id uuid primary key default gen_random_uuid(),
  workspace_id text not null references public.workspaces(workspace_id) on update cascade on delete cascade,
  opportunity_id text,
  remind_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled', 'failed')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, opportunity_id) references public.opportunities(workspace_id, opportunity_id) on update cascade on delete cascade
);

create table public.imports (
  import_id uuid primary key default gen_random_uuid(),
  workspace_id text not null references public.workspaces(workspace_id) on update cascade on delete cascade,
  source_type text not null,
  source_sha256 text not null,
  accepted_rows integer not null default 0 check (accepted_rows >= 0),
  rejected_rows integer not null default 0 check (rejected_rows >= 0),
  created_at timestamptz not null default now()
);

create index opportunities_workspace_position_idx on public.opportunities(workspace_id, position);
create index opportunity_events_workspace_time_idx on public.opportunity_events(workspace_id, occurred_at desc);
create index reminders_pending_time_idx on public.reminders(remind_at) where status = 'pending';

alter table public.workspaces enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_events enable row level security;
alter table public.reminders enable row level security;
alter table public.imports enable row level security;

create policy "Users can manage their workspace"
on public.workspaces for all to authenticated
using ((select auth.uid()) = owner_user_id)
with check ((select auth.uid()) = owner_user_id);

create policy "Users can manage their opportunities"
on public.opportunities for all to authenticated
using (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())))
with check (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())));

create policy "Users can view their events"
on public.opportunity_events for select to authenticated
using (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())));

create policy "Users can append their events"
on public.opportunity_events for insert to authenticated
with check (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())));

create policy "Users can manage their reminders"
on public.reminders for all to authenticated
using (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())))
with check (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())));

create policy "Users can manage their imports"
on public.imports for all to authenticated
using (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())))
with check (workspace_id in (select workspace_id from public.workspaces where owner_user_id = (select auth.uid())));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.workspaces, public.opportunities, public.reminders, public.imports to authenticated;
grant select, insert on public.opportunity_events to authenticated;
revoke all on public.workspaces, public.opportunities, public.opportunity_events, public.reminders, public.imports from anon;

create or replace function public.pull_workspace()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'schemaVersion', w.schema_version,
    'workspaceId', w.workspace_id,
    'revision', w.revision,
    'createdAt', w.created_at,
    'updatedAt', w.updated_at,
    'lastSyncedAt', w.last_synced_at,
    'opportunities', coalesce((
      select jsonb_agg(o.payload order by o.position, o.opportunity_id)
      from public.opportunities o where o.workspace_id = w.workspace_id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(e.payload order by e.occurred_at, e.event_id)
      from public.opportunity_events e where e.workspace_id = w.workspace_id
    ), '[]'::jsonb)
  )
  from public.workspaces w
  where w.owner_user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.push_workspace(p_workspace jsonb, p_expected_revision bigint default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id text := nullif(p_workspace ->> 'workspaceId', '');
  v_actual_revision bigint;
  v_opportunity jsonb;
  v_event jsonb;
  v_position integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if v_workspace_id is null or jsonb_typeof(p_workspace -> 'opportunities') <> 'array' or jsonb_typeof(p_workspace -> 'events') <> 'array' then
    raise exception 'Invalid workspace document';
  end if;

  select revision into v_actual_revision
  from public.workspaces
  where owner_user_id = v_user_id
  for update;

  if v_actual_revision is not null and (p_expected_revision is null or v_actual_revision <> p_expected_revision) then
    return jsonb_build_object('ok', false, 'conflict', true, 'actualRevision', v_actual_revision);
  end if;

  insert into public.workspaces (workspace_id, owner_user_id, schema_version, revision, last_synced_at, created_at, updated_at)
  values (
    v_workspace_id,
    v_user_id,
    coalesce((p_workspace ->> 'schemaVersion')::integer, 2),
    coalesce((p_workspace ->> 'revision')::bigint, 0),
    nullif(p_workspace ->> 'lastSyncedAt', '')::timestamptz,
    coalesce(nullif(p_workspace ->> 'createdAt', '')::timestamptz, now()),
    coalesce(nullif(p_workspace ->> 'updatedAt', '')::timestamptz, now())
  )
  on conflict (owner_user_id) do update set
    workspace_id = excluded.workspace_id,
    schema_version = excluded.schema_version,
    revision = excluded.revision,
    last_synced_at = excluded.last_synced_at,
    updated_at = excluded.updated_at;

  delete from public.opportunities where workspace_id = v_workspace_id;
  for v_opportunity in select value from jsonb_array_elements(p_workspace -> 'opportunities') loop
    if nullif(v_opportunity ->> 'id', '') is null then
      raise exception 'Opportunity id is required';
    end if;
    insert into public.opportunities (opportunity_id, workspace_id, position, payload, updated_at)
    values (
      v_opportunity ->> 'id', v_workspace_id, v_position, v_opportunity,
      coalesce(nullif(v_opportunity ->> 'updatedAt', '')::timestamptz, now())
    );
    v_position := v_position + 1;
  end loop;

  for v_event in select value from jsonb_array_elements(p_workspace -> 'events') loop
    if nullif(v_event ->> 'id', '') is null then
      raise exception 'Event id is required';
    end if;
    insert into public.opportunity_events (event_id, workspace_id, payload, occurred_at)
    values (v_event ->> 'id', v_workspace_id, v_event, coalesce(nullif(v_event ->> 'occurredAt', '')::timestamptz, now()))
    on conflict (workspace_id, event_id) do nothing;
  end loop;

  return jsonb_build_object('ok', true, 'workspace', public.pull_workspace());
end;
$$;

create or replace function public.delete_workspace()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.workspaces where owner_user_id = (select auth.uid());
  return found;
end;
$$;

revoke all on function public.pull_workspace() from public, anon;
revoke all on function public.push_workspace(jsonb, bigint) from public, anon;
revoke all on function public.delete_workspace() from public, anon;
grant execute on function public.pull_workspace() to authenticated;
grant execute on function public.push_workspace(jsonb, bigint) to authenticated;
grant execute on function public.delete_workspace() to authenticated;
