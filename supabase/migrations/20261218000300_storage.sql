-- Private bucket for uploaded resources (guide 11). Only the server (service role) reads or
-- writes it: browsers upload with one-time signed upload URLs and download with 60-second
-- signed URLs, so no storage policies are granted to anon or authenticated.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('resources', 'resources', false, 20971520,
            array['application/pdf', 'image/png', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
    on conflict (id) do nothing;
  end if;
end $$;
