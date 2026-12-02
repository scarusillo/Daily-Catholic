/* Visit counting with GoatCounter (goatcounter.com): no cookies, nothing stored on the device, no personal data.
   Sends only the page name, the referring site on arrival, the screen size and the language. Off until a code is set in config.js. */
(() => {
  const code = (window.BPM_CONFIG?.goatcounter || "").trim();
  const off = !/^[a-z0-9-]+$/i.test(code) || navigator.webdriver || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === "file:";
  let last = null, first = true;
  function send(params) {
    if (off) return;
    const q = new URLSearchParams({ ...params, s: `${screen.width},${screen.height},${window.devicePixelRatio || 1}`, rnd: Math.random().toString(36).slice(2, 8) });
    try { const img = new Image(); img.referrerPolicy = "no-referrer"; img.src = `https://${code}.goatcounter.com/count?${q}`; } catch { /* counting never gets in the way */ }
  }
  // a page view; the same page twice in a row (a tap on the view already open) counts once
  function page(path, title) {
    path = "/" + String(path || "").replace(/^\/+/, "");
    if (path === last) return;
    last = path;
    const p = { p: path, t: title || path.slice(1) || "today" };
    if (first) { first = false; let r = ""; try { const u = new URL(document.referrer); if (u.host !== location.host) r = u.origin + u.pathname; } catch { /* no referrer */ } if (r) p.r = r; }
    send(p);
  }
  // an event, e.g. "game/loaves/won", "share/story"
  function event(name, title) { send({ p: String(name), t: title || String(name), e: "true" }); }
  window.BPM_COUNT = { page, event, on: !off };
})();
