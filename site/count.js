/* Visit counting with GoatCounter (goatcounter.com): no cookies, nothing stored on the device, no personal data.
   Sends only the page name, the referring site on arrival, the screen size and the language. Off until a code is set in config.js.
   Tagged links: "?from=bulletin" (or "?utm_source=bulletin") says which channel brought the visit (a bulletin, a flyer, an
   email…; the list is in docs/LINKS.md). The tag is sent once per visit as the referrer and campaign of the first page view
   and as the event "from/<tag>", then taken out of the address so a bookmark or a shared link doesn't carry it on. */
(() => {
  const code = (window.BPM_CONFIG?.goatcounter || "").trim();
  const off = !/^[a-z0-9-]+$/i.test(code) || navigator.webdriver || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === "file:";
  let last = null, first = true, from = "", tag = "";
  try {
    const q = new URLSearchParams(location.search);
    const raw = (q.get("from") || q.get("utm_source") || "").trim().toLowerCase();
    if (/^[a-z0-9-]{1,32}$/.test(raw)) from = tag = raw;
    const drop = [...new Set(q.keys())].filter((k) => k === "from" || /^utm_/.test(k));
    if (drop.length) {
      drop.forEach((k) => q.delete(k));
      const rest = q.toString(); // any other query stays; the hash (the page, a challenge) is kept as it is
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
    // once per visit: opening the same tagged link again in this tab is not a second arrival
    if (tag) { try { if (sessionStorage.getItem("bpm.from") === tag) tag = ""; else sessionStorage.setItem("bpm.from", tag); } catch { /* no session storage: count it */ } }
  } catch { /* an odd address: nothing to read */ }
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
    if (first) {
      first = false; let r = "";
      try { const u = new URL(document.referrer); if (u.host !== location.host) r = u.origin + u.pathname; } catch { /* no referrer */ }
      // a tagged link: GoatCounter lists the tag under Campaigns (from the query) and under Referrers (from r)
      if (tag) { r = tag; p.q = "?utm_campaign=" + tag; }
      if (r) p.r = r;
    }
    send(p);
  }
  // an event, e.g. "game/loaves/won", "share/story"
  function event(name, title) { send({ p: String(name), t: title || String(name), e: "true" }); }
  if (tag) event("from/" + tag);
  // from: the tag this page was opened with (a "-es" tag opens the app in Spanish the first time)
  window.BPM_COUNT = { page, event, on: !off, from };
})();
