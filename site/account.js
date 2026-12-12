/* Optional accounts: email + password, so people can keep their progress across devices and after clearing the
   browser. Nothing in the app needs one, and nothing here shows until the sign-in service answers GET api/config
   (before the backend exists that address returns a placeholder, and every account feature stays hidden).

   Sign-in talks to Amazon Cognito's JSON API directly (no SDK). The cloud copy is the same backup as Me → Export
   (habit.js exportData), minus what stays on the device (DEVICE_ONLY). Sync: on sign-in and at the start of each
   session the saved copy is downloaded and merged in (importData, keeping what is here), then the union is
   uploaded; after that, a few seconds after progress changes and when the app goes to the background. The server
   keeps the last upload, which is safe because a device always merges the saved copy before it uploads.

   Tokens live in localStorage "bpm.acct": there is no server session to hold them, and everything else this app
   keeps (the progress itself) already lives in the same storage, so it adds no new exposure. It is left out of
   every backup and of the cloud copy. */
(() => {
  "use strict";
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const H = () => window.BPM_HABIT;
  const count = (e) => { try { window.BPM_COUNT?.event(e); } catch { /* counting is optional */ } };
  const KEY = "bpm.acct", NUDGE = "bpm.acctNudge";
  // Kept on this device only, never in the cloud copy: sign-in tokens and this module's own notes, the first name typed
  // for challenges (the challenge panel promises it stays on the phone), the ZIP code and church searches (location),
  // the reminder time (scheduled on this device), and the language and last page open (this device's own choices).
  const DEVICE_ONLY = [/^bpm\.acct/, /^bpm\.myname$/, /^bpm\.finder$/, /^bpm\.churches\./, /^bpm\.remind$/, /^bpm\.lang$/, /^bpm\.view$/, /^bpm\.readPath$/,
    /^bpm\.gratitude$/, /^bpm\.intentions$/, /^bpm\.rosaryRemind$/]; // what you are grateful for and who you pray for (evening.js) never leave this device
  const deviceOnly = (k) => DEVICE_ONLY.some((r) => r.test(k));
  const MAX = 340 * 1024;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };

  let cfg = null, acct = ls.get(KEY, null);
  if (!acct || typeof acct !== "object" || !acct.refresh) acct = null;
  const save = () => ls.set(KEY, acct);

  /* ---------- the service's ids ---------- */
  const okCfg = (c) => c && typeof c === "object" && /^[a-z]{2}(-[a-z]+)+-\d$/.test(c.region) && /^[\w-]+_[0-9A-Za-z]+$/.test(c.userPoolId) && /^[0-9a-z]{8,64}$/.test(c.clientId);
  async function loadConfig() {
    let text;
    try {
      const r = await fetch("api/config", { cache: "no-store", headers: { accept: "application/json" } });
      if (!r.ok) return { off: true };
      text = await r.text();
    } catch { return { offline: true }; }
    // before the backend exists this is a placeholder (or the site's own page): accounts stay off
    try { const c = JSON.parse(text); if (okCfg(c)) return { region: c.region, userPoolId: c.userPoolId, clientId: c.clientId }; } catch { /* not JSON */ }
    return { off: true };
  }

  /* ---------- Cognito ---------- */
  class AErr extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }
  async function idp(action, body) {
    const c = cfg || acct?.cfg;
    if (!c) throw new AErr("Off");
    let r;
    try {
      r = await fetch(`https://cognito-idp.${c.region}.amazonaws.com/`, { method: "POST", cache: "no-store",
        headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${action}` }, body: JSON.stringify(body) });
    } catch { throw new AErr("Network"); }
    let j = {};
    try { j = await r.json(); } catch { /* empty reply */ }
    if (!r.ok) throw new AErr(String(j.__type || j.code || `Http${r.status}`).split("#").pop(), j.message);
    return j;
  }
  const clientId = () => (cfg || acct?.cfg).clientId;
  function claims(t) {
    try {
      const b = atob(String(t).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (ch) => ch.charCodeAt(0))));
    } catch { return {}; }
  }
  let refreshT = 0;
  function keep(res, email) {
    const p = claims(res.IdToken);
    // updated in place on a refresh, so a sync holding this sign-in carries on with the new tokens
    acct = Object.assign(acct || {}, { email: p.email || email || acct?.email || "", sub: p.sub || acct?.sub, id: res.IdToken, access: res.AccessToken,
      refresh: res.RefreshToken || acct?.refresh, exp: (+p.exp || 0) * 1000 || Date.now() + (+res.ExpiresIn || 3600) * 1000, cfg: cfg || acct?.cfg });
    save();
    // refreshed a few minutes before it runs out, while the app is open; calls refresh it too if this timer slept
    clearTimeout(refreshT);
    refreshT = setTimeout(() => { if (acct && document.visibilityState === "visible") fresh().catch(() => {}); }, Math.max(60e3, acct.exp - Date.now() - 4 * 60e3));
  }
  async function signIn(email, password) {
    const j = await idp("InitiateAuth", { AuthFlow: "USER_PASSWORD_AUTH", ClientId: clientId(), AuthParameters: { USERNAME: email, PASSWORD: password } });
    if (!j.AuthenticationResult) throw new AErr("Challenge");
    acct = null; merged = false; // a new sign-in starts its own record of what the server holds
    keep(j.AuthenticationResult, email);
  }
  let refreshing = null;
  // a valid ID token, refreshed ahead of its expiry
  function fresh(force) {
    if (!acct) return Promise.reject(new AErr("SignedOut"));
    if (!force && acct.exp - Date.now() > 5 * 60e3) return Promise.resolve(acct.id);
    const me = acct;
    refreshing ??= idp("InitiateAuth", { AuthFlow: "REFRESH_TOKEN_AUTH", ClientId: clientId(), AuthParameters: { REFRESH_TOKEN: me.refresh } })
      .then((j) => { if (acct !== me) throw new AErr("SignedOut"); keep(j.AuthenticationResult); return acct.id; })
      .catch((e) => { if (acct === me && e.code === "NotAuthorizedException") ended(); throw e; })
      .finally(() => { refreshing = null; });
    return refreshing;
  }
  // the sign-in ran out or was revoked elsewhere: signed out here, progress stays
  function ended() {
    acct = null; save(); merged = false; clearTimeout(timer); timer = 0;
    note = X("You were signed out. Sign in again to keep saving your progress online.", "Se cerró tu sesión. Vuelve a entrar para seguir guardando tu progreso en línea.");
    repaint();
  }

  /* ---------- the cloud copy ---------- */
  async function api(method, body, opt = {}) {
    const go = async (force) => {
      const tok = await fresh(force);
      return fetch("api/progress", { method, cache: "no-store", keepalive: !!opt.keepalive,
        headers: { "x-bpm-token": `Bearer ${tok}`, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) }, body });
    };
    let r;
    try { r = await go(false); if (r.status === 401) r = await go(true); } catch (e) { throw e instanceof AErr ? e : new AErr("Network"); }
    if (!r.ok) throw new AErr(r.status === 413 ? "TooLarge" : `Http${r.status}`);
    try { return JSON.parse(await r.text()); } catch { throw new AErr("Http"); }
  }
  function cloudCopy() {
    const d = H().exportData(), keys = {};
    for (const [k, v] of Object.entries(d.keys)) if (!deviceOnly(k)) keys[k] = v;
    return { ...d, keys };
  }
  // a short fingerprint of a set of keys, to skip uploads that would change nothing
  function fp(keys) {
    const s = JSON.stringify(Object.keys(keys).sort().map((k) => [k, keys[k]]));
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return `${(h >>> 0).toString(36)}.${s.length}`;
  }

  let merged = false, lastPull = 0, timer = 0, chain = Promise.resolve(), state = "", note = "", paused = false;
  // one sync at a time; pull = download and merge first (always before the first upload of a session)
  function sync(opt = {}) {
    const run = chain.then(() => doSync(opt));
    chain = run.catch(() => {});
    return run;
  }
  async function doSync({ pull, flush } = {}) {
    const me = acct;
    if (!me || !H() || paused) return;
    pull = pull || !merged || (!flush && Date.now() - lastPull > 30e3);
    setState("saving");
    try {
      if (pull) {
        const got = await api("GET");
        if (acct !== me) return;
        const inc = got?.data?.keys && typeof got.data.keys === "object" ? got.data.keys : null, keys = {};
        if (inc) for (const [k, v] of Object.entries(inc)) if (typeof v === "string" && !deviceOnly(k)) keys[k] = v;
        me.fp = inc ? fp(keys) : ""; // what the server holds now
        const before = fp(cloudCopy().keys);
        if (Object.keys(keys).length) H().importData({ app: "the-daily-catholic", v: got.data.v, keys }, { prefer: "local" });
        merged = true; lastPull = Date.now(); save();
        // the other device's days arrived: draw Me again if it is open (other pages pick them up when next shown)
        if (fp(cloudCopy().keys) !== before && document.body.classList.contains("on-me") && !$("#panel")?.contains(document.activeElement)) window.dispatchEvent(new Event("hashchange"));
      }
      const copy = cloudCopy(), f = fp(copy.keys);
      if (f !== me.fp && Object.keys(copy.keys).length) {
        const body = JSON.stringify(copy);
        if (body.length > MAX) throw new AErr("TooLarge");
        await api("PUT", body, { keepalive: flush && body.length < 60000 });
        if (acct !== me) return;
        me.fp = f;
      }
      me.saved = Date.now(); save();
      setState("saved");
    } catch (e) {
      if (acct === me) setState(e.code === "TooLarge" ? "big" : "error");
      throw e;
    }
  }
  function schedule(ms = 4000) {
    if (!acct || !cfg || paused) return;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; sync().catch(() => {}); }, ms);
  }
  window.addEventListener("bpm:saved", () => schedule());
  document.addEventListener("visibilitychange", () => {
    if (!acct || !cfg) return;
    if (document.visibilityState === "hidden") { if (timer) { clearTimeout(timer); timer = 0; sync({ flush: true }).catch(() => {}); } }
    else if (Date.now() - lastPull > 5 * 60e3) sync({ pull: true }).catch(() => {}); // another device may have added days
  });

  /* ---------- words ---------- */
  function errText(e) {
    switch (e?.code) {
      case "UsernameExistsException": return X("There is already an account with this email.", "Ya existe una cuenta con este correo.");
      case "CodeMismatchException": return X("That code doesn't match. Check the latest email and try again.", "Ese código no coincide. Revisa el correo más reciente e inténtalo de nuevo.");
      case "ExpiredCodeException": return X("That code has expired. We sent you a new one.", "Ese código ha caducado. Te enviamos uno nuevo.");
      case "NotAuthorizedException": case "UserNotFoundException": return X("The email or password is not right. Try again, or reset your password.", "El correo o la contraseña no son correctos. Inténtalo de nuevo o restablece tu contraseña.");
      case "InvalidPasswordException": return X("Use a password of at least 8 characters.", "Usa una contraseña de al menos 8 caracteres.");
      case "InvalidParameterException": return X("Please check the email address and password.", "Revisa el correo y la contraseña.");
      case "LimitExceededException": case "TooManyRequestsException": case "TooManyFailedAttemptsException":
        return X("Too many tries for now. Please wait a few minutes and try again.", "Demasiados intentos por ahora. Espera unos minutos y vuelve a intentarlo.");
      case "CodeDeliveryFailureException": return X("We couldn't send the email just now. Please try again in a little while.", "No pudimos enviar el correo ahora. Inténtalo de nuevo en un rato.");
      case "Network": return X("No connection. Check your internet and try again.", "Sin conexión. Revisa tu internet y vuelve a intentarlo.");
      default: return X("Something went wrong. Please try again.", "Algo salió mal. Inténtalo de nuevo.");
    }
  }
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 6e4);
    if (m < 1) return X("just now", "hace un momento");
    if (m < 60) return X(`${m} min ago`, `hace ${m} min`);
    return new Date(t).toLocaleString(window.I18N?.locale?.() || undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  };
  function stateText() {
    if (state === "saving") return X("Saving…", "Guardando…");
    if (state === "error") return X("Couldn't save just now. We'll try again.", "No se pudo guardar ahora. Lo intentaremos de nuevo.");
    if (state === "big") return X("Your progress is too large to save online. Export a backup instead.", "Tu progreso es demasiado grande para guardarlo en línea. Exporta una copia.");
    return acct?.saved ? X(`Saved ${ago(acct.saved)}`, `Guardado ${ago(acct.saved)}`) : "";
  }
  function setState(s) { state = s; const el = $("#acstate"); if (el) el.textContent = stateText(); }

  /* ---------- Me: the invitation and the settings row ---------- */
  const ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5h10a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 7.100 9.200 4.700 4.700 0 0 0 7 18.500z"/><path d="M12 15.500v-5M9.800 12.600 12 10.400l2.200 2.200"/></svg>`;
  const nudge = () => ({ n: 0, last: 0, card: 0, ...ls.get(NUDGE, {}) });
  function paint(root = document) {
    const row = $("#account", root), inv = $("#acctinvite", root);
    if (!row) return;
    if (!cfg) { row.hidden = true; if (inv) inv.hidden = true; return; }
    row.hidden = false;
    const bn = $("#bnote", root);
    if (acct) {
      row.innerHTML = `<b>${X("Your account", "Tu cuenta")}</b>
        <p class="qmeta">${X(`Signed in as <span class="acmail">${esc(acct.email)}</span>. Your progress is saved to your account automatically.`, `Sesión iniciada como <span class="acmail">${esc(acct.email)}</span>. Tu progreso se guarda en tu cuenta automáticamente.`)}</p>
        <p class="qmeta acstate" id="acstate" aria-live="polite">${esc(stateText())}</p>
        <div class="gbtns"><button class="ghost" data-acct="signout">${X("Sign out", "Cerrar sesión")}</button><button class="ghost acdanger" data-acct="delete">${X("Delete my account", "Eliminar mi cuenta")}</button></div>`;
      if (bn) bn.textContent = X("Your progress is on this device and saved to your account. You can also keep a file of it.", "Tu progreso está en este dispositivo y guardado en tu cuenta. También puedes guardar un archivo.");
    } else {
      row.innerHTML = `<b>${X("Save your progress", "Guarda tu progreso")}</b>
        <p class="qmeta">${X("Optional. With a free account your days, saints, books and game results are kept safe, and come back on any phone or computer you sign in on.", "Opcional. Con una cuenta gratuita tus días, santos, libros y resultados de juegos quedan a salvo, y vuelven en cualquier teléfono o computadora donde inicies sesión.")}</p>
        ${note ? `<p class="qmeta acnote" role="status">${esc(note)}</p>` : ""}
        <div class="gbtns"><button class="qnext" data-acct="signup">${X("Create an account", "Crear una cuenta")}</button><button class="ghost" data-acct="signin">${X("Sign in", "Iniciar sesión")}</button></div>`;
    }
    if (!inv) return;
    const s = H()?.summary?.() || {};
    inv.hidden = !!acct || !!nudge().card || !s.total;
    if (!inv.hidden) inv.innerHTML = `<section class="tcard acinvite"><span class="acico">${ICON}</span>
      <div><h2>${X("Keep your days safe", "Guarda tus días")}</h2>
      <p>${X("Everything you earn here lives on this device. A free account keeps it if you change phones or clear your browser. It's optional, and the app works the same without one.", "Todo lo que ganas aquí vive en este dispositivo. Una cuenta gratuita lo conserva si cambias de teléfono o borras el navegador. Es opcional, y la app funciona igual sin ella.")}</p>
      <div class="gbtns"><button class="qnext" data-acct="signup">${X("Save my progress", "Guardar mi progreso")}</button><button class="ghost" data-acct="signin">${X("I have an account", "Ya tengo cuenta")}</button></div></div>
      <button class="acx" data-acct="hidecard" aria-label="${X("Not now", "Ahora no")}">×</button></section>`;
  }
  function repaint() { if ($("#account")) paint(document); }

  // after a game or a finished Start today, now and then: a small note that can be waved away. Never a wall.
  function maybeNudge(kind) {
    if (!cfg || acct || !["game", "flow"].includes(kind) || $(".acnudge")) return;
    const n = nudge(), s = H()?.summary?.() || {};
    if (n.n >= 3 || Date.now() - n.last < 5 * 864e5 || (s.total || 0) < 2) return;
    setTimeout(() => {
      if (acct || $(".acnudge") || !$("#panel")?.hidden) return;
      ls.set(NUDGE, { ...nudge(), n: n.n + 1, last: Date.now() });
      const el = document.createElement("div");
      el.className = "acnudge"; el.setAttribute("role", "status");
      el.innerHTML = `<span class="acico">${ICON}</span><p><b>${X("Save your progress?", "¿Guardar tu progreso?")}</b> ${X(`${H().nDays(s.total)} with God so far. A free account keeps them safe on any device.`, `${H().nDays(s.total)} con Dios hasta ahora. Una cuenta gratuita los guarda en cualquier dispositivo.`)}</p>
        <div class="gbtns"><button class="qnext" data-acct="signup">${X("Save my progress", "Guardar mi progreso")}</button><button class="ghost" data-acct="later">${X("Not now", "Ahora no")}</button></div>`;
      document.body.append(el);
    }, 1500);
  }
  window.addEventListener("bpm:habit", (e) => maybeNudge(e.detail?.kind));
  window.addEventListener("hashchange", () => $(".acnudge")?.remove());

  /* ---------- the dialog (in the app's sheet) ---------- */
  let opener = null, mem = { email: "", password: "" }, step = "", watching = false;
  const field = (id, label, type, ac, extra = "") => `<label for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}" autocomplete="${ac}" ${extra}>`;
  const pw = (ac, label) => `${field("acpw", label, "password", ac, 'required minlength="8" aria-describedby="acpwhint"')}
    <span class="achint" id="acpwhint">${X("At least 8 characters.", "Al menos 8 caracteres.")}</span>
    <label class="acshow"><input type="checkbox" id="acshowpw"> ${X("Show password", "Mostrar contraseña")}</label>`;
  const emailField = () => field("acemail", X("Email", "Correo electrónico"), "email", "username", `required inputmode="email" autocapitalize="off" spellcheck="false" value="${esc(mem.email)}"`);
  const codeField = () => field("accode", X("6-digit code", "Código de 6 dígitos"), "text", "one-time-code", 'required inputmode="numeric" pattern="[0-9]*" maxlength="6" class="accode"');
  const errBox = `<p class="acerr" id="acerr" role="alert" aria-live="assertive"></p>`;
  const link = (to, text) => `<button type="button" class="aclink" data-acct="${to}">${text}</button>`;
  function stepHtml(s, msg) {
    const em = `<b class="acmail">${esc(mem.email)}</b>`;
    const top = (title, lede) => `<span class="eyebrow">${X("Your account", "Tu cuenta")}</span><h2 tabindex="-1">${title}</h2>${lede ? `<p class="lede">${lede}</p>` : ""}${msg ? `<p class="acok" role="status">${esc(msg)}</p>` : ""}`;
    switch (s) {
      case "signup": return `${top(X("Save your progress", "Guarda tu progreso"), X("Create a free account with your email. Your days with God, saints, books and game results are saved, and come back on any device you sign in on.", "Crea una cuenta gratuita con tu correo. Tus días con Dios, santos, libros y resultados de juegos se guardan y vuelven en cualquier dispositivo donde inicies sesión."))}
        <form class="acform" data-step="signup" novalidate>${emailField()}${pw("new-password", X("Choose a password", "Elige una contraseña"))}${errBox}
        <button class="qnext" type="submit">${X("Create account", "Crear cuenta")}</button></form>
        <p class="acalt">${X("Already have an account?", "¿Ya tienes una cuenta?")} ${link("signin", X("Sign in", "Inicia sesión"))}</p>
        <p class="gfoot">${X("We use your email only to sign you in and send your codes. What you pray for is never collected.", "Usamos tu correo solo para iniciar sesión y enviarte códigos. Nunca recopilamos por qué oras.")} <a href="#privacy">${X("Privacy", "Privacidad")}</a></p>`;
      case "signin": return `${top(X("Sign in", "Iniciar sesión"), X("Your saved progress joins what is on this device. Nothing here is lost.", "Tu progreso guardado se une a lo que hay en este dispositivo. No se pierde nada."))}
        <form class="acform" data-step="signin" novalidate>${emailField()}${field("acpw", X("Password", "Contraseña"), "password", "current-password", "required")}
        <label class="acshow"><input type="checkbox" id="acshowpw"> ${X("Show password", "Mostrar contraseña")}</label>${errBox}
        <button class="qnext" type="submit">${X("Sign in", "Iniciar sesión")}</button></form>
        <p class="acalt">${link("forgot", X("Forgot your password?", "¿Olvidaste tu contraseña?"))}</p>
        <p class="acalt">${X("New here?", "¿Eres nuevo?")} ${link("signup", X("Create an account", "Crea una cuenta"))}</p>`;
      case "verify": return `${top(X("Check your email", "Revisa tu correo"), X(`We sent a 6-digit code to ${em}. It can take a minute; look in spam or junk too.`, `Enviamos un código de 6 dígitos a ${em}. Puede tardar un minuto; revisa también el correo no deseado.`))}
        <form class="acform" data-step="verify" novalidate>${codeField()}${errBox}<button class="qnext" type="submit">${X("Verify", "Verificar")}</button></form>
        <p class="acalt">${link("resend", X("Send a new code", "Enviar un código nuevo"))}</p>`;
      case "forgot": return `${top(X("Reset your password", "Restablecer la contraseña"), X("We'll email you a code to choose a new password.", "Te enviaremos un código por correo para elegir una contraseña nueva."))}
        <form class="acform" data-step="forgot" novalidate>${emailField()}${errBox}<button class="qnext" type="submit">${X("Send code", "Enviar código")}</button></form>
        <p class="acalt">${link("signin", X("Back to sign in", "Volver a iniciar sesión"))}</p>`;
      case "reset": return `${top(X("Choose a new password", "Elige una contraseña nueva"), X(`If ${em} has an account, a 6-digit code is on its way. Enter it with your new password.`, `Si ${em} tiene una cuenta, un código de 6 dígitos va en camino. Escríbelo con tu contraseña nueva.`))}
        <form class="acform" data-step="reset" novalidate>${codeField()}${pw("new-password", X("New password", "Contraseña nueva"))}${errBox}
        <button class="qnext" type="submit">${X("Save new password", "Guardar contraseña")}</button></form>
        <p class="acalt">${link("resendreset", X("Send a new code", "Enviar un código nuevo"))}</p>`;
      case "done": return `${top(X("Your progress is saved", "Tu progreso está guardado"), X(`Signed in as ${em}. From now on your progress is saved automatically. Sign in with the same email on another device to bring it there.`, `Sesión iniciada como ${em}. Desde ahora tu progreso se guarda automáticamente. Inicia sesión con el mismo correo en otro dispositivo para llevarlo allí.`))}
        <div class="gbtns"><button class="qnext" data-acct="close">${X("Done", "Listo")}</button></div>`;
      case "delete": return `${top(X("Delete your account?", "¿Eliminar tu cuenta?"), X(`This deletes the account for ${em} and the copy of your progress saved online. It can't be undone.`, `Esto elimina la cuenta de ${em} y la copia de tu progreso guardada en línea. No se puede deshacer.`))}
        <p>${X("Your progress on this device stays here. You can export a backup of it first.", "Tu progreso en este dispositivo se queda aquí. Puedes exportar una copia antes.")}</p>${errBox}
        <div class="gbtns"><button class="qnext acdanger" data-acct="deletenow">${X("Delete my account", "Eliminar mi cuenta")}</button><button class="ghost" data-acct="close">${X("Cancel", "Cancelar")}</button></div>`;
      case "deleted": return `${top(X("Your account is deleted", "Tu cuenta fue eliminada"), X("Your account and the progress saved online are gone. Everything on this device is still here.", "Tu cuenta y el progreso guardado en línea ya no existen. Todo lo que hay en este dispositivo sigue aquí."))}
        <div class="gbtns"><button class="qnext" data-acct="close">${X("Done", "Listo")}</button></div>`;
      default: return "";
    }
  }
  function show(s, msg) {
    const C = window.BPM;
    if (!C?.sheet) return;
    const panel = $("#panel"), wasOpen = !panel.hidden && $("#pbody .acsheet");
    if (!wasOpen) opener = document.activeElement;
    step = s;
    C.sheet(`<div class="sheet acsheet">${stepHtml(s, msg)}</div>`);
    // the first empty field (or the heading) takes focus, so a screen reader starts at the new step
    const empty = [...document.querySelectorAll("#pbody .acform input:not([type=checkbox])")].find((i) => !i.value);
    (empty || $("#pbody h2"))?.focus({ preventScroll: true });
    watch();
  }
  // when the sheet closes: forget the password, and put focus back where it was
  function watch() {
    if (watching) return; watching = true;
    new MutationObserver(() => {
      if (!$("#panel").hidden) return;
      if (step) { step = ""; mem.password = ""; if (opener?.isConnected) opener.focus({ preventScroll: true }); opener = null; }
    }).observe($("#panel"), { attributes: true, attributeFilter: ["hidden"] });
  }
  const close = () => $("#pclose")?.click();
  const fail = (t) => { const el = $("#acerr"); if (el) { el.textContent = t; } };
  const busy = (form, on) => form?.querySelectorAll("button, input").forEach((el) => { el.disabled = on; });
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  async function afterSignIn(created) {
    count(created ? "account/created" : "account/signin");
    note = "";
    let msg = "";
    try { await sync({ pull: true }); } catch { msg = X("Signed in. Your saved progress could not be reached yet; we'll keep trying.", "Sesión iniciada. Aún no pudimos llegar a tu progreso guardado; lo seguiremos intentando."); }
    mem.password = "";
    repaint();
    window.dispatchEvent(new Event("hashchange")); // the page draws again with the merged progress
    if (step) show("done", msg);
  }

  async function submit(form) {
    const s = form.dataset.step, v = (id) => $(`#${id}`, form)?.value ?? "";
    const email = v("acemail").trim().toLowerCase(), password = v("acpw"), code = v("accode").replace(/\D/g, "");
    if (s === "signup" || s === "signin" || s === "forgot") {
      mem.email = email;
      if (!validEmail(email)) { fail(X("Please enter a valid email address.", "Escribe un correo válido.")); $("#acemail", form).focus(); return; }
    }
    if ((s === "signup" || s === "reset") && password.length < 8) { fail(X("Use a password of at least 8 characters.", "Usa una contraseña de al menos 8 caracteres.")); $("#acpw", form).focus(); return; }
    if (s === "signin" && !password) { fail(X("Please enter your password.", "Escribe tu contraseña.")); $("#acpw", form).focus(); return; }
    if ((s === "verify" || s === "reset") && code.length !== 6) { fail(X("Enter the 6-digit code from the email.", "Escribe el código de 6 dígitos del correo.")); $("#accode", form).focus(); return; }
    fail(""); busy(form, true);
    try {
      if (s === "signup") {
        mem.password = password;
        await idp("SignUp", { ClientId: clientId(), Username: email, Password: password, UserAttributes: [{ Name: "email", Value: email }] });
        return show("verify");
      }
      if (s === "verify") {
        await idp("ConfirmSignUp", { ClientId: clientId(), Username: mem.email, ConfirmationCode: code });
        if (!mem.password) return show("signin", X("Your email is verified. Sign in to finish.", "Tu correo está verificado. Inicia sesión para terminar."));
        await signIn(mem.email, mem.password);
        return await afterSignIn(true);
      }
      if (s === "signin") {
        mem.password = password;
        try { await signIn(email, password); } catch (e) {
          if (e.code !== "UserNotConfirmedException") throw e;
          await idp("ResendConfirmationCode", { ClientId: clientId(), Username: email }).catch(() => {});
          return show("verify", X("Your email isn't verified yet. We sent you a new code.", "Tu correo aún no está verificado. Te enviamos un código nuevo."));
        }
        return await afterSignIn(false);
      }
      if (s === "forgot") {
        await idp("ForgotPassword", { ClientId: clientId(), Username: email });
        return show("reset");
      }
      if (s === "reset") {
        await idp("ConfirmForgotPassword", { ClientId: clientId(), Username: mem.email, ConfirmationCode: code, Password: password });
        mem.password = password;
        await signIn(mem.email, password);
        return await afterSignIn(false);
      }
    } catch (e) {
      busy(form, false);
      if (e.code === "ExpiredCodeException") {
        if (s === "verify") await idp("ResendConfirmationCode", { ClientId: clientId(), Username: mem.email }).catch(() => {});
        if (s === "reset") await idp("ForgotPassword", { ClientId: clientId(), Username: mem.email }).catch(() => {});
      }
      if (e.code === "UsernameExistsException") {
        fail(errText(e));
        const el = $("#acerr"); el?.insertAdjacentHTML("beforeend", ` ${link("signin", X("Sign in instead", "Inicia sesión"))}`);
      } else fail(errText(e));
      const bad = e.code === "CodeMismatchException" || e.code === "ExpiredCodeException" ? "#accode" : e.code === "InvalidPasswordException" ? "#acpw" : null;
      if (bad && $(bad, form)) { $(bad, form).value = ""; $(bad, form).focus(); }
    }
  }

  async function signOut() {
    const me = acct;
    if (!me) return;
    if (timer) { clearTimeout(timer); timer = 0; await Promise.race([sync({ flush: true }).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); }
    acct = null; save(); merged = false; clearTimeout(refreshT);
    idp("GlobalSignOut", { AccessToken: me.access }).catch(() => {}); // best effort: the tokens are gone from here either way
    note = X("Signed out. Your progress stays on this device.", "Sesión cerrada. Tu progreso se queda en este dispositivo.");
    repaint();
    $("#account [data-acct=signin]")?.focus();
  }

  async function deleteAccount(btn) {
    const me = acct;
    if (!me) return close();
    btn.disabled = true; fail("");
    try {
      clearTimeout(timer); timer = 0;
      await chain; // a save under way finishes first, and none starts until this is over
      paused = true;
      await api("DELETE");
      await fresh(); // DeleteUser takes an access token that is still valid
      await idp("DeleteUser", { AccessToken: acct.access });
      acct = null; save(); merged = false; paused = false; clearTimeout(refreshT); note = "";
      count("account/deleted");
      repaint();
      show("deleted");
    } catch (e) {
      btn.disabled = false;
      paused = false; // if only the online copy went, the next save puts it back; the person can simply try again
      fail(e.code === "Network" ? errText(e) : X("We couldn't delete your account just now. Please try again.", "No pudimos eliminar tu cuenta ahora. Inténtalo de nuevo."));
    }
  }

  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.(".acform");
    if (!f) return;
    e.preventDefault(); submit(f);
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "acshowpw") return;
    const p = $("#acpw"); if (p) p.type = e.target.checked ? "text" : "password";
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-acct]");
    if (!b || !cfg) return;
    const a = b.dataset.acct;
    const em = $("#acemail")?.value?.trim().toLowerCase();
    if (em) mem.email = em;
    if (["signup", "signin", "forgot"].includes(a)) { $(".acnudge")?.remove(); return show(a); }
    if (a === "later") { b.closest(".acnudge")?.remove(); return; }
    if (a === "hidecard") { ls.set(NUDGE, { ...nudge(), card: 1 }); repaint(); $("#account [data-acct]")?.focus({ preventScroll: true }); return; }
    if (a === "close") return close();
    if (a === "signout") return signOut();
    if (a === "delete") { mem.email = acct?.email || ""; return show("delete"); }
    if (a === "deletenow") return deleteAccount(b);
    if (a === "resend" || a === "resendreset") {
      b.disabled = true;
      const p = a === "resend" ? idp("ResendConfirmationCode", { ClientId: clientId(), Username: mem.email }) : idp("ForgotPassword", { ClientId: clientId(), Username: mem.email });
      p.then(() => { const ok = $("#pbody .acok") || Object.assign(document.createElement("p"), { className: "acok" }); ok.setAttribute("role", "status"); ok.textContent = X("A new code is on its way.", "Un código nuevo va en camino."); $("#pbody .acform")?.before(ok); fail(""); })
        .catch((err) => fail(errText(err))).finally(() => { setTimeout(() => { b.disabled = false; }, 20e3); });
    }
  });

  /* ---------- start: only once the service answers ---------- */
  async function boot() {
    const c = await loadConfig();
    if (c.region) {
      cfg = c;
      // the sign-in service was rebuilt: the old sign-in cannot work any more
      if (acct && acct.cfg && (acct.cfg.userPoolId !== c.userPoolId || acct.cfg.clientId !== c.clientId)) { acct = null; save(); }
      if (acct) { acct.cfg = c; save(); }
    } else if (c.offline && acct?.cfg) cfg = acct.cfg; // offline and signed in: keep showing the account; it saves when back online
    if (!cfg) return; // no accounts here (yet): nothing shows, nothing else changes
    repaint();
    if (acct) {
      if (acct.exp) keep({ IdToken: acct.id, AccessToken: acct.access }); // re-arm the refresh timer
      sync({ pull: true }).catch(() => {});
    }
  }
  window.addEventListener("online", () => { if (acct && cfg && !merged) sync({ pull: true }).catch(() => {}); });
  if (document.readyState === "complete") setTimeout(boot, 0); else window.addEventListener("load", () => setTimeout(boot, 0), { once: true });

  window.BPM_ACCOUNT = { paint, signedIn: () => !!(cfg && acct), _sync: sync, _state: () => ({ cfg, acct, merged }), _cloudCopy: cloudCopy };
})();
