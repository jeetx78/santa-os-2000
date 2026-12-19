-- Connections 2.0: additive, transactional and rerunnable for the same event.
-- If this Supabase project contains multiple events, set target_event below.
begin;
create table if not exists public.connection_rounds (
  event_id uuid not null references public.events(id) on delete cascade,
  round_no smallint not null check(round_no between 1 and 5),
  title text not null,
  status text not null default 'scheduled' check(status in ('scheduled','open','closed','revealed')),
  primary key(event_id,round_no)
);
alter table public.connection_questions add column if not exists round_no smallint not null default 1 check(round_no between 1 and 5);
alter table public.connection_questions add column if not exists seed_key text;
alter table public.connection_questions add column if not exists report_label text;
create unique index if not exists connection_seed_unique on public.connection_questions(event_id,seed_key);
alter table public.events add column if not exists connections_capsule_status text not null default 'open' check(connections_capsule_status in ('open','closed','released'));
alter table public.events add column if not exists connections_reports_revealed boolean not null default false;
alter table public.events add column if not exists connections_finale_released boolean not null default false;
create table if not exists public.connection_capsule (
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null,
  prompt_no smallint not null check(prompt_no between 1 and 3),
  answer text not null check(length(answer) between 1 and 2000),
  share_allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(event_id,participant_id,prompt_no),
  foreign key(event_id,participant_id) references public.participants(event_id,id) on delete cascade
);
alter table public.connection_rounds enable row level security;
alter table public.connection_capsule enable row level security;
revoke all on public.connection_rounds, public.connection_capsule from public,anon,authenticated;
grant select,insert,update,delete on public.connection_rounds, public.connection_capsule to service_role;

do $$
declare target_event uuid := null; -- optional: replace null with 'your-event-uuid'::uuid
begin
  if target_event is null then
    if (select count(*) from public.events) <> 1 then
      raise exception 'Set target_event in migration to SANTA_EVENT_ID (exactly one event required for automatic selection).';
    end if;
    select id into target_event from public.events limit 1;
  end if;
  if not exists(select 1 from public.events where id=target_event) then raise exception 'Event not found'; end if;
  insert into public.connection_rounds(event_id,round_no,title,status)
  select target_event,r.n,r.title,case when r.n=1 then 'open' else 'scheduled' end
  from (values (1,'The People We Know'),(2,'The Group Chat'),(3,'Parallel Universes'),(4,'The People Who Show Up'),(5,'See You Next Year')) r(n,title)
  on conflict(event_id,round_no) do nothing;
  -- All existing questions retain their IDs, wording, results and answers.
  insert into public.connection_questions(event_id,round_no,seed_key,prompt,is_active,report_label)
  select target_event,s.n,s.k,s.prompt,false,s.label from (values
    (2,'r2q1','Who could make a two-minute story last an entire evening?','The storyteller'),
    (2,'r2q2','Who would turn a delayed train into a memorable adventure?','The adventure maker'),
    (2,'r2q3','Who would have the best unexpected comeback in the group chat?','The quick wit'),
    (2,'r2q4','Who would curate the soundtrack for a road trip?','The soundtrack curator'),
    (2,'r2q5','Who could turn ordering food for ten people into a sport?',null),
    (3,'r3q1','Who would be the best host of a late-night talk show?','The natural host'),
    (3,'r3q2','Who would make the best detective in a mystery film?','The mystery solver'),
    (3,'r3q3','Who would run the cosiest little bookshop or cafe?','The cosy-place creator'),
    (3,'r3q4','Who would be trusted to choose the next mystery holiday destination?','The explorer'),
    (3,'r3q5','Who would turn an ordinary reunion into a movie scene?','The moment maker'),
    (4,'r4q1','Who makes sure nobody feels left out?','The person who includes everyone'),
    (4,'r4q2','Who would listen without rushing to give advice?','The thoughtful listener'),
    (4,'r4q3','Who can make someone smile on an ordinary bad day?','The day brightener'),
    (4,'r4q4','Who would quietly help make a reunion happen?','The one who shows up'),
    (4,'r4q5','Who makes this group feel like a place you can return to?','The familiar warmth'),
    (5,'r5q1','Who would start a tradition we could keep for years?','The tradition keeper'),
    (5,'r5q2','Who would send a photo from years ago at just the right moment?','The memory keeper'),
    (5,'r5q3','Who would be up for visiting a friend in another city?','The bridge builder'),
    (5,'r5q4','Who would still make time for a call when everyone is busy?','The long-distance friend'),
    (5,'r5q5','Who would bring something unexpectedly meaningful to our next reunion?','The thoughtful surprise')
  ) s(n,k,prompt,label)
  on conflict(event_id,seed_key) do nothing;
