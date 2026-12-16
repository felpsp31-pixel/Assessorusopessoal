-- Pasta privada para fotos de recibos.
-- Cada usuário só lê e grava dentro da própria pasta: recibos/<id do usuário>/arquivo.jpg

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recibos', 'recibos', false, 10485760,                 -- até 10 MB por foto
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create policy "recibos: ver os seus" on storage.objects
for select to authenticated
using (bucket_id = 'recibos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "recibos: enviar na sua pasta" on storage.objects
for insert to authenticated
with check (bucket_id = 'recibos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "recibos: apagar os seus" on storage.objects
for delete to authenticated
using (bucket_id = 'recibos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Lançamento guarda o caminho da foto que o originou
alter table public.lancamentos add column if not exists recibo_path text;
