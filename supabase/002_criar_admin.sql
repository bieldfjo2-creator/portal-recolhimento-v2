-- 1) Crie o usuario em Authentication > Users (e-mail + senha, "Auto Confirm User").
-- 2) Troque o e-mail e o nome abaixo e rode:
insert into admin_users (user_id, nome)
select id, 'Nome da pessoa da Logística' from auth.users where email = 'logistica@suaempresa.com.br'
on conflict (user_id) do update set ativo = true;
-- Para desativar alguem: update admin_users set ativo = false where user_id = '...';
