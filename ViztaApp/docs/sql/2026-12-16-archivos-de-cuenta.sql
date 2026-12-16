-- Archivos de una cuenta en Storage, para borrarlos al eliminarla.
--
-- Postgres no puede borrar archivos de Storage (solo la fila; el archivo queda
-- en el disco). Por eso la función `eliminar-cuenta` pide aquí la lista y los
-- borra con la API de Storage.
--
--   · digitalstorage/{uid}/…   fotos, audios y documentos de las notas.
--   · post-cuadros/{post}/…    cuadros de los posts que la cuenta analizó.
--
-- Solo la llama el servidor (service_role): devuelve rutas de cualquier cuenta.

create or replace function public.archivos_de_cuenta(uid uuid)
returns table (bucket text, ruta text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where o.bucket_id = 'digitalstorage'
     and split_part(o.name, '/', 1) = uid::text
  union all
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where o.bucket_id = 'post-cuadros'
     and split_part(o.name, '/', 1) in (
       select p.post_id::text from public.post_analisis p where p.user_id = uid
       union
       select c.id::text from public.codex_universe_items c where c.user_id = uid
     );
$$;

revoke all on function public.archivos_de_cuenta(uuid) from public, anon, authenticated;
grant execute on function public.archivos_de_cuenta(uuid) to service_role;
