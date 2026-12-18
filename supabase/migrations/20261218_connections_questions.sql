-- Optional: add Round One questions only to YOUR event. Replace the UUID below once.
with settings as (select 'YOUR_EVENT_UUID'::uuid as event_id),
questions(prompt) as (values
 ('Who is most likely to disappear from the group chat for a month?'),
 ('Who would survive the longest in a zombie apocalypse?'),
 ('Who is most likely to become a millionaire?'),
 ('Who gives relationship advice but never follows their own?'),
 ('Who is most likely to accidentally reveal their Secret Santa identity?'),
 ('Who would make the best detective?'),
 ('Who is most likely to get married first?'),
 ('Who remembers the smallest details about everyone?'),
 ('Who would be the villain in a movie about this group?'),
 ('Who is most likely to have a secret double life?'),
 ('Who would you trust to hide a body in a fictional murder mystery?'),
 ('Who is most likely to organise a reunion ten years from now?'),
 ('Who has the most questionable music taste?'),
 ('Who is most likely to fall in love with a fictional character?'),
 ('Who would you call first if you were in trouble?')
)
insert into public.connection_questions(event_id,prompt,is_active)
select settings.event_id,questions.prompt,true from settings cross join questions
where not exists(select 1 from public.connection_questions q where q.event_id=settings.event_id and q.prompt=questions.prompt);
