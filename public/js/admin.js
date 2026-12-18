(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const db = PORTAL.db;
  const PAGE = 25;
  const STATUS = { pendente: "Pendente", em_analise: "Em análise", aprovada: "Aprovada", programada: "Programada", concluida: "Concluída", rejeitada: "Rejeitada" };
  const CATS = ["Letreiro / Fachada", "Drywall", "Ferragens", "Prateleiras", "Gôndolas", "Latas de tinta", "Materiais de obra", "Mobiliário", "Equipamentos", "Portas e divisórias", "Outros"];
  const CONS = { bom: "Bom", regular: "Regular", ruim: "Ruim", sucata: "Sucata" };
  const badge = (s) => `<span class="badge s-${s}">${STATUS[s]}</span>`;
  const st = { page: 0, status: "", me: null, seq: 0 };

  $("#btn-out").innerHTML = ICON.out + "Sair";
  $("#f-mat").insertAdjacentHTML("beforeend", CATS.map((c) => `<option>${esc(c)}</option>`).join(""));
  if (!PORTAL.configured) { $("#cfgwarn").hidden = false; return; }

  /* ---------- sessao ---------- */
  async function boot() {
    const { data } = await db.auth.getSession();
    if (!data.session) return showLogin();
    const ok = await loadMe(); if (!ok) { await db.auth.signOut(); return showLogin("Este usuário não tem acesso ao painel da Logística."); }
    showPanel();
  }
  async function loadMe() {
    const { data, error } = await db.from("admin_users").select("nome,ativo").maybeSingle();
    if (error || !data || !data.ativo) return false; st.me = data; return true;
  }
  function showLogin(msg) {
    $("#panel").hidden = true; $("#who").hidden = true; $("#login").hidden = false;
    if (msg) { const e = $("#login-err"); e.hidden = false; e.textContent = msg; }
    $("#em").focus();
  }
  async function showPanel() {
    $("#login").hidden = true; $("#panel").hidden = false; $("#who").hidden = false; $("#who-name").textContent = st.me.nome;
    await Promise.all([loadStats(), loadList()]);
    if (location.hash.length > 1) openByProtocol(decodeURIComponent(location.hash.slice(1)));
  }
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault(); const b = $("#btn-login"), err = $("#login-err"); err.hidden = true; b.disabled = true; b.innerHTML = '<span class="spin"></span>Entrando';
    const { error } = await db.auth.signInWithPassword({ email: $("#em").value.trim(), password: $("#pw").value });
    b.disabled = false; b.textContent = "Entrar";
    if (error) { err.hidden = false; err.textContent = /invalid/i.test(error.message) ? "E-mail ou senha incorretos. Confira e tente de novo." : friendlyError(error); return; }
    $("#pw").value = "";
    if (!(await loadMe())) { await db.auth.signOut(); err.hidden = false; err.textContent = "Este usuário não tem acesso ao painel da Logística."; return; }
    showPanel();
  });
  $("#btn-out").onclick = async () => { await db.auth.signOut(); closeDrawer(); showLogin(); };
  db.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT" && $("#login").hidden) showLogin("Sua sessão expirou. Entre novamente."); });

  /* ---------- contagens ---------- */
  async function loadStats() {
    const { data } = await db.rpc("contagem_status"); if (!data) return;
    const tiles = [["", null, data.total], ...Object.keys(STATUS).map((k) => [k, null, data[k]])];
    const names = { "": "Total", pendente: "Pendentes", em_analise: "Em análise", aprovada: "Aprovadas", programada: "Programadas", concluida: "Concluídas", rejeitada: "Rejeitadas" };
    $("#stats").innerHTML = tiles.map(([k, , n]) => `<button class="stat" type="button" data-s="${k}" aria-pressed="${st.status === k}"><b>${n}</b><span>${names[k]}</span></button>`).join("");
  }
  $("#stats").addEventListener("click", (e) => {
    const b = e.target.closest(".stat"); if (!b) return; st.status = b.dataset.s; st.page = 0;
    document.querySelectorAll(".stat").forEach((x) => x.setAttribute("aria-pressed", x === b)); loadList();
  });

  const age = (r) => {
    if (!["pendente", "em_analise"].includes(r.status)) return "";
    const d = Math.floor((Date.now() - new Date(r.created_at)) / 864e5);
    return `<span class="age${d >= 3 ? " old" : ""}">${d === 0 ? "hoje" : d === 1 ? "há 1 dia" : "há " + d + " dias"}</span>`;
  };
  function filterCount() {
    const n = ["#f-q", "#f-filial", "#f-reg", "#f-mat", "#f-de", "#f-ate"].filter((i) => $(i).value.trim()).length;
    const c = $("#fcount"); c.hidden = !n; c.textContent = n;
  }
  $("#ftoggle").onclick = () => { const o = $("#filters").classList.toggle("open"); $("#ftoggle").setAttribute("aria-expanded", o); };
  /* ---------- lista ---------- */
  async function loadList() {
    filterCount(); const seq = ++st.seq; $("#list").innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
    const mat = $("#f-mat").value, t = $("#f-q").value.trim(), fi = $("#f-filial").value.trim(), rg = $("#f-reg").value.trim();
    const filtros = { status: st.status, q: t, filial: fi, regional: rg, material: mat, de: $("#f-de").value, ate: $("#f-ate").value };
    const res = await db.rpc("listar_solicitacoes", { p_filtros: filtros, p_limit: PAGE, p_offset: st.page * PAGE });
    if (seq !== st.seq) return;
    const error = res.error, data = res.data?.rows, count = res.data?.total;
    if (error) { $("#list").innerHTML = `<div class="empty"><b>Não foi possível carregar a lista</b>${esc(friendlyError(error))}<br><button class="btn btn-sm" style="margin-top:12px" id="retry">Tentar de novo</button></div>`; $("#retry").onclick = loadList; $("#pager").innerHTML = ""; return; }
    if (!data.length) {
      const filtered = st.status || t || fi || rg || mat || $("#f-de").value || $("#f-ate").value;
      $("#list").innerHTML = filtered ? `<div class="empty">${PAW(30)}<b>Nada encontrado</b>Nenhuma solicitação bate com esses filtros.<br><button class="btn btn-sm" style="margin-top:12px" id="clr2">Limpar filtros</button></div>` : `<div class="empty">${PAW(30)}<b>Nenhuma solicitação ainda</b>Quando um regional enviar o formulário, ela aparece aqui.</div>`;
      $("#clr2")?.addEventListener("click", clearFilters); $("#pager").innerHTML = ""; return;
    }
    $("#list").innerHTML = `<table><thead><tr><th>Protocolo</th><th>Filial</th><th>Regional</th><th>Data</th><th>Materiais</th><th>Status</th></tr></thead><tbody>${data.map((r) => {
      const cats = r.materiais;
      return `<tr tabindex="0" data-id="${r.id}" data-p="${esc(r.protocolo)}"><td class="proto" data-l="Protocolo">${esc(r.protocolo)}${r.prioridade === "urgente" ? '<span class="urg">URGENTE</span>' : ""}</td><td data-l="Filial">${esc(r.filial)}</td><td data-l="Regional">${esc(r.regional_nome)}</td><td data-l="Data">${fmtDate(r.created_at)}${age(r)}</td><td class="mats" data-l="Materiais">${esc(cats.join(", "))}</td><td>${badge(r.status)}</td></tr>`;
    }).join("")}</tbody></table>`;
    const from = st.page * PAGE + 1, to = st.page * PAGE + data.length, last = to >= count;
    $("#pager").innerHTML = `<span>${from} a ${to} de ${count}</span><span><button class="btn btn-sm" id="pv" ${st.page === 0 ? "disabled" : ""}>Anterior</button> <button class="btn btn-sm" id="nx" ${last ? "disabled" : ""}>Próxima</button></span>`;
    $("#pv").onclick = () => { st.page--; loadList(); }; $("#nx").onclick = () => { st.page++; loadList(); };
  }
  $("#list").addEventListener("click", (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) openDrawer(tr.dataset.id, tr); });
  $("#list").addEventListener("keydown", (e) => { if (e.key === "Enter") { const tr = e.target.closest("tr[data-id]"); if (tr) openDrawer(tr.dataset.id, tr); } });
  let ft; const refilter = () => { clearTimeout(ft); ft = setTimeout(() => { st.page = 0; loadList(); }, 350); };
  $("#filters").addEventListener("input", refilter); $("#filters").addEventListener("submit", (e) => e.preventDefault());
  function clearFilters() { $("#filters").reset(); st.status = ""; st.page = 0; document.querySelectorAll(".stat").forEach((x) => x.setAttribute("aria-pressed", x.dataset.s === "")); loadList(); }
  $("#f-clear").onclick = clearFilters;

  /* ---------- detalhe ---------- */
  let lastFocus = null;
  async function openByProtocol(p) { const { data } = await db.from("solicitacoes").select("id").eq("protocolo", p).maybeSingle(); if (data) openDrawer(data.id); }
  async function openDrawer(id) {
    lastFocus = document.activeElement; closeDrawer(true);
    const L = $("#layer"); L.innerHTML = `<div class="scrim" id="scrim"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="dr-t"><div class="dr-h"><h2 id="dr-t">Carregando</h2><span class="sp"></span><button class="btn btn-sm" id="dr-x">${ICON.x}Fechar</button></div><div class="dr-b" id="dr-b"><div class="skel"></div><div class="skel"></div></div></aside>`;
    $("#scrim").onclick = () => closeDrawer(); $("#dr-x").onclick = () => closeDrawer(); $("#dr-x").focus(); document.body.style.overflow = "hidden";
    const [r, h, n] = await Promise.all([
      db.from("solicitacoes").select("*,itens:itens_solicitacao(*),anexos(*)").eq("id", id).single(),
      db.from("historico_status").select("*").eq("solicitacao_id", id).order("created_at"),
      db.from("notas_internas").select("*").eq("solicitacao_id", id).order("created_at")]);
    if (r.error) { $("#dr-b").innerHTML = `<div class="banner bad">${esc(friendlyError(r.error))}</div>`; return; }
    history.replaceState(null, "", "#" + r.data.protocolo);
    drawDetail(r.data, h.data || [], n.data || []);
  }
  function closeDrawer(quiet) {
    $("#layer").innerHTML = ""; document.body.style.overflow = "";
    if (!quiet) { history.replaceState(null, "", location.pathname + location.search); lastFocus?.focus?.(); }
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if ($(".lb")) $(".lb").remove(); else if ($(".drawer")) closeDrawer(); }
    if (e.key === "Tab" && $(".drawer") && !$(".lb")) { // prende o foco no painel
      const f = [...$(".drawer").querySelectorAll("button,input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });

  async function drawDetail(r, hist, notas) {
    $("#dr-t").innerHTML = `${esc(r.protocolo)}${r.prioridade === "urgente" ? '<span class="urg">URGENTE</span>' : ""}`;
    const kv = (k, v) => v || v === false ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "";
    const hasPhotos = r.anexos.length > 0;
    $("#dr-b").innerHTML = `
      <div class="box"><h3>Status: ${badge(r.status)}</h3>
        <form id="st-form" class="grid" style="gap:10px">
          <div class="grid g2"><div class="field"><label for="st-new">Novo status</label><select class="select" id="st-new">${Object.keys(STATUS).map((k) => `<option value="${k}"${k === r.status ? " selected" : ""}>${STATUS[k]}</option>`).join("")}</select></div>
          <div class="field" id="st-obs-f"><label for="st-obs">Observação <span class="opt" id="st-opt">(opcional)</span></label><input class="input" id="st-obs" maxlength="1000"><span class="err">Informe o motivo da rejeição.</span></div></div>
          <div><button class="btn btn-primary" id="st-btn" type="submit">Atualizar status</button></div>
        </form></div>
      <div class="box"><h3>Solicitação</h3><dl class="kv">
        ${kv("Filial", r.filial)}${kv("Regional", r.regional_nome)}${kv("Recebida em", fmtDateTime(r.created_at))}${kv("Prioridade", r.prioridade === "urgente" ? "Urgente" : "Normal")}
        ${kv("Local de armazenamento", r.local_armazenamento)}${kv("Montagem", { montado: "Montados", desmontado: "Desmontados", misto: "Parte e parte" }[r.estado_montagem])}
        ${kv("Ajudante para carregar", r.precisa_ajudante === null ? "" : r.precisa_ajudante ? "Sim" : "Não")}${kv("Acesso para caminhões", r.dificuldade_acesso)}${kv("Volume estimado", r.volume_estimado)}${kv("Observações do regional", r.observacoes)}</dl></div>
      <div class="box"><h3>Materiais (${r.itens.length})</h3>${r.itens.map((i) => `<div class="it"><b>${esc(i.categoria)}</b> <span class="m">${+i.quantidade} ${esc(i.unidade)}${i.dimensoes ? " · " + esc(i.dimensoes) + " cm" : ""}${i.estado_conservacao ? " · " + CONS[i.estado_conservacao] : ""}</span><div>${esc(i.descricao)}</div>${i.observacoes ? `<div class="m">${esc(i.observacoes)}</div>` : ""}</div>`).join("")}</div>
      <div class="box"><h3>Fotos (${r.anexos.length})</h3>${hasPhotos ? '<div class="thumbs" id="thumbs"><span class="hint">Carregando fotos…</span></div>' : '<p class="hint">Nenhuma foto anexada.</p>'}</div>
      <div class="box"><h3>Notas internas<span class="internal-tag">só Logística</span></h3><div id="notes">${notasHtml(notas)}</div>
        <form id="note-form" class="grid" style="gap:8px;margin-top:8px"><div class="field"><label for="note-t" class="sr-only">Nova nota</label><textarea class="textarea" id="note-t" rows="2" maxlength="2000" placeholder="Escreva uma nota interna. O regional não vê."></textarea></div><div><button class="btn btn-sm" type="submit">Salvar nota</button></div></form></div>
      <div class="box"><h3>Histórico</h3><ol class="tl" id="hist">${histHtml(hist)}</ol></div>
      <div class="box danger"><h3>Excluir solicitação</h3><p class="hint">Apaga a solicitação, as notas, o histórico e as fotos. Não dá para desfazer. Use para testes ou envios duplicados.</p>
        <div id="del-zone" style="margin-top:10px"><button class="btn btn-sm btn-danger" id="del-btn" type="button">Excluir ${esc(r.protocolo)}</button></div></div>`;
    $("#del-btn").onclick = () => {
      $("#del-zone").innerHTML = `<p style="margin-bottom:8px"><b>Excluir ${esc(r.protocolo)} de vez?</b></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" id="del-yes" type="button" style="background:var(--bad);border-color:var(--bad)">Sim, excluir</button><button class="btn btn-sm" id="del-no" type="button">Cancelar</button></div>`;
      $("#del-no").onclick = () => { $("#del-zone").innerHTML = `<button class="btn btn-sm btn-danger" id="del-btn2" type="button">Excluir ${esc(r.protocolo)}</button>`; $("#del-btn2").onclick = () => drawDetail(r, hist, notas); };
      $("#del-yes").onclick = async () => {
        const b = $("#del-yes"); b.disabled = true; $("#del-no").disabled = true; b.innerHTML = '<span class="spin"></span>Excluindo';
        const paths = r.anexos.map((a) => a.storage_path);
        if (paths.length) { const { error: se } = await db.storage.from("anexos").remove(paths); if (se) { toast("Não foi possível apagar as fotos: " + friendlyError(se), true); b.disabled = false; $("#del-no").disabled = false; b.textContent = "Sim, excluir"; return; } }
        const { error } = await db.rpc("excluir_solicitacao", { p_id: r.id });
        if (error) { toast(friendlyError(error), true); b.disabled = false; $("#del-no").disabled = false; b.textContent = "Sim, excluir"; return; }
        toast(r.protocolo + " excluída."); closeDrawer(); loadStats(); loadList();
      };
    };
    $("#st-new").addEventListener("change", () => { const rej = $("#st-new").value === "rejeitada"; $("#st-opt").textContent = rej ? "(obrigatória)" : "(opcional)"; });
    $("#st-form").addEventListener("submit", async (e) => {
      e.preventDefault(); const s = $("#st-new").value, o = $("#st-obs").value.trim();
      if (s === r.status) return toast("A solicitação já está com esse status.", true);
      if (s === "rejeitada" && o.length < 3) { $("#st-obs-f").classList.add("bad"); $("#st-obs").focus(); return; }
      const b = $("#st-btn"); b.disabled = true; b.innerHTML = '<span class="spin"></span>Atualizando';
      const { error } = await db.rpc("alterar_status", { p_id: r.id, p_status: s, p_obs: o || null });
      if (error) { b.disabled = false; b.textContent = "Atualizar status"; return toast(friendlyError(error), true); }
      toast("Status atualizado para " + STATUS[s] + "."); loadStats(); loadList(); openDrawer(r.id);
    });
    $("#st-obs").addEventListener("input", () => $("#st-obs-f").classList.remove("bad"));
    $("#note-form").addEventListener("submit", async (e) => {
      e.preventDefault(); const t = $("#note-t").value.trim(); if (!t) return;
      const { error } = await db.rpc("adicionar_nota", { p_id: r.id, p_texto: t });
      if (error) return toast(friendlyError(error), true);
      const { data } = await db.from("notas_internas").select("*").eq("solicitacao_id", r.id).order("created_at");
      $("#notes").innerHTML = notasHtml(data); $("#note-t").value = ""; toast("Nota salva.");
    });
    if (hasPhotos) {
      const paths = r.anexos.map((a) => a.storage_path);
      const { data, error } = await db.storage.from("anexos").createSignedUrls(paths, 3600);
      const box = $("#thumbs"); if (!box) return;
      if (error || !data) { box.innerHTML = '<span class="hint">Não foi possível carregar as fotos.</span>'; return; }
      box.innerHTML = data.map((d, i) => d.signedUrl ? `<button type="button" data-u="${esc(d.signedUrl)}" aria-label="Ampliar foto ${i + 1}"><img loading="lazy" src="${esc(d.signedUrl)}" alt="Foto ${i + 1} da solicitação"></button>` : "").join("");
      box.onclick = (e) => { const b = e.target.closest("button[data-u]"); if (!b) return; const lb = document.createElement("div"); lb.className = "lb"; lb.innerHTML = `<img alt="Foto ampliada" src="${esc(b.dataset.u)}"><button class="btn btn-sm" aria-label="Fechar foto">${ICON.x}Fechar</button>`; lb.onclick = () => lb.remove(); document.body.append(lb); lb.querySelector("button").focus(); };
    }
  }
  const notasHtml = (ns) => ns.length ? ns.map((n) => `<div class="note"><div>${esc(n.texto)}</div><div class="m">${esc(n.autor_nome)} · ${fmtDateTime(n.created_at)}</div></div>`).join("") : '<p class="hint">Nenhuma nota ainda.</p>';
  const histHtml = (hs) => [...hs].reverse().map((h) => `<li><div>${h.status_anterior ? `${badge(h.status_anterior)} → ` : ""}${badge(h.status_novo)}</div><div class="m">${esc(h.usuario_nome)} · ${fmtDateTime(h.created_at)}</div>${h.observacao ? `<div>${esc(h.observacao)}</div>` : ""}</li>`).join("");

  boot();
})();
