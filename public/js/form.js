(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const CATS = [
    { n: "Letreiro / Fachada", u: "un", dim: true }, { n: "Drywall", u: "m²", dim: true },
    { n: "Ferragens", u: "un" }, { n: "Prateleiras", u: "un", dim: true }, { n: "Gôndolas", u: "un", dim: true },
    { n: "Latas de tinta", u: "lata" }, { n: "Materiais de obra", u: "un", dim: true },
    { n: "Mobiliário", u: "un", dim: true }, { n: "Equipamentos", u: "un" },
    { n: "Portas e divisórias", u: "un", dim: true }, { n: "Outros", u: "un", dim: true }
  ];
  const IC = {
    "Letreiro / Fachada": '<rect x="3" y="4" width="18" height="10" rx="1"/><path d="M12 14v6M8 20h8"/>',
    "Drywall": '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16M12 3v6M8 9v6M16 9v6M12 15v6"/>',
    "Ferragens": '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.8 2.8-2.4-.6-.6-2.4z"/>',
    "Prateleiras": '<path d="M4 4v16M20 4v16M4 9h16M4 15h16"/>',
    "Gôndolas": '<path d="M3 21h18M5 21V5h14v16M5 10h14M5 15h14"/>',
    "Latas de tinta": '<path d="M5 8h14l-1.5 12h-11zM5 8a7 2.5 0 0 1 14 0M8 8V5.5a4 4 0 0 1 8 0V8"/>',
    "Materiais de obra": '<path d="M3 18h18M5 18v-1a7 7 0 0 1 14 0v1M12 7v4"/>',
    "Mobiliário": '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M5 12h14M9 7.5h.01M9 16.5h.01"/>',
    "Equipamentos": '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    "Portas e divisórias": '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14.5 12h.01"/>',
    "Outros": '<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>'
  };
  const catIcon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ""}</svg>`;
  const UNITS = ["un", "m", "m²", "m³", "kg", "lata", "peça", "caixa", "pallet"];
  const CONS = [["", "Não sei"], ["bom", "Bom"], ["regular", "Regular"], ["ruim", "Ruim"], ["sucata", "Sucata"]];
  const MAX_PHOTOS = 12, DRAFT = "recolhimento:draft:v1";
  const uid = () => Math.random().toString(36).slice(2, 10);
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));

  const st = { reqId: newId(), items: [], photos: [], t0: Date.now(), sending: false };

  $("#btn-cam").innerHTML = ICON.camera + "Tirar foto";
  $("#btn-gal").innerHTML = ICON.image + "Escolher da galeria";
  $("#btn-back").innerHTML = ICON.back + "Voltar e editar";
  $("#btn-copy").innerHTML = ICON.copy + "Copiar protocolo";
  $("#done-check").innerHTML = ICON.check;
  if (!PORTAL.configured) $("#cfgwarn").hidden = false;

  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long", year: "numeric" });
  $("#datepill").textContent = "Data da solicitação: " + hoje;

  /* ---------- chips ---------- */
  function renderChips() {
    $("#chips").innerHTML = CATS.map((c) => {
      const n = st.items.filter((i) => i.cat === c.n).length;
      return `<button type="button" class="chip${n ? " on" : ""}" data-cat="${esc(c.n)}">${catIcon(c.n)}<span class="cn">${esc(c.n)}</span>${n ? `<span class="n" aria-label="${n} adicionado(s)">${n}</span>` : `<span class="add" aria-hidden="true">${ICON.plus}</span>`}</button>`;
    }).join("");
  }
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    addItem(b.dataset.cat, true);
  });

  /* ---------- itens ---------- */
  function addItem(cat, focus, data) {
    const c = CATS.find((x) => x.n === cat);
    const it = Object.assign({ uid: uid(), cat, descricao: "", quantidade: "1", unidade: c.u, dimensoes: "", conservacao: "", obs: "" }, data || {});
    st.items.push(it); drawItem(it, focus); renderChips(); $("#items-wrap").classList.remove("bad"); $("#e-items").style.display = "none"; saveDraft();
  }
  function drawItem(it, focus) {
    const c = CATS.find((x) => x.n === it.cat);
    const el = document.createElement("article");
    el.className = "item"; el.dataset.uid = it.uid;
    el.innerHTML = `
      <div class="item-h"><h3>${esc(it.cat)}</h3><button type="button" class="btn btn-ghost btn-sm btn-danger" data-rm>${ICON.x}Remover</button></div>
      <div class="grid" style="gap:12px">
        <div class="field" data-f="descricao"><label for="d-${it.uid}">Descrição</label>
          <input class="input" id="d-${it.uid}" data-k="descricao" maxlength="600" value="${esc(it.descricao)}" placeholder="O que é e quanto tem. Ex.: placas de drywall 1,20 x 1,80">
          <span class="err">Descreva o material (mínimo 3 letras).</span></div>
        <div class="g-qty">
          <div class="field" data-f="quantidade"><label for="q-${it.uid}">Quantidade</label>
            <input class="input" id="q-${it.uid}" data-k="quantidade" type="number" inputmode="decimal" min="0.01" step="any" value="${esc(it.quantidade)}">
            <span class="err">Maior que zero.</span></div>
          <div class="field"><label for="u-${it.uid}">Unidade</label>
            <select class="select" id="u-${it.uid}" data-k="unidade">${UNITS.map((u) => `<option${u === it.unidade ? " selected" : ""}>${u}</option>`).join("")}</select></div>
          ${c.dim ? `<div class="field"><label for="m-${it.uid}">Dimensões <span class="opt">(aprox.)</span></label>
            <input class="input" id="m-${it.uid}" data-k="dimensoes" maxlength="120" value="${esc(it.dimensoes)}" placeholder="C x L x A, em cm"></div>` : ""}
          <div class="field${c.dim ? "" : " span2"}"><label for="c-${it.uid}">Conservação</label>
            <select class="select" id="c-${it.uid}" data-k="conservacao">${CONS.map(([v, l]) => `<option value="${v}"${v === it.conservacao ? " selected" : ""}>${l}</option>`).join("")}</select></div>
        </div>
        <div class="field"><label for="o-${it.uid}">Observações do item <span class="opt">(opcional)</span></label>
          <input class="input" id="o-${it.uid}" data-k="obs" maxlength="600" value="${esc(it.obs)}"></div>
      </div>`;
    $("#items").append(el);
    if (focus) { el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); el.querySelector("[data-k=descricao]").focus({ preventScroll: true }); }
  }
  $("#items").addEventListener("input", (e) => {
    const k = e.target.dataset.k; if (!k) return;
    const it = st.items.find((x) => x.uid === e.target.closest(".item").dataset.uid);
    it[k] = e.target.value; e.target.closest(".field")?.classList.remove("bad"); saveDraft();
  });
  $("#items").addEventListener("change", (e) => { const k = e.target.dataset.k; if (k) { const it = st.items.find((x) => x.uid === e.target.closest(".item").dataset.uid); it[k] = e.target.value; saveDraft(); } });
  $("#items").addEventListener("focusout", (e) => { const k = e.target.dataset.k; if ((k === "descricao" && e.target.value.trim()) || k === "quantidade") checkItemField(e.target); });
  $("#items").addEventListener("click", (e) => {
    if (!e.target.closest("[data-rm]")) return;
    const el = e.target.closest(".item"); const next = el.nextElementSibling || el.previousElementSibling;
    st.items = st.items.filter((x) => x.uid !== el.dataset.uid); el.remove(); renderChips(); saveDraft();
    (next?.querySelector("input") || $("#chips .chip")).focus();
  });
  function checkItemField(inp) {
    const f = inp.closest(".field"); const k = inp.dataset.k; const v = inp.value.trim();
    const bad = k === "descricao" ? v.length < 3 : !(parseFloat(v) > 0);
    f.classList.toggle("bad", bad); return !bad;
  }

  /* ---------- campos simples ---------- */
  const simple = { filial: "#filial", regional: "#regional", local: "#local", acesso: "#acesso", volume: "#volume", obs: "#obs" };
  function val(k) { return $(simple[k]).value.trim(); }
  const radio = (n) => document.querySelector(`input[name=${n}]:checked`)?.value || "";
  (window.FILIAIS||[]).forEach((n) => { const o = document.createElement("option"); o.value = n; o.textContent = n; $("#filial").appendChild(o); });
  function checkFilial() { const ok = val("filial").length >= 2; $('[data-f=filial]').classList.toggle("bad", !ok); return ok; }
  function checkRegional() { const v = val("regional"); const ok = v.length >= 3 && /\s/.test(v); $('[data-f=regional]').classList.toggle("bad", !ok); return ok; }
  $("#regional").addEventListener("blur", () => { if (val("regional")) checkRegional(); });
  $("#filial").addEventListener("change", () => $('[data-f=filial]').classList.remove("bad"));
  $("#regional").addEventListener("input", () => $('[data-f=regional]').classList.remove("bad"));
  document.querySelectorAll("input[name=prio]").forEach((r) => r.addEventListener("change", () => { $("#prio-hint").hidden = radio("prio") !== "urgente"; saveDraft(); }));
  $("#form").addEventListener("input", saveDraft); $("#form").addEventListener("change", saveDraft);

  /* ---------- rascunho ---------- */
  let dt;
  function saveDraft() {
    clearTimeout(dt); dt = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT, JSON.stringify({ reqId: st.reqId, items: st.items,
          f: Object.fromEntries(Object.keys(simple).map((k) => [k, $(simple[k]).value])),
          montagem: radio("montagem"), ajudante: radio("ajudante"), prio: radio("prio") }));
      } catch (_) {}
    }, 300);
  }
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null"); if (!d) return;
      const has = (d.items || []).length || Object.values(d.f || {}).some((v) => v && v.trim());
      if (!has) return; st.hasDraft = true; $("#draftbar").hidden = false;
      st.reqId = d.reqId || st.reqId;
      for (const k in simple) if (d.f?.[k]) $(simple[k]).value = d.f[k];
      for (const [n, v] of [["montagem", d.montagem], ["ajudante", d.ajudante], ["prio", d.prio]]) if (v) { const r = document.querySelector(`input[name=${n}][value="${v}"]`); if (r) r.checked = true; }
      $("#prio-hint").hidden = radio("prio") !== "urgente";
      (d.items || []).forEach((it) => { if (CATS.some((c) => c.n === it.cat)) { st.items.push(it); drawItem(it); } });
    } catch (_) {}
  }

  /* ---------- fotos ---------- */
  function updPhotoHint() {
    $("#ph-empty").hidden = st.photos.length > 0;
    $("#ph-hint").textContent = st.photos.length ? `${st.photos.length} de ${MAX_PHOTOS} fotos` : "";
    $("#btn-cam").disabled = $("#btn-gal").disabled = st.photos.length >= MAX_PHOTOS;
  }
  async function compress(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (_) { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, s = Math.min(1, 1600 / Math.max(w, h));
    const cv = document.createElement("canvas"); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    return new Promise((res, rej) => cv.toBlob((b) => b ? res(b) : rej(new Error("blob")), "image/jpeg", 0.82));
  }
  async function addFiles(files) {
    let skipped = 0;
    for (const f of files) {
      if (st.photos.length >= MAX_PHOTOS) { toast(`Limite de ${MAX_PHOTOS} fotos atingido.`, true); break; }
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) { skipped++; continue; }
      const p = { uid: uid(), name: f.name, blob: null, url: "", path: "" }; st.photos.push(p); drawPhotos();
      try { p.blob = await compress(f); p.url = URL.createObjectURL(p.blob); }
      catch (_) { st.photos = st.photos.filter((x) => x !== p); skipped++; }
      drawPhotos();
    }
    const added = files.length - skipped; if (added > 0) toast(added === 1 ? "1 foto adicionada." : added + " fotos adicionadas.");
    if (skipped) toast(`${skipped} arquivo(s) não puderam ser lidos. Use fotos em JPG, PNG ou WebP.`, true);
  }
  function drawPhotos() {
    $("#photos").innerHTML = st.photos.map((p) => `<div class="ph${p.blob ? "" : " load"}">${p.url ? `<img src="${p.url}" alt="Foto ${esc(p.name)}">` : ""}<button type="button" data-rm="${p.uid}" aria-label="Remover foto">${ICON.x}</button></div>`).join("");
    updPhotoHint();
  }
  $("#photos").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; const p = st.photos.find((x) => x.uid === b.dataset.rm); if (p?.url) URL.revokeObjectURL(p.url); st.photos = st.photos.filter((x) => x !== p); drawPhotos(); });
  $("#btn-cam").onclick = () => $("#in-cam").click(); $("#btn-gal").onclick = () => $("#in-gal").click();
  for (const id of ["#in-cam", "#in-gal"]) $(id).addEventListener("change", (e) => { addFiles([...e.target.files]); e.target.value = ""; });

  /* ---------- validacao e revisao ---------- */
  function checkStep(n) {
    const errs = [];
    if (n === 1) {
      if (!checkFilial()) errs.push(["Escolha a filial.", "#filial"]);
      if (!checkRegional()) errs.push(["Informe o nome completo do regional (nome e sobrenome).", "#regional"]);
    }
    if (n === 2) {
      if (!st.items.length) { $("#items-wrap").classList.add("bad"); $("#e-items").style.display = "block"; errs.push(["Selecione ao menos uma categoria de material.", "#chips .chip"]); }
      st.items.forEach((it) => {
        const el = $(`.item[data-uid="${it.uid}"]`);
        for (const k of ["descricao", "quantidade"]) if (!checkItemField(el.querySelector(`[data-k=${k}]`))) errs.push([`${it.cat} (item ${st.items.indexOf(it) + 1}): ${k === "descricao" ? "descreva o material" : "informe a quantidade"}.`, `#${k === "descricao" ? "d" : "q"}-${it.uid}`]);
      });
    }
    return errs;
  }
  const validate = () => [1, 2].flatMap(checkStep);
  const L = { montagem: { montado: "Montados", desmontado: "Desmontados", misto: "Parte montados, parte desmontados" }, ajudante: { true: "Sim", false: "Não" }, cons: { bom: "Bom", regular: "Regular", ruim: "Ruim", sucata: "Sucata" } };

  /* ---------- etapas ---------- */
  const STEPS = ["Filial", "Materiais", "Retirada", "Fotos", "Revisão"];
  st.step = 1;
  function drawStepper() {
    $("#stepper").innerHTML = `<ol>${STEPS.map((n, i) => { const k = i + 1, c = k < st.step ? "done" : k === st.step ? "cur" : ""; return `<li class="${c}"${k === st.step ? ' aria-current="step"' : ""}><button type="button" data-go="${k}" ${k >= st.step ? "disabled" : ""}><span class="dot">${k < st.step ? ICON.check : k}</span><span class="lb">${n}</span></button></li>`; }).join("")}</ol><p class="stepline"><b>Etapa ${st.step} de 5</b> · ${STEPS[st.step - 1]}</p>`;
  }
  $("#stepper").addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b && !b.disabled) goStep(+b.dataset.go); });
  function goStep(n, noFocus) {
    st.step = n;
    document.querySelectorAll(".step").forEach((x) => { x.hidden = +x.dataset.step !== n; });
    $("#errsum").hidden = true;
    const rev = n === 5;
    $("#form").hidden = rev; $("#review").hidden = !rev; $("#done").hidden = true;
    $("#head").hidden = false; $("#intro").hidden = n !== 1;
    $("#btn-prev").hidden = n === 1; $("#btn-prev").innerHTML = ICON.back + "Voltar";
    $("#btn-review").textContent = n === 4 ? "Revisar solicitação" : "Continuar";
    $("#draftbar").hidden = n !== 1 || !st.hasDraft;
    if (rev) buildReview();
    drawStepper(); window.scrollTo(0, 0);
    if (!noFocus) document.querySelector(rev ? "#s5" : `#s${n}`)?.focus({ preventScroll: true });
  }
  $("#btn-prev").onclick = () => goStep(st.step - 1);
  const show = (id) => { if (id === "#done") { $("#form").hidden = $("#review").hidden = $("#head").hidden = true; $("#done").hidden = false; window.scrollTo(0, 0); } };

  $("#form").addEventListener("submit", (e) => {
    e.preventDefault();
    const errs = checkStep(st.step), box = $("#errsum");
    if (errs.length) {
      box.hidden = false; box.innerHTML = `<b>Falta preencher ${errs.length === 1 ? "1 campo" : errs.length + " campos"}:</b><ul style="margin:6px 0 0;padding-left:20px">${errs.map((x) => `<li>${esc(x[0])}</li>`).join("")}</ul>`;
      box.scrollIntoView({ block: "center" }); document.querySelector(errs[0][1])?.focus({ preventScroll: true }); return;
    }
    goStep(st.step + 1);
  });
  function buildReview() {
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "";
    const blk = (t, step, inner) => `<section class="sec rev"><header class="rev-h"><h3>${t}</h3><button type="button" class="btn btn-sm" data-edit="${step}">Editar</button></header>${inner}</section>`;
    const itens = st.items.map((i) => `<div class="rev-item"><b>${esc(i.cat)}</b> <span class="m">${esc(i.quantidade)} ${esc(i.unidade)}${i.dimensoes ? " · " + esc(i.dimensoes) + " cm" : ""}${i.conservacao ? " · " + L.cons[i.conservacao] : ""}</span><div>${esc(i.descricao)}</div>${i.obs ? `<div class="m">${esc(i.obs)}</div>` : ""}</div>`).join("");
    $("#rev-body").innerHTML =
      blk("Filial e responsável", 1, `<dl>${row("Filial", val("filial"))}${row("Regional responsável", val("regional"))}${row("Data", hoje)}</dl>`) +
      blk(`Materiais (${st.items.length})`, 2, itens) +
      blk("Condições para retirada", 3, `<dl>${row("Prioridade", radio("prio") === "urgente" ? "Urgente" : "Normal")}${row("Local de armazenamento", val("local"))}${row("Montagem", L.montagem[radio("montagem")])}${row("Ajudante para carregar", L.ajudante[radio("ajudante")])}${row("Acesso para caminhões", val("acesso"))}${row("Volume estimado", val("volume"))}</dl>`) +
      blk(`Fotografias e observações`, 4, (st.photos.length ? `<div class="photos">${st.photos.map((p) => `<div class="ph"><img src="${p.url}" alt=""></div>`).join("")}</div>` : `<p class="hint">Nenhuma foto anexada.</p>`) + (val("obs") ? `<dl style="margin-top:10px">${row("Observações", val("obs"))}</dl>` : ""));
  }
  $("#rev-body").addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) goStep(+b.dataset.edit); });
  $("#btn-back").onclick = () => goStep(4);

  /* ---------- envio ---------- */
  $("#btn-send").onclick = async () => {
    if (st.sending) return;
    const btn = $("#btn-send"), err = $("#send-err"); err.hidden = true;
    if (!PORTAL.configured) { err.hidden = false; err.textContent = "O portal ainda não está conectado ao banco de dados."; return; }
    st.sending = true; btn.disabled = true; $("#btn-back").disabled = true;
    const label = btn.textContent;
    try {
      for (let i = 0; i < st.photos.length; i++) {
        const p = st.photos[i]; btn.innerHTML = `<span class="spin"></span>Enviando foto ${i + 1} de ${st.photos.length}`;
        if (p.path) continue;
        const path = `${st.reqId}/${p.uid}.jpg`;
        const { error } = await PORTAL.db.storage.from("anexos").upload(path, p.blob, { contentType: "image/jpeg", upsert: false });
        if (error && !/exists|duplicate/i.test(error.message || "")) throw Object.assign(error, { photo: true });
        p.path = path;
      }
      btn.innerHTML = `<span class="spin"></span>Registrando solicitação`;
      const payload = {
        id: st.reqId, website: $("#website").value, tempo_ms: Date.now() - st.t0,
        filial: val("filial"), regional_nome: val("regional"), local_armazenamento: val("local"),
        estado_montagem: radio("montagem"), precisa_ajudante: radio("ajudante"), dificuldade_acesso: val("acesso"),
        volume_estimado: val("volume"), prioridade: radio("prio") || "normal", observacoes: val("obs"),
        itens: st.items.map((i) => ({ categoria: i.cat, descricao: i.descricao.trim(), quantidade: parseFloat(i.quantidade), unidade: i.unidade, dimensoes: i.dimensoes, estado_conservacao: i.conservacao, observacoes: i.obs })),
        fotos: st.photos.map((p) => ({ path: p.path, nome: p.name, tamanho: p.blob.size, mime: "image/jpeg" }))
      };
      const { data, error } = await PORTAL.db.rpc("enviar_solicitacao", { payload });
      if (error) throw error;
      localStorage.removeItem(DRAFT);
      $("#proto").textContent = data.protocolo;
      $("#done-dl").innerHTML = `<div><dt>Filial</dt><dd>${esc(val("filial"))}</dd></div><div><dt>Data e horário</dt><dd>${esc(fmtDateTime(data.recebido_em))}</dd></div><div><dt>Status inicial</dt><dd><span class="badge s-pendente">Pendente de análise</span></dd></div>`;
      $("#done-sum").innerHTML = st.items.map((i) => `<div class="rev-item"><b>${esc(i.cat)}</b> <span class="m">${esc(i.quantidade)} ${esc(i.unidade)}</span><div class="m">${esc(i.descricao)}</div></div>`).join("") + `<p class="hint" style="margin-top:8px">${st.photos.length ? st.photos.length + (st.photos.length === 1 ? " foto anexada" : " fotos anexadas") : "Sem fotos"}${radio("prio") === "urgente" ? " · Prioridade urgente" : ""}</p>`;
      show("#done"); $("#done h1").focus();
    } catch (e) {
      err.hidden = false;
      err.textContent = (e.photo ? "Não foi possível enviar as fotos. " : "") + friendlyError(e) + " Seus dados continuam preenchidos.";
      err.scrollIntoView({ block: "center" });
    } finally { st.sending = false; btn.disabled = false; btn.textContent = label; $("#btn-back").disabled = false; }
  };
  $("#btn-copy").onclick = async () => { try { await navigator.clipboard.writeText($("#proto").textContent); toast("Protocolo copiado."); } catch (_) { toast("Selecione o número e copie manualmente.", true); } };
  $("#btn-new").onclick = () => location.reload();

  function confirmDlg(t, p, y) { return new Promise((res) => { const d = $("#dlg"); $("#dlg-t").textContent = t; $("#dlg-p").textContent = p; $("#dlg-y").textContent = y; if (!d.showModal) return res(confirm(t + "\n" + p)); d.onclose = () => res(d.returnValue === "yes"); d.returnValue = ""; d.showModal(); }); }
  $("#btn-discard").onclick = async () => { if (await confirmDlg("Descartar o rascunho?", "Tudo o que você preencheu neste aparelho será apagado. Não dá para desfazer.", "Descartar")) { try { localStorage.removeItem(DRAFT); } catch (_) {} location.reload(); } };
  loadDraft(); renderChips(); updPhotoHint(); goStep(1, true);
})();
