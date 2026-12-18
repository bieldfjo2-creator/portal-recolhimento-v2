// Servidor de teste: serve /public e imita as rotas do Supabase usadas pelo portal.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../public");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const log = { rpc: [], uploads: [], status: [] };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "00000000-0000-0000-0000-0000000000a1", role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
let rows = [
  { id: "r1", protocolo: "RC-2026-00003", filial: "Filial 042 - Campinas", regional_nome: "Joao Silva", created_at: "2026-12-16T14:00:00Z", prioridade: "urgente", status: "pendente", materiais: ["Drywall", "Latas de tinta"] },
  { id: "r2", protocolo: "RC-2026-00002", filial: "Filial 007", regional_nome: "Ana Costa", created_at: "2026-12-10T10:00:00Z", prioridade: "normal", status: "aprovada", materiais: ["Mobiliário"] }];
const detail = { id: "r1", protocolo: "RC-2026-00003", filial: "Filial 042 - Campinas", regional_nome: "Joao Silva", created_at: "2026-12-16T14:00:00Z", prioridade: "urgente", status: "pendente", local_armazenamento: "Depósito dos fundos", estado_montagem: "desmontado", precisa_ajudante: true, dificuldade_acesso: "Rua estreita", volume_estimado: "6 m³", observacoes: "<img src=x onerror=alert(1)>",
  itens: [{ categoria: "Drywall", descricao: "Placas 1,2x1,8", quantidade: "12.00", unidade: "m²", dimensoes: "120x180", estado_conservacao: "bom", observacoes: null }], anexos: [{ storage_path: "r1/a.jpg" }] };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const j = (o, code = 200) => { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*" }); res.end(JSON.stringify(o)); };
    if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }); return res.end(); }
    const p = u.pathname;
    if (p === "/__log") return j(log);
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop(), a = body ? JSON.parse(body) : {}; log.rpc.push([fn, a]);
      if (fn === "enviar_solicitacao") return global.FAIL_SEND ? j({ code: "P0001", message: "Muitos envios em pouco tempo. Aguarde um pouco e tente de novo." }, 400) : j({ protocolo: "RC-2026-00042", recebido_em: new Date().toISOString() });
      if (fn === "contagem_status") return j({ total: 2, pendente: 1, em_analise: 0, aprovada: 1, programada: 0, concluida: 0, rejeitada: 0 });
      if (fn === "listar_solicitacoes") { const f = a.p_filtros; const r = rows.filter((x) => (!f.status || x.status === f.status) && (!f.material || x.materiais.includes(f.material)) && (!f.q || (x.protocolo + x.filial + x.regional_nome).toLowerCase().includes(f.q.toLowerCase()))); return j({ total: r.length, rows: r }); }
      if (fn === "alterar_status") { log.status.push(a); if (a.p_status === "rejeitada" && !a.p_obs) return j({ code: "P0001", message: "Informe o motivo da rejeição." }, 400); detail.status = a.p_status; return j(null, 200); }
      if (fn === "adicionar_nota") return j(null, 200);
      if (fn === "excluir_solicitacao") return j(null, 200);
    }
    if (p === "/rest/v1/admin_users") return j({ nome: "Maria Logística", ativo: true });
    if (p === "/rest/v1/solicitacoes") return j(u.searchParams.get("select") === "id" ? { id: "r1" } : detail);
    if (p === "/rest/v1/historico_status") return j([{ status_anterior: null, status_novo: "pendente", usuario_nome: "Regional: Joao Silva", created_at: "2026-12-16T14:00:00Z", observacao: "Solicitação recebida" }]);
    if (p === "/rest/v1/notas_internas") return j([]);
    if (p === "/auth/v1/token") return j({ access_token: jwt(), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "00000000-0000-0000-0000-0000000000a1", email: "m@x.com", aud: "authenticated" } });
    if (p === "/auth/v1/logout") { res.writeHead(204); return res.end(); }
    if (p.endsWith(".jpg") && p.includes("/sign/")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(PNG); }
    if (p.startsWith("/storage/v1/object/sign/")) return j([{ path: "r1/a.jpg", signedURL: "/object/sign/anexos/r1/a.jpg?token=t" }]);
    if (req.method === "DELETE" && p === "/storage/v1/object/anexos") { log.removed = body; return j([{ name: "r1/a.jpg" }]); }
    if (p.startsWith("/storage/v1/object/anexos/")) { log.uploads.push(p); return j({ Key: p }); }
    if (p.startsWith("/storage/v1/object/sign/anexos/r1/a.jpg") || p.startsWith("/object/sign")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(PNG); }
    const f = path.join(ROOT, p === "/" ? "index.html" : p.endsWith("/") ? p + "index.html" : p);
    if (f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return fs.createReadStream(f).pipe(res); }
    res.writeHead(404); res.end("nf");
  });
});
module.exports = { srv, log };
if (require.main === module) srv.listen(8099, () => console.log("mock on 8099"));
