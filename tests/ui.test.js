const { chromium } = require("playwright");
const { srv, log } = require("./mock-server");
const fs = require("fs"), path = require("path"), assert = require("assert");
const OUT = process.env.SHOTS || "/tmp/shots"; fs.mkdirSync(OUT, { recursive: true });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PORT = 8099, BASE = `http://localhost:${PORT}`;
const ok = (m) => console.log("  ✓", m);

(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const br = await chromium.launch();
  const mk = async (opts) => {
    const ctx = await br.newContext(opts); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && !/404|Failed to load resource/.test(m.text()) && errs.push(m.text()));
    await page.route("**/js/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: `window.PORTAL_CONFIG={SUPABASE_URL:"${BASE}",SUPABASE_ANON_KEY:"${"k".repeat(40)}"}` }));
    return { ctx, page, errs };
  };

  console.log("Formulário público (celular 390x844)");
  let { ctx, page, errs } = await mk({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + "/");
  await page.screenshot({ path: `${OUT}/01-form-top.png` });
  // validacao: enviar vazio
  await page.click("#btn-review");
  assert(await page.locator("#errsum").isVisible()); assert((await page.locator("#errsum").innerText()).includes("filial"));
  assert.equal(await page.locator('.step[data-step="2"]').isHidden(), true);
  await page.screenshot({ path: `${OUT}/02-form-erros.png` });
  ok("etapa 1 bloqueia sem filial e regional (mensagem clara)");
  // nao permite item sem descricao
  await page.selectOption("#filial", "AP01 - Recreio"); await page.fill("#regional", "Joao Silva");
  await page.click("#btn-review"); assert.equal(await page.locator('.step[data-step="2"]').isVisible(), true);
  await page.click("#btn-review"); assert((await page.locator("#errsum").innerText()).includes("categoria")); ok("etapa 2 exige material");
  await page.click('.chip[data-cat="Drywall"]'); await page.click('.chip[data-cat="Latas de tinta"]'); await page.click('.chip[data-cat="Drywall"]');
  assert.equal(await page.locator(".item").count(), 3); ok("vários materiais, inclusive do mesmo tipo");
  await page.click("#btn-review"); assert(await page.locator("#errsum").isVisible()); assert.equal(await page.locator('.step[data-step="3"]').isHidden(), true); ok("bloqueia item sem descrição");
  const ds = page.locator(".item [data-k=descricao]");
  await ds.nth(0).fill("Placas de drywall 1,2 x 1,8"); await ds.nth(1).fill("Latas de tinta acrílica abertas"); await ds.nth(2).fill("Perfis e guias");
  await page.locator(".item").nth(1).locator("[data-k=quantidade]").fill("14");
  await page.locator(".item").nth(0).locator("[data-k=dimensoes]").fill("120 x 180");
  await page.locator(".item").nth(0).locator("[data-k=conservacao]").selectOption("bom");
  // remove o terceiro
  await page.locator(".item").nth(2).locator("[data-rm]").click(); assert.equal(await page.locator(".item").count(), 2);
  await page.click("#btn-review"); assert.equal(await page.locator('.step[data-step="3"]').isVisible(), true);
  await page.fill("#local", "Depósito dos fundos"); await page.check("#m1+label"); await page.check("#a1+label"); await page.check("#p2+label");
  await page.fill("#acesso", "Rua estreita"); await page.fill("#volume", "6 m³");
  await page.click("#btn-review"); assert.equal(await page.locator('.step[data-step="4"]').isVisible(), true); await page.fill("#obs", "Ligar antes");
  await page.screenshot({ path: `${OUT}/03-form-materiais.png` });
  // fotos
  fs.writeFileSync("/tmp/foto1.png", PNG);
  await page.setInputFiles("#in-gal", ["/tmp/foto1.png", "/tmp/foto1.png"]);
  await page.waitForFunction(() => document.querySelectorAll(".ph img").length === 2); assert.equal(await page.locator(".ph img").count(), 2); assert.equal(await page.locator("#ph-empty").isHidden(), true); ok("fotos anexadas e comprimidas no navegador");
  await page.click("#btn-prev"); assert.equal(await page.locator('.step[data-step="3"]').isVisible(), true); await page.click("#btn-review"); ok("botão voltar navega entre etapas");
  // rascunho: recarregar
  await page.waitForTimeout(500); await page.reload();
  assert.equal(await page.inputValue("#filial"), "AP01 - Recreio"); assert.equal(await page.locator(".item").count(), 2); ok("rascunho restaurado após recarregar");
  await page.click("#btn-discard"); assert.equal(await page.locator("#dlg").isVisible(), true); await page.click('#dlg button[value=no]'); assert.equal(await page.inputValue("#filial"), "AP01 - Recreio"); ok("descartar rascunho pede confirmação");
  for (let i = 0; i < 3; i++) await page.click("#btn-review"); await page.waitForSelector('.step[data-step="4"]:not([hidden])');
  await page.setInputFiles("#in-gal", ["/tmp/foto1.png"]); await page.waitForSelector(".ph img");
  await page.waitForTimeout(500); // tempo minimo anti-bot e simulado no banco; aqui so valida o payload
  await page.click("#btn-review");
  await page.waitForSelector("#review:not([hidden])"); await page.screenshot({ path: `${OUT}/04-revisao.png`, fullPage: true });
  // falha de envio mantem dados
  global.FAIL_SEND = true; await page.click("#btn-send"); await page.waitForSelector("#send-err:not([hidden])");
  assert((await page.locator("#send-err").innerText()).includes("Muitos envios")); ok("erro do servidor aparece em português e mantém os dados");
  await page.screenshot({ path: `${OUT}/05-erro-envio.png`, fullPage: true });
  global.FAIL_SEND = false; await page.click("#btn-send"); await page.waitForSelector("#done:not([hidden])");
  assert.equal(await page.innerText("#proto"), "RC-2026-00042");
  assert((await page.innerText("#done")).includes("Solicitação recebida!")); assert((await page.innerText("#done")).includes("AP01 - Recreio")); assert((await page.innerText("#done")).includes("Pendente")); ok("confirmação com protocolo, filial, status inicial e resumo");
  await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/06-confirmacao.png`, fullPage: true });
  const rpc = log.rpc.filter((r) => r[0] === "enviar_solicitacao").pop()[1].payload;
  assert.equal(rpc.itens.length, 2); assert.equal(rpc.fotos.length, 1); assert(rpc.fotos[0].path.startsWith(rpc.id + "/"));
  assert.equal(rpc.prioridade, "urgente"); assert.equal(rpc.precisa_ajudante, "true"); assert.equal(rpc.itens[1].quantidade, 14);
  assert(log.uploads.length >= 1 && log.uploads.every((u) => u.includes(rpc.id))); ok("payload correto: itens, fotos na pasta da solicitação, prioridade");
  assert.equal(await page.evaluate(() => localStorage.getItem("recolhimento:draft:v1")), null); ok("rascunho apagado após envio");
  assert.deepEqual(errs, []); ok("sem erros de JS");
  // overflow horizontal
  await page.goto(BASE + "/"); const ow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ow <= 0, "overflow " + ow); ok("sem rolagem horizontal no celular");
  await ctx.close();

  console.log("Formulário (desktop)");
  ({ ctx, page, errs } = await mk({ viewport: { width: 1280, height: 800 } }));
  await page.goto(BASE + "/"); await page.selectOption("#filial", "AP02 - Jardim Oceânico"); await page.fill("#regional", "Ana Costa"); await page.click("#btn-review"); await page.click('.chip[data-cat="Mobiliário"]'); await page.click('.chip[data-cat="Drywall"]');
  await page.screenshot({ path: `${OUT}/07-form-desktop.png`, fullPage: true }); await ctx.close();

  console.log("Painel administrativo");
  ({ ctx, page, errs } = await mk({ viewport: { width: 1280, height: 800 } }));
  await page.goto(BASE + "/admin/");
  await page.waitForSelector("#login:not([hidden])"); await page.screenshot({ path: `${OUT}/08-login.png` });
  assert(await page.locator("#panel").isHidden()); ok("sem sessão: só aparece o login");
  await page.fill("#em", "m@x.com"); await page.fill("#pw", "senha-qualquer"); await page.click("#btn-login");
  await page.waitForSelector("table"); assert.equal(await page.locator("tbody tr").count(), 2);
  assert.equal(await page.locator(".stat").count(), 7); await page.screenshot({ path: `${OUT}/09-painel.png` }); ok("login e listagem com contadores por status");
  await page.click('.stat[data-s="aprovada"]'); await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1); ok("filtro por status");
  await page.click('.stat[data-s=""]'); await page.selectOption("#f-mat", "Drywall"); await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1); ok("filtro por material");
  await page.selectOption("#f-mat", ""); await page.fill("#f-q", "zzzz"); await page.waitForSelector(".empty b"); await page.screenshot({ path: `${OUT}/10-vazio.png` }); ok("estado vazio com filtros");
  await page.click("#clr2"); await page.waitForSelector("tbody tr");
  await page.click("tbody tr:first-child"); await page.waitForSelector(".drawer #st-form");
  await page.waitForSelector("#thumbs img"); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/11-detalhe.png` });
  assert((await page.innerText(".drawer")).includes("<img src=x onerror=alert(1)>")); ok("texto malicioso do regional aparece como texto (sem XSS)");
  assert.equal(await page.evaluate(() => location.hash), "#RC-2026-00003"); ok("link direto por protocolo");
  await page.selectOption("#st-new", "rejeitada"); await page.click("#st-btn");
  assert(await page.locator("#st-obs-f.bad").count() === 1); ok("rejeitar exige motivo");
  await page.fill("#st-obs", "Sem espaço no CD"); await page.click("#st-btn"); await page.waitForSelector(".toast");
  assert.equal(log.status.pop().p_status, "rejeitada"); ok("status atualizado via RPC");
  await page.fill("#note-t", "Conferir com transportadora"); await page.click("#note-form button"); await page.waitForSelector(".toast");
  assert(log.rpc.some((r) => r[0] === "adicionar_nota")); ok("nota interna salva");
  await page.click("#del-btn"); await page.click("#del-no"); assert.equal(await page.locator("#del-btn2").count(), 1); ok("cancelar exclusão não apaga");
  await page.click("#del-btn2"); await page.click("#del-btn"); await page.click("#del-yes"); await page.waitForFunction(() => !document.querySelector(".drawer"));
  assert(log.rpc.some((r) => r[0] === "excluir_solicitacao" && r[1].p_id === "r1")); ok("exclusão chama a RPC e fecha o painel");
  await page.click("tbody tr"); await page.waitForSelector(".drawer");
  await page.keyboard.press("Escape"); assert.equal(await page.locator(".drawer").count(), 0); ok("Esc fecha o painel");
  await ctx.close();

  console.log("Painel (celular)");
  ({ ctx, page, errs } = await mk({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }));
  await page.goto(BASE + "/admin/"); await page.fill("#em", "m@x.com"); await page.fill("#pw", "x"); await page.click("#btn-login"); await page.waitForSelector("tbody tr");
  await page.screenshot({ path: `${OUT}/12-painel-mobile.png`, fullPage: true });
  assert((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0); ok("painel sem rolagem horizontal no celular");
  await page.tap("tbody tr:first-child"); await page.waitForSelector("#st-form"); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/13-detalhe-mobile.png` });
  assert.deepEqual(errs, []); ok("sem erros de JS no painel");
  await ctx.close(); await br.close(); srv.close(); console.log("\nTUDO OK");
})().catch((e) => { console.error("FALHOU:", e); process.exit(1); });
