-- Santa OS 2000 — Archive Edition. Run in the existing event's Supabase SQL Editor.
-- Additive, transactional migration. No event, participant, assignment or message data is reset.
begin;

alter table public.participants add column if not exists ledger_hint text not null default '';

create table if not exists public.ledger_saves (
  event_id uuid not null,
  participant_id uuid not null,
  revision integer not null check (revision > 0),
  save jsonb not null check (jsonb_typeof(save) = 'object'),
  verified_count integer not null default 0 check (verified_count between 0 and 36),
  updated_at timestamptz not null default now(),
  primary key (event_id,participant_id),
  foreign key (event_id, participant_id) references public.participants(event_id,id) on delete cascade
);
alter table public.ledger_saves enable row level security;
revoke all on public.ledger_saves from public, anon, authenticated;
grant select, insert, update, delete on public.ledger_saves to service_role;

-- Each save updates only if the revision read by the client still matches.
-- Conflict response contains the participant's own saved research; it never publishes it.
create or replace function public.santa_store_ledger(
  p_event uuid, p_person uuid, p_revision integer, p_save jsonb, p_verified_count integer
) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp
as $$
declare
  v_row public.ledger_saves%rowtype;
begin
  if p_revision is null or p_revision < 0 or p_verified_count is null or p_verified_count not between 0 and 36
      or p_save is null or jsonb_typeof(p_save) <> 'object' or octet_length(p_save::text)>1048576 then
    raise exception 'Invalid research save';
  end if;
  if p_revision = 0 then
    insert into public.ledger_saves(event_id, participant_id, revision, save, verified_count)
    values (p_event, p_person, 1, p_save, p_verified_count)
    on conflict (event_id, participant_id) do nothing
    returning * into v_row;
  else
    update public.ledger_saves
    set revision=revision+1, save=p_save, verified_count=p_verified_count, updated_at=now()
    where event_id=p_event and participant_id=p_person and revision=p_revision
    returning * into v_row;
  end if;
  if found then
    return jsonb_build_object('ok',true,'revision',v_row.revision,'updated_at',v_row.updated_at);
  end if;
  select * into v_row from public.ledger_saves where event_id=p_event and participant_id=p_person;
  return jsonb_build_object('ok',false,'revision',coalesce(v_row.revision,0),'save',v_row.save,'updated_at',v_row.updated_at);
end;
$$;
revoke all on function public.santa_store_ledger(uuid,uuid,integer,jsonb,integer) from public, anon, authenticated;
grant execute on function public.santa_store_ledger(uuid,uuid,integer,jsonb,integer) to service_role;

-- Keep the pre-existing private letter readership table, with reader display names.
create table if not exists public.aaditri_readers (
  event_id uuid not null,
  participant_id uuid not null,
  reader_name text,
  first_opened_at timestamptz not null default now(),
  primary key (event_id,participant_id),
  foreign key (event_id,participant_id) references public.participants(event_id,id) on delete cascade
);
alter table public.aaditri_readers add column if not exists reader_name text;
update public.aaditri_readers as r set reader_name=p.display_name
from public.participants as p
where p.id=r.participant_id and p.event_id=r.event_id and r.reader_name is null;
alter table public.aaditri_readers enable row level security;
revoke all on public.aaditri_readers from public, anon, authenticated;
grant select, insert, update, delete on public.aaditri_readers to service_role;
commit;

-- To inspect cloud progress without exposing notes or answer data:
-- select p.display_name, s.verified_count, s.revision, s.updated_at
-- from public.ledger_saves s join public.participants p
-- on p.id=s.participant_id and p.event_id=s.event_id
-- order by s.updated_at desc;
