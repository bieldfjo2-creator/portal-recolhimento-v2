\set ON_ERROR_STOP off
\pset pager off
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','adm@x.com'),('00000000-0000-0000-0000-0000000000b2','outro@x.com');
insert into admin_users(user_id,nome) values ('00000000-0000-0000-0000-0000000000a1','Maria Logística');
insert into storage.objects(bucket_id,name) values ('anexos','11111111-1111-1111-1111-111111111111/foto1.jpg');

select set_config('request.headers','{"x-forwarded-for":"9.9.9.9, 1.2.3.4"}',false);
set role anon;
\echo '== anon: leitura direta deve falhar'
select count(*) from solicitacoes;
select * from admin_users;
select * from envios_log;
\echo '== anon: insert direto deve falhar'
insert into solicitacoes(id,protocolo,filial,regional_nome) values (gen_random_uuid(),'x','aa','bbb');
\echo '== anon: sem filial / sem nome / sem itens / bot rapido / honeypot'
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}]}');
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}]}');
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[]}');
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":900,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}]}');
select enviar_solicitacao('{"website":"x","id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}]}');
\echo '== anon: categoria invalida e descricao vazia'
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Hack","descricao":"placas","quantidade":2,"unidade":"un"}]}');
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"","quantidade":2,"unidade":"un"}]}');
\echo '== anon: foto de outra pasta / inexistente'
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}],"fotos":[{"path":"22222222-2222-2222-2222-222222222222/a.jpg"}]}');
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}],"fotos":[{"path":"11111111-1111-1111-1111-111111111111/nao-existe.jpg"}]}');
\echo '== anon: envio valido com foto'
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","prioridade":"urgente","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"},{"categoria":"Latas de tinta","descricao":"latas abertas","quantidade":5,"unidade":"lata","estado_conservacao":"ruim"}],"fotos":[{"path":"11111111-1111-1111-1111-111111111111/foto1.jpg","nome":"a.jpg","tamanho":1000,"mime":"image/jpeg"}]}');
\echo '== anon: mesmo id de novo (replay) deve falhar'
select enviar_solicitacao('{"id":"11111111-1111-1111-1111-111111111111","filial":"Filial 12","regional_nome":"Joao Silva","tempo_ms":9000,"itens":[{"categoria":"Drywall","descricao":"placas","quantidade":2,"unidade":"un"}]}');
\echo '== anon: nao pode chamar rpcs admin'
select alterar_status('11111111-1111-1111-1111-111111111111','aprovada');
select contagem_status();
\echo '== rate limit: 8 envios por IP/h (ja foi 1)'
do $$ declare i int; begin for i in 1..8 loop
  begin perform enviar_solicitacao(jsonb_build_object('id',gen_random_uuid(),'filial','Filial X','regional_nome','Fulano','tempo_ms',9000,'itens',jsonb_build_array(jsonb_build_object('categoria','Drywall','descricao','abc','quantidade',1,'unidade','un'))));
  exception when others then raise notice 'envio % bloqueado: %', i, sqlerrm; end; end loop; end $$;
reset role;
select count(*) as solicitacoes_gravadas from solicitacoes;

\echo '== autenticado NAO admin'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2',false);
set role authenticated;
select count(*) as vistas_por_nao_admin from solicitacoes;
select alterar_status('11111111-1111-1111-1111-111111111111','aprovada');
select adicionar_nota('11111111-1111-1111-1111-111111111111','x');
insert into notas_internas(solicitacao_id,autor_id,autor_nome,texto) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000b2','x','y');
reset role;

\echo '== admin'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
set role authenticated;
select count(*) as vistas_por_admin from solicitacoes;
select alterar_status('11111111-1111-1111-1111-111111111111','rejeitada');
select alterar_status('11111111-1111-1111-1111-111111111111','rejeitada','sem espaço no CD');
select alterar_status('11111111-1111-1111-1111-111111111111','rejeitada','de novo');
select alterar_status('11111111-1111-1111-1111-111111111111','aprovada','reavaliado');
select adicionar_nota('11111111-1111-1111-1111-111111111111','Conferir com transportadora');
update solicitacoes set status='concluida' where id='11111111-1111-1111-1111-111111111111';
select status_anterior,status_novo,usuario_nome,observacao from historico_status order by id;
select contagem_status();
select autor_nome,texto from notas_internas;

\echo '== listar_solicitacoes (admin)'
select listar_solicitacoes('{"material":"Drywall"}')->'total' as drywall;
select listar_solicitacoes('{"material":"Mobiliário"}')->'total' as mobiliario;
select listar_solicitacoes('{"q":"filial 12","status":"aprovada","de":"2026-01-01","ate":"2026-12-31"}')->'total' as achou;
select listar_solicitacoes('{"regional":"zzz"}')->'total' as nada;
select jsonb_pretty((listar_solicitacoes('{}',5,0)->'rows')->0) as linha;
reset role; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2',false); set role authenticated;
select listar_solicitacoes('{}');
