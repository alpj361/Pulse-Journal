-- Eliminar la cuenta desde la app (App Store, guía 5.1.1(v)).
--
-- La persona borra su propia cuenta: la función solo actúa sobre auth.uid().
-- Casi todo cuelga de auth.users con ON DELETE CASCADE; lo que no, se limpia
-- antes, en el orden que piden las llaves foráneas:
--   - los vínculos de datasets que apuntan a sus ítems (RESTRICT);
--   - sus ítems, relaciones, progresiones, sondeos y personas (NO ACTION);
--   - las exploraciones de espacios que creó (NO ACTION, se referencian entre sí);
--   - las aprobaciones y responsabilidades que dejó en filas de otros.
-- Después se borra el usuario y la cascada se lleva el resto.
--
-- Los archivos del almacenamiento no se borran aquí (Storage no se toca por SQL).

create or replace function public.eliminar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sin_sesion' using errcode = '28000';
  end if;

  delete from public.dataset_row_codex_links
   where codex_item_id in (select id from public.codex_universe_items where user_id = uid);
  delete from public.dataset_field_bindings where approved_by = uid;
  update public.codex_colaboradores set responsable_id = null where responsable_id = uid;
  update public.profile_limits set updated_by = null where updated_by = uid;

  update public.workspace_exploration_jobs set contract_id = null, output_id = null
   where creator_user_id = uid
      or contract_id in (select id from public.workspace_exploration_records where creator_user_id = uid)
      or output_id in (select id from public.workspace_exploration_records where creator_user_id = uid);
  update public.workspace_exploration_records set contract_id = null
   where contract_id in (select id from public.workspace_exploration_records where creator_user_id = uid);
  delete from public.workspace_exploration_jobs where creator_user_id = uid;
  delete from public.workspace_exploration_records where creator_user_id = uid;

  delete from public.codex_relations where user_id = uid;
  delete from public.codex_progresiones where user_id = uid;
  delete from public.codex_universe_items where user_id = uid;
  delete from public.codex_items where user_id = uid;
  delete from public.sondeos where user_id = uid;
  delete from public.personas where user_id = uid;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.eliminar_mi_cuenta() from public, anon;
grant execute on function public.eliminar_mi_cuenta() to authenticated;
