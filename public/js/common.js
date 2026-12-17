(function () {
  const cfg = window.PORTAL_CONFIG || {};
  const ok = /^(https:\/\/.+|http:\/\/(localhost|127\.0\.0\.1)[:/].*)/.test(cfg.SUPABASE_URL || "") && (cfg.SUPABASE_ANON_KEY || "").length > 20;
  window.PORTAL = {
    configured: ok,
    db: ok ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: location.pathname.includes("/admin"), autoRefreshToken: true, detectSessionInUrl: false }
    }) : null
  };

  const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  window.ICON = {
    plus: P('<path d="M12 5v14M5 12h14"/>'),
    x: P('<path d="M18 6 6 18M6 6l12 12"/>'),
    camera: P('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    image: P('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 9"/>'),
    check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    back: P('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
    search: P('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
    out: P('<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>'),
    copy: P('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    box: P('<path d="m3 7.5 9-4.5 9 4.5v9L12 21l-9-4.5z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/>')
  };
  window.LOGO = `<svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><g fill="currentColor"><ellipse cx="6.5" cy="14" rx="3" ry="4.1" transform="rotate(-22 6.5 14)"/><ellipse cx="12.8" cy="7.6" rx="3" ry="4.3" transform="rotate(-8 12.8 7.6)"/><ellipse cx="19.4" cy="7.6" rx="3" ry="4.3" transform="rotate(8 19.4 7.6)"/><ellipse cx="25.6" cy="14" rx="3" ry="4.1" transform="rotate(22 25.6 14)"/><path d="M16 14c-4.6 0-9.2 5-9.2 9.3 0 2.7 2.1 3.9 4.3 3.9 1.9 0 3.1-.9 4.9-.9s3 .9 4.9.9c2.2 0 4.3-1.2 4.3-3.9C25.2 19 20.6 14 16 14z"/></g></svg>`;
  window.PAW = (n) => `<svg width="${n}" height="${n}" viewBox="0 0 32 32" aria-hidden="true"><g fill="currentColor"><ellipse cx="6.5" cy="14" rx="3" ry="4.1" transform="rotate(-22 6.5 14)"/><ellipse cx="12.8" cy="7.6" rx="3" ry="4.3" transform="rotate(-8 12.8 7.6)"/><ellipse cx="19.4" cy="7.6" rx="3" ry="4.3" transform="rotate(8 19.4 7.6)"/><ellipse cx="25.6" cy="14" rx="3" ry="4.1" transform="rotate(22 25.6 14)"/><path d="M16 14c-4.6 0-9.2 5-9.2 9.3 0 2.7 2.1 3.9 4.3 3.9 1.9 0 3.1-.9 4.9-.9s3 .9 4.9.9c2.2 0 4.3-1.2 4.3-3.9C25.2 19 20.6 14 16 14z"/></g></svg>`;

  window.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.fmtDate = (iso) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  window.fmtDateTime = (iso) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  window.toast = (msg, bad) => {
    document.querySelector(".toast")?.remove();
    const t = document.createElement("div");
    t.className = "toast" + (bad ? " bad" : ""); t.setAttribute("role", bad ? "alert" : "status"); t.textContent = msg;
    document.body.append(t); setTimeout(() => t.remove(), bad ? 6000 : 3500);
  };
  // mensagens do banco chegam em portugues (errcode P0001); o resto vira texto generico
  window.friendlyError = (e) => {
    if (e && e.code === "P0001" && e.message) return e.message;
    if (e && e.code === "42501") return "Você não tem permissão para esta ação.";
    if (!navigator.onLine || /fetch|network/i.test(e?.message || "")) return "Sem conexão com o servidor. Verifique a internet e tente novamente.";
    return "Algo deu errado do nosso lado. Tente novamente em instantes." + (e && (e.code || e.message) ? " (detalhe técnico: " + [e.code, e.message].filter(Boolean).join(" - ").slice(0, 160) + ")" : "");
  };
})();
