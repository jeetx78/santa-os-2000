-- Upgrade an existing Santa OS database. Does not delete participants or answers.
begin;
alter table public.participants add column if not exists ledger_completed_at timestamptz;
alter table public.participants add column if not exists gift_unlock_override boolean not null default false;
alter table public.participants add column if not exists northstar_fragments text[] not null default '{}';
alter table public.events add column if not exists northstar_enabled boolean not null default true;
alter table public.events add column if not exists northstar_reward text not null default 'You found what remained. Thank you for making this Christmas a memory worth keeping.';
alter table public.events add column if not exists northstar_archive_text text not null default 'The organiser left this record unfinished. Look for the star that guides travellers north.';
alter table public.events add column if not exists northstar_archive_photos text[] not null default '{}';
-- Privileged server-only routines. Row locks serialize answer submission and round reveal.
create or replace function public.santa_connection_submit(p_event uuid, p_person uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare item record; question record;
begin
  if not exists(select 1 from participants where event_id=p_event and id=p_person) then
    raise exception 'Participant not found';
  end if;
  for item in select key,value from jsonb_each_text(p_answers) order by key loop
    if item.value = '' then continue; end if;
    select * into question from connection_questions where id=item.key::uuid and event_id=p_event for update;
    if not found then continue; end if;
    if not question.is_active or question.revealed_at is not null then continue; end if;
    if item.value::uuid=p_person or not exists(select 1 from participants where event_id=p_event and id=item.value::uuid) then
      raise exception 'Choose another participant in this event';
    end if;
    insert into connection_answers(event_id,question_id,participant_id,answer_participant_id)
    values(p_event,question.id,p_person,item.value::uuid)
    on conflict(question_id,participant_id) do update set answer_participant_id=excluded.answer_participant_id;
  end loop;
end $$;
create or replace function public.santa_connection_reveal(p_event uuid,p_question uuid,p_winner uuid,p_majority boolean)
returns uuid language plpgsql security definer set search_path=public as $$
declare chosen uuid; top_count bigint; tied bigint; question record;
begin
  select * into question from connection_questions where id=p_question and event_id=p_event for update;
  if not found then raise exception 'Question not found'; end if;
  if p_majority then
    with tally as (select answer_participant_id,count(*) n from connection_answers where event_id=p_event and question_id=p_question group by 1)
      select max(n) into top_count from tally;
    if top_count is null then raise exception 'No votes yet'; end if;
    select count(*) into tied from (select answer_participant_id from connection_answers where event_id=p_event and question_id=p_question group by 1 having count(*)=top_count) leaders;
    if tied>1 then raise exception 'Tie: choose the winner manually or collect more votes'; end if;
    select answer_participant_id into chosen from connection_answers where event_id=p_event and question_id=p_question group by 1 order by count(*) desc limit 1;
  else chosen:=p_winner;
  end if;
  if chosen is not null and not exists(select 1 from participants where event_id=p_event and id=chosen) then raise exception 'Winner not in event'; end if;
  update connection_questions set correct_participant_id=chosen,revealed_at=case when chosen is null then null else now() end where id=p_question and event_id=p_event;
  return chosen;
end $$;
create or replace function public.santa_northstar_claim(p_event uuid,p_person uuid,p_fragment text)
returns text[] language plpgsql security definer set search_path=public as $$
declare result text[];
begin
  if p_fragment not in ('crash','archive','radio','yearbook','notice','organiser','star') then raise exception 'Unknown fragment'; end if;
  if not exists(select 1 from events where id=p_event and northstar_enabled) then raise exception 'Archive unavailable'; end if;
  update participants set northstar_fragments=case when p_fragment=any(northstar_fragments) then northstar_fragments else array_append(northstar_fragments,p_fragment) end
    where event_id=p_event and id=p_person returning northstar_fragments into result;
  if not found then raise exception 'Participant not found'; end if;
  return result;
end $$;
revoke all on function public.santa_connection_submit(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.santa_connection_reveal(uuid,uuid,uuid,boolean) from public,anon,authenticated;
revoke all on function public.santa_northstar_claim(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.santa_connection_submit(uuid,uuid,jsonb) to service_role;
grant execute on function public.santa_connection_reveal(uuid,uuid,uuid,boolean) to service_role;
grant execute on function public.santa_northstar_claim(uuid,uuid,text) to service_role;
-- Keep the original service-role-only data boundary.
commit;
notify pgrst, 'reload schema';
