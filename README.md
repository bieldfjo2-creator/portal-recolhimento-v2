# Portal de Recolhimento

Portal independente para regionais solicitarem o recolhimento de materiais das filiais, com painel
para a Logística. Frontend estático (HTML/CSS/JS, sem build) + Supabase (PostgreSQL, Auth, Storage).

## Arquitetura

```
Regional (celular/PC) ──► public/index.html ──► Supabase
                                   │  anon key (pública)
                                   ├─ Storage: grava foto em anexos/<id>/<arquivo>  (só INSERT)
                                   └─ RPC enviar_solicitacao(payload)               (única porta de entrada)
Logística ──► public/admin/ ──► Supabase Auth (e-mail+senha) ──► RLS: is_admin()
                                   ├─ RPC listar_solicitacoes / contagem_status
                                   ├─ RPC alterar_status / adicionar_nota (gravam usuário e horário)
                                   └─ Storage: URLs assinadas de 1 h para ver fotos
```

Tabelas: `solicitacoes`, `itens_solicitacao`, `anexos`, `historico_status`, `notas_internas`,
`admin_users`, `envios_log` (antispam). Um futuro sistema (WMS, rotas) integra via PostgREST/RPC ou
Edge Function sem mexer no frontend.

### Segurança
- `anon` não tem **nenhum** GRANT em tabela; só executa `enviar_solicitacao`. Não há como listar, ler ou alterar solicitações de terceiros.
- Admin = usuário no Auth **e** linha ativa em `admin_users`. Cadastrar-se no Auth sozinho não dá acesso.
- Mudança de status só por RPC, que grava `historico_status` com o usuário do token (não dá para forjar autor).
- Nenhuma chave privilegiada no frontend. Só URL e `anon key`.
- Validação dupla: `CHECK` no banco + RPC. Bucket privado, 6 MB por arquivo, só JPEG/PNG/WebP, máx. 12 fotos; o frontend reduz as fotos para 1600 px antes de enviar.
- Antispam: honeypot, tempo mínimo de 5 s, 8 envios/h por IP e 300/h global.
- `public/_headers` aplica CSP e demais cabeçalhos (Netlify e Cloudflare Pages leem esse arquivo).

## Publicar

1. Crie um projeto em supabase.com.
2. SQL Editor: rode `supabase/001_schema.sql`.
3. Authentication > Users > *Add user* (e-mail e senha, "Auto Confirm"). Depois rode `supabase/002_criar_admin.sql` com esse e-mail. Em Authentication > Providers, desative "Allow new users to sign up".
4. Copie *Project URL* e *anon key* (Settings > API) para `public/js/config.js`.
5. Publique a pasta `public/` em Netlify, Cloudflare Pages, Vercel ou GitHub Pages (todos dão HTTPS). Em Authentication > URL Configuration, informe o endereço publicado.
6. Link para os regionais: `https://seu-dominio/`. Painel: `https://seu-dominio/admin/`.

## Testes (rodados)

- `tests/security.sql` + `tests/stub.sql`: RLS, RPCs, validações, antispam e permissões, em PostgreSQL 16 local com Auth/Storage simulados.
- `tests/ui.test.js`: fluxo completo no Chromium (celular e desktop) com servidor simulado (`tests/mock-server.js`).
  `NODE_PATH=$(npm root -g) node tests/ui.test.js`

## Limitações conhecidas
- Fotos enviadas cujo envio da solicitação falhou ficam órfãs no bucket (vale uma limpeza mensal).
- O número do protocolo pode ter saltos (a sequência avança mesmo quando o envio é recusado).
- "Filial" é texto livre. Sem cadastro de filiais, "Filial 42" e "Loja 42" viram registros diferentes nos filtros.
