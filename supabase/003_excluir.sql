-- Permite ao admin excluir uma solicitacao pelo painel (com as fotos). Pode rodar mais de uma vez.
create or replace function excluir_solicitacao(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Acesso negado.' using errcode='42501'; end if;
  -- itens, anexos, historico e notas saem junto (on delete cascade)
  delete from solicitacoes where id = p_id;
  if not found then raise exception 'Solicitação não encontrada.' using errcode='P0001'; end if;
end $$;
revoke all on function excluir_solicitacao(uuid) from public, anon;
grant execute on function excluir_solicitacao(uuid) to authenticated;

-- o admin pode apagar os arquivos de foto (o painel apaga as fotos antes de excluir o registro)
drop policy if exists anexos_admin_delete on storage.objects;
create policy anexos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and is_admin());
