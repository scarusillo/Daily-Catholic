/* The parish kit page: English / Spanish switch, copy buttons, and the list of QR codes. Works without it too
   (the English kit shows, every file is a plain link). */
(() => {
  "use strict";
  // one code per channel; "-es" for Spanish-language material (docs/LINKS.md)
  const TAGS = [
    ["bulletin", "Parish bulletin", "Boletín parroquial"],
    ["flyer", "Flyers and posters", "Volantes y carteles"],
    ["pulpit", "Shown with the announcement (screen or handout)", "Junto al anuncio en Misa (pantalla u hoja)"],
    ["email", "Parish email", "Correo parroquial"],
    ["facebook", "Facebook", "Facebook"],
    ["instagram", "Instagram", "Instagram"],
    ["whatsapp", "WhatsApp groups", "Grupos de WhatsApp"],
    ["youth", "Youth ministry", "Pastoral juvenil"],
    ["ocia", "OCIA (formerly RCIA)", "OICA / RICA"],
    ["school", "Parish school and religious education", "Escuela parroquial y catequesis"],
    ["qr", "Anything else", "Cualquier otro lugar"],
    ["christmas", "Christmas flyer and bulletin insert", "Volante y media hoja de Navidad"],
    ["christmas-social", "Christmas posts on social media", "Publicaciones de Navidad en redes"],
  ];
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  for (const box of $$("[data-qrs]")) {
    const es = box.closest(".L").classList.contains("es");
    box.innerHTML = TAGS.map(([tag, en, sp]) => {
      const t = es ? `${tag}-es` : tag;
      return `<figure class="qritem"><img src="qr/qr-${t}.svg" alt="" width="96" height="96" loading="lazy">
        <figcaption><b>${esc(es ? sp : en)}</b><code>?from=${t}</code>
        <span><a href="qr/qr-${t}.png" download>PNG</a> · <a href="qr/qr-${t}.svg" download>SVG</a>${es ? "" : ` · <a href="qr/qr-${tag}-es.png" download title="Spanish">ES</a>`}</span></figcaption></figure>`;
    }).join("");
  }

  // the Christmas set comes first from November 1 to January 11, when parishes plan and print it; the rest of the
  // year it waits at the end of the page (its section and its link in the contents)
  const md = ((d) => `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)(new Date());
  if (!(md >= "11-01" || md <= "01-11")) for (const n of $$("[data-xmas]")) n.parentElement.append(n);

  // copy a text to the clipboard; the button says it worked
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* older browsers: select and copy */ }
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* not allowed */ }
    ta.remove(); return ok;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".cp"); if (!b) return;
    const es = b.closest(".L").classList.contains("es");
    const ok = await copy(b.parentElement.querySelector(".txt").innerText.trim());
    const label = b.dataset.label || (b.dataset.label = b.textContent);
    b.textContent = ok ? (es ? "Copiado ✓" : "Copied ✓") : (es ? "Selecciónalo y cópialo" : "Select it and copy");
    b.classList.toggle("done", ok);
    clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = label; b.classList.remove("done"); }, 2200);
  });

  // language: "#es" in the address, or a Spanish browser, opens the Spanish kit
  const ids = { en: new Set($$(".L.en [id]").map((n) => n.id)), es: new Set($$(".L.es [id]").map((n) => n.id)) };
  function set(lang, keep) {
    for (const d of $$(".L")) d.hidden = !d.classList.contains(lang);
    for (const b of $$(".lang button")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Kit para parroquias · The Daily Catholic" : "Parish kit · The Daily Catholic";
    if (!keep) history.replaceState(null, "", lang === "es" ? "#es" : location.pathname + location.search);
  }
  const h = location.hash.slice(1);
  const start = h === "es" || ids.es.has(h) ? "es" : h === "en" || ids.en.has(h) ? "en" : (navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en";
  set(start, true);
  if (h && h !== "es" && h !== "en") document.getElementById(h)?.scrollIntoView();
  for (const b of $$(".lang button")) b.addEventListener("click", () => { set(b.dataset.lang); window.scrollTo(0, 0); });
})();