end $$;

-- Use the event row as the shared lock for voting, edits and all reveal transitions.
create or replace function public.santa_connection_submit(p_event uuid,p_person uuid,p_answers jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare item record; question record; round_status text;
begin
  perform 1 from events where id=p_event for update;
  if not exists(select 1 from participants where event_id=p_event and id=p_person) then raise exception 'Participant not found'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'Invalid votes'; end if;
  for item in select key,value from jsonb_each_text(p_answers) order by key loop
    if item.value='' then continue; end if;
    select * into question from connection_questions where id=item.key::uuid and event_id=p_event for update;
    if not found then raise exception 'Question not found'; end if;
    select status into round_status from connection_rounds where event_id=p_event and round_no=question.round_no;
    if not question.is_active or question.revealed_at is not null or (round_status is not null and round_status<>'open') then
      -- An unchanged historical ballot is a harmless idempotent retry (legacy UI may send it).
      if exists(select 1 from connection_answers where event_id=p_event and question_id=question.id and participant_id=p_person and answer_participant_id=item.value::uuid) then continue; end if;
      raise exception 'This question is not open for voting. Refresh Connections.';
    end if;
    if item.value::uuid=p_person or not exists(select 1 from participants where event_id=p_event and id=item.value::uuid) then raise exception 'Choose another participant in this event'; end if;
    insert into connection_answers(event_id,question_id,participant_id,answer_participant_id)
      values(p_event,question.id,p_person,item.value::uuid)
      on conflict(question_id,participant_id) do update set answer_participant_id=excluded.answer_participant_id;
  end loop;
end $$;

create or replace function public.santa_connection_reveal(p_event uuid,p_question uuid,p_winner uuid,p_majority boolean)
returns uuid language plpgsql security definer set search_path=public as $$
declare chosen uuid; top_count bigint; tied bigint; question record; round_status text;
begin
  perform 1 from events where id=p_event for update;
  select * into question from connection_questions where id=p_question and event_id=p_event for update;
  if not found then raise exception 'Question not found'; end if;
  select status into round_status from connection_rounds where event_id=p_event and round_no=question.round_no;
  if round_status is not null and round_status<>'closed' then raise exception 'Close the round before revealing individual answers'; end if;
  if p_majority then
    select max(n) into top_count from (select count(*) n from connection_answers where event_id=p_event and question_id=p_question group by answer_participant_id) a;
    if top_count is null then raise exception 'No votes yet'; end if;
    select count(*) into tied from (select answer_participant_id from connection_answers where event_id=p_event and question_id=p_question group by 1 having count(*)=top_count) leaders;
    if tied>1 then raise exception 'Tie: select a winner manually or leave unresolved'; end if;
    select answer_participant_id into chosen from connection_answers where event_id=p_event and question_id=p_question group by 1 order by count(*) desc limit 1;
  else chosen:=p_winner;
  end if;
  if chosen is not null and not exists(select 1 from participants where event_id=p_event and id=chosen) then raise exception 'Winner not in event'; end if;
  update connection_questions set correct_participant_id=chosen,revealed_at=case when chosen is null then null else now() end where id=p_question and event_id=p_event;
  return chosen;
end $$;

create or replace function public.santa_connection_add(p_event uuid,p_round int,p_prompt text)
returns void language plpgsql security definer set search_path=public as $$
declare s text;
begin
  perform 1 from events where id=p_event for update;
  select status into s from connection_rounds where event_id=p_event and round_no=p_round;
  if not found then
    if p_round<>1 or exists(select 1 from connection_rounds where event_id=p_event) then raise exception 'Round not found'; end if;
  elsif s not in ('open','scheduled') then raise exception 'Questions can only be added to scheduled or open rounds'; end if;
  if p_prompt is null or length(btrim(p_prompt)) not between 1 and 300 then raise exception 'Invalid prompt'; end if;
  insert into connection_questions(event_id,round_no,prompt,is_active) values(p_event,p_round,btrim(p_prompt),s is distinct from 'scheduled');
end $$;

create or replace function public.santa_connection_round(p_event uuid,p_round int,p_action text)
returns void language plpgsql security definer set search_path=public as $$
declare s text; question record; chosen uuid; leaders uuid[];
begin
  perform 1 from events where id=p_event for update;
  select status into s from connection_rounds where event_id=p_event and round_no=p_round;
  if not found then raise exception 'Round not found'; end if;
  if p_action='open' and s in ('scheduled','closed') then
    if s='scheduled' then update connection_questions set is_active=true where event_id=p_event and round_no=p_round; end if;
    update connection_rounds set status='open' where event_id=p_event and round_no=p_round;
  elsif p_action='close' and s='open' then
    update connection_rounds set status='closed' where event_id=p_event and round_no=p_round;
  elsif p_action='reveal' and s='closed' then
    for question in select id from connection_questions where event_id=p_event and round_no=p_round and is_active and revealed_at is null loop
      select array_agg(answer_participant_id) into leaders from
        (select answer_participant_id,rank() over(order by count(*) desc) r from connection_answers where event_id=p_event and question_id=question.id group by answer_participant_id) tally where r=1;
      chosen:=case when cardinality(leaders)=1 then leaders[1] else null end;
      update connection_questions set correct_participant_id=chosen,revealed_at=now() where event_id=p_event and id=question.id;
    end loop;
    update connection_rounds set status='revealed' where event_id=p_event and round_no=p_round;
  else raise exception 'Invalid round transition'; end if;
end $$;

create or replace function public.santa_connection_capsule(p_event uuid,p_person uuid,p_prompt int,p_answer text,p_share boolean,p_withdraw boolean)
returns void language plpgsql security definer set search_path=public as $$
declare s text;
begin
  select connections_capsule_status into s from events where id=p_event for update;
  if not exists(select 1 from participants where event_id=p_event and id=p_person) then raise exception 'Participant not found'; end if;
  if p_prompt not between 1 and 3 then raise exception 'Unknown capsule prompt'; end if;
  if p_withdraw is true then
    update connection_capsule set share_allowed=false,updated_at=now() where event_id=p_event and participant_id=p_person and prompt_no=p_prompt;
    return;
  end if;
  if s<>'open' then raise exception 'The time capsule is locked'; end if;
  if p_answer is null or length(btrim(p_answer)) not between 1 and 2000 then raise exception 'Write 1–2000 characters'; end if;
  insert into connection_capsule(event_id,participant_id,prompt_no,answer,share_allowed) values(p_event,p_person,p_prompt,btrim(p_answer),p_share is true)
  on conflict(event_id,participant_id,prompt_no) do update set answer=excluded.answer,share_allowed=excluded.share_allowed,updated_at=now();
end $$;

create or replace function public.santa_connection_release(p_event uuid,p_action text)
returns void language plpgsql security definer set search_path=public as $$
declare e record;
begin
  select * into e from events where id=p_event for update;
  if not found then raise exception 'Event not found'; end if;
  if p_action='capsule.close' and e.connections_capsule_status='open' then
    update events set connections_capsule_status='closed' where id=p_event;
  elsif p_action='capsule.open' and e.connections_capsule_status='closed' then
    update events set connections_capsule_status='open' where id=p_event;
  elsif p_action='capsule.release' and e.connections_capsule_status='closed' then
    update events set connections_capsule_status='released' where id=p_event;
  elsif p_action='reports.release' and (select count(*) from connection_rounds where event_id=p_event and status='revealed')=5 then
    update events set connections_reports_revealed=true where id=p_event;
  elsif p_action='finale.release' and e.connections_reports_revealed and e.connections_capsule_status='released' then
    update events set connections_finale_released=true where id=p_event;
  else raise exception 'Release prerequisites not met'; end if;
end $$;

revoke all on function public.santa_connection_submit(uuid,uuid,jsonb),public.santa_connection_reveal(uuid,uuid,uuid,boolean),public.santa_connection_add(uuid,int,text),public.santa_connection_round(uuid,int,text),public.santa_connection_capsule(uuid,uuid,int,text,boolean,boolean),public.santa_connection_release(uuid,text) from public,anon,authenticated;
grant execute on function public.santa_connection_submit(uuid,uuid,jsonb),public.santa_connection_reveal(uuid,uuid,uuid,boolean),public.santa_connection_add(uuid,int,text),public.santa_connection_round(uuid,int,text),public.santa_connection_capsule(uuid,uuid,int,text,boolean,boolean),public.santa_connection_release(uuid,text) to service_role;
commit;
notify pgrst,'reload schema';
