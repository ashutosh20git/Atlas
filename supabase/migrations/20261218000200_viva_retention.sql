-- Viva answer text is kept for 180 days; scores stay (guide 12, privacy page).
-- Schedule daily on Supabase with pg_cron:
--   select cron.schedule('purge-viva-text', '30 2 * * *', $$select public.purge_old_viva_text()$$);
create function public.purge_old_viva_text()
returns integer
language sql
security definer
set search_path = ''
as $$
  with old as (
    update public.viva_turns t
    set answer = null, follow_up_answer = null
    from public.viva_attempts a
    where a.id = t.attempt_id
      and a.created_at < now() - interval '180 days'
      and (t.answer is not null or t.follow_up_answer is not null)
    returning 1
  )
  select count(*)::int from old;
$$;

revoke execute on function public.purge_old_viva_text() from public, anon, authenticated;
