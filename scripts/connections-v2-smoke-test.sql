-- OPTIONAL verification, NOT a migration. Run separately after migration.
-- Creates throwaway event and people inside a transaction, then always rolls back on success.
-- On failure, execute ROLLBACK if SQL Editor reports an open transaction.
begin;
do $$
declare
  e uuid; a uuid; b uuid; c uuid; q uuid; q2 uuid; owner_id uuid;
  n int;
begin
  select admin_user_id into owner_id from public.events limit 1;
  if owner_id is null then raise exception 'Create real event before running smoke test'; end if;
  insert into public.events(name,admin_user_id) values('Connections 2.0 temporary smoke test',owner_id) returning id into e;
  insert into public.participants(event_id,display_name) values(e,'Smoke A') returning id into a;
  insert into public.participants(event_id,display_name) values(e,'Smoke B') returning id into b;
  insert into public.participants(event_id,display_name) values(e,'Smoke C') returning id into c;
  insert into public.connection_rounds(event_id,round_no,title,status)
    select e,i,'Round '||i,case when i=1 then 'open' else 'scheduled' end from generate_series(1,5) i;
  perform public.santa_connection_add(e,1,'Smoke tie');
  select id into q from public.connection_questions where event_id=e;
  perform public.santa_connection_add(e,1,'Smoke winner');
  select id into q2 from public.connection_questions where event_id=e and prompt='Smoke winner';
  perform public.santa_connection_submit(e,a,jsonb_build_object(q,b,q2,b));
  perform public.santa_connection_submit(e,b,jsonb_build_object(q,a));
  perform public.santa_connection_submit(e,c,jsonb_build_object(q2,b));
  begin
    perform public.santa_connection_submit(e,a,jsonb_build_object(q,a));
    raise exception 'SMOKE FAILURE: accepted self vote';
  exception when others then
    if sqlerrm <> 'Choose another participant in this event' then raise; end if;
  end;
  perform public.santa_connection_round(e,1,'close');
  begin
    perform public.santa_connection_submit(e,a,jsonb_build_object(q,c));
    raise exception 'SMOKE FAILURE: accepted locked vote';
  exception when others then
    if sqlerrm not like 'This question is not open%' then raise; end if;
  end;
  perform public.santa_connection_round(e,1,'open');
  perform public.santa_connection_round(e,1,'close');
  perform public.santa_connection_round(e,1,'reveal');
  if not exists(select 1 from public.connection_questions where id=q and revealed_at is not null and correct_participant_id is null) then raise exception 'SMOKE FAILURE: tie not sealed'; end if;
  if not exists(select 1 from public.connection_questions where id=q2 and revealed_at is not null and correct_participant_id=b) then raise exception 'SMOKE FAILURE: wrong winner'; end if;
  select count(*) into n from public.connection_answers where event_id=e;
  if n<>4 then raise exception 'SMOKE FAILURE: vote count changed'; end if;
  begin
    perform public.santa_connection_release(e,'reports.release');
    raise exception 'SMOKE FAILURE: reports released early';
  exception when others then
    if sqlerrm <> 'Release prerequisites not met' then raise; end if;
  end;
  for n in 2..5 loop
    perform public.santa_connection_round(e,n,'open');
    perform public.santa_connection_round(e,n,'close');
    perform public.santa_connection_round(e,n,'reveal');
  end loop;
  perform public.santa_connection_release(e,'reports.release');
  perform public.santa_connection_capsule(e,a,1,'Private test',false,false);
  perform public.santa_connection_capsule(e,b,1,'Shared test',true,false);
  perform public.santa_connection_release(e,'capsule.close');
  begin
    perform public.santa_connection_capsule(e,a,2,'Too late',true,false);
    raise exception 'SMOKE FAILURE: saved locked capsule';
  exception when others then
    if sqlerrm <> 'The time capsule is locked' then raise; end if;
  end;
  perform public.santa_connection_release(e,'capsule.release');
  perform public.santa_connection_capsule(e,b,1,'',false,true);
  if exists(select 1 from public.connection_capsule where event_id=e and share_allowed) then raise exception 'SMOKE FAILURE: consent withdrawal failed'; end if;
  perform public.santa_connection_release(e,'finale.release');
  if not exists(select 1 from public.events where id=e and connections_finale_released) then raise exception 'SMOKE FAILURE: finale not released'; end if;
  if has_table_privilege('anon','public.connection_capsule','SELECT') or has_table_privilege('authenticated','public.connection_capsule','SELECT') or has_function_privilege('authenticated','public.santa_connection_round(uuid,integer,text)','EXECUTE') then raise exception 'SMOKE FAILURE: browser-role access'; end if;
  raise notice 'PASS: locked votes, tie/no-winner, majority, report gates, capsule lock, consent withdrawal, finale, and browser-role privacy.';
end $$;
rollback;
