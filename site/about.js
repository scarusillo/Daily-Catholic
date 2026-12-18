/* About (our promise, privacy, credits & licenses, support) and My Parish (parish edition pilot). */
(() => {
  "use strict";
  const C = () => window.BPM;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const X = (en, es) => (window.I18N?.lang === "es" ? es : en);
  const L = (o) => window.I18N.L(o);
  const CFG = () => window.BPM_CONFIG || {};

  /* ---------- About ---------- */
  function renderAbout(root) {
    const cfg = CFG();
    root.innerHTML = `<div class="game guide about">
      <div class="ghead"><h1>${X("Our promise", "Nuestra promesa")}</h1></div>
      <p class="lede">${X("The Daily Catholic is a free companion for praying, reading Scripture and living the faith, in English and Spanish.", "The Daily Catholic es un compañero gratuito para orar, leer la Escritura y vivir la fe, en inglés y en español.")}</p>
      <ul class="promises">
        <li><b>${X("Free to pray, forever.", "Gratis para orar, siempre.")}</b> ${X("Prayers, readings, the Rosary, Confession help and the daily games will never be behind a paywall.", "Las oraciones, las lecturas, el Rosario, la ayuda para confesarse y los juegos diarios nunca estarán detrás de un pago.")}</li>
        <li><b>${X("No account needed, no tracking.", "Sin cuenta obligatoria, sin rastreo.")}</b> ${X("You never have to sign up. Your progress, streaks and checklists stay on your own device, unless you choose to create an optional account to keep a copy of them safe across devices. We don't collect what you pray for.", "Nunca tienes que registrarte. Tu progreso, tus rachas y tus listas se quedan en tu propio dispositivo, a menos que decidas crear una cuenta opcional para guardar una copia segura entre dispositivos. No recopilamos por qué oras.")}</li>
        <li><b>${X("No ads.", "Sin anuncios.")}</b> ${X("Nothing is sold to advertisers, and nothing interrupts your prayer.", "No vendemos nada a anunciantes y nada interrumpe tu oración.")}</li>
        <li><b>${X("No celebrity or political sponsors.", "Sin patrocinadores famosos ni políticos.")}</b> ${X("Just Scripture, the Church's calendar and the prayers of the Church.", "Solo la Escritura, el calendario de la Iglesia y sus oraciones.")}</li>
        <li><b>${X("Faithful to the Church.", "Fiel a la Iglesia.")}</b> ${X("The 73-book Catholic Bible and content written to follow the Catechism and the Magisterium.", "La Biblia católica de 73 libros y contenido escrito para seguir el Catecismo y el Magisterio.")}${cfg.reviewedBy ? ` ${X("Content reviewed by", "Contenido revisado por")} ${esc(cfg.reviewedBy)}.` : ` ${X("A priest's review of the content is under way; if you spot an error, please tell us.", "Un sacerdote está revisando el contenido; si encuentras un error, avísanos.")}`}</li>
        <li><b>${X("Works offline.", "Funciona sin conexión.")}</b> ${X("Once installed on your phone, prayers, readings and games keep working without a signal.", "Una vez instalada en tu teléfono, las oraciones, las lecturas y los juegos funcionan sin señal.")}</li>
      </ul>

      ${cfg.donateUrl ? `<section class="tsec support"><h2>${X("Support this ministry", "Apoya este ministerio")}</h2>
        <p>${X("The Daily Catholic is kept free by people who give. If it helps you pray, consider a gift. Nothing is unlocked by giving; it simply keeps the lights on for everyone.", "The Daily Catholic se mantiene gratis gracias a quienes donan. Si te ayuda a orar, considera hacer un donativo. Donar no desbloquea nada; simplemente mantiene la luz encendida para todos.")}</p>
        <a class="qnext" href="${esc(cfg.donateUrl)}" target="_blank" rel="noopener">${X("Give", "Donar")}</a></section>` : ""}

      <section class="tsec"><h2>${X("For parishes and schools", "Para parroquias y escuelas")}</h2>
        <p>${X("Parishes can have their own page here with Mass and confession times, announcements and events. Catholic schools and religious-education programs can use the journeys and games in class.", "Las parroquias pueden tener aquí su propia página con horarios de Misa y confesión, avisos y eventos. Las escuelas católicas y los programas de catequesis pueden usar los caminos y juegos en clase.")}
        ${cfg.contactEmail ? `${X("Write to", "Escribe a")} <span class="sel">${esc(cfg.contactEmail)}</span>.` : ""}</p>
        <a class="chip" href="#myparish">${X("See the parish page", "Ver la página parroquial")}</a>
        <p class="qmeta kitlink"><a href="${window.Capacitor ? esc((cfg.siteUrl || "https://thedailycatholicapp.com/") + "kit/index.html") : "kit/index.html"}${X("", "#es")}" target="_blank" rel="noopener">${X("For parishes: free flyer and bulletin kit", "Para parroquias: volante y avisos para el boletín, gratis")}</a></p></section>

      <section class="tsec" id="privacy"><h2>${X("Privacy policy", "Política de privacidad")}</h2>
        <p>${X("Last updated: December 18, 2026.", "Última actualización: 18 de diciembre de 2026.")}</p>
        <ul class="know">
          <li>${X("Everything in the app works without an account, and we do not ask for your name. An account is optional; if you create one, we ask only for your email address and a password.", "Todo en la app funciona sin cuenta, y no pedimos tu nombre. La cuenta es opcional; si creas una, solo pedimos tu correo electrónico y una contraseña.")}</li>
          <li>${X("Your settings, game results, streaks, journey progress and checklists are stored in your browser's local storage on your device. Without an account they are never sent to us. Clearing your browser data deletes them.", "Tu configuración, resultados de juegos, rachas, progreso en los caminos y listas se guardan en el almacenamiento local de tu navegador, en tu dispositivo. Sin cuenta, nunca nos llegan. Si borras los datos del navegador, se eliminan.")}</li>
          <li>${X("Your days with God, collections and backup work the same way: they are kept on your device, a backup is a file you save yourself, and reminders in the phone app are scheduled on the phone itself. Shared results and pictures go only where you choose to send them.", "Tus días con Dios, tus colecciones y la copia de seguridad funcionan igual: se guardan en tu dispositivo, la copia es un archivo que guardas tú, y los recordatorios de la app se programan en el propio teléfono. Los resultados e imágenes que compartes van solo adonde tú decides enviarlos.")}</li>
          <li>${X("Optional account: if you create one, we keep your email address and a copy of your progress (days with God, saints met, books heard, game results, reading-plan and checklist progress, and app settings) so it comes back on any device where you sign in. It is stored with Amazon Web Services in the United States: Amazon Cognito handles sign-in (we never see your password) and the progress copy is kept in a database only this app can read.", "Cuenta opcional: si creas una, guardamos tu correo electrónico y una copia de tu progreso (días con Dios, santos conocidos, libros escuchados, resultados de juegos, avance en los planes de lectura y en las listas, y ajustes de la app) para que vuelva en cualquier dispositivo donde inicies sesión. Se guarda con Amazon Web Services en los Estados Unidos: Amazon Cognito gestiona el inicio de sesión (nunca vemos tu contraseña) y la copia del progreso se guarda en una base de datos que solo esta app puede leer.")}</li>
          <li>${X("Even with an account, some things stay only on your device: the first name you type for challenges, your ZIP code and church searches, your reminder times, and your language. The people you list to pray for in the Rosary and the gratitude notes you write in the Evening Examen stay on your device too (and in a backup file only if you save one): what you pray for is never sent to us or collected.", "Aun con cuenta, algunas cosas se quedan solo en tu dispositivo: el nombre que escribes para los retos, tu código postal y tus búsquedas de iglesias, la hora de tus recordatorios y tu idioma. Las personas que anotas para rezar en el Rosario y las notas de gratitud que escribes en el Examen de la noche también se quedan en tu dispositivo (y en una copia de seguridad solo si tú la guardas): nunca nos llega ni recopilamos por qué oras.")}</li>
          <li>${X("We use your email only to sign you in and to send the codes you ask for (to verify your email or reset your password). No newsletters. We never sell or share it.", "Usamos tu correo solo para iniciar sesión y enviarte los códigos que pidas (para verificar tu correo o restablecer tu contraseña). Sin boletines. Nunca lo vendemos ni lo compartimos.")}</li>
          <li>${X("Delete your account at any time: Me → Settings → Your account → Delete my account. Your account and the progress copy are deleted right away; the progress on your device stays until you clear it. Signing out keeps the account and leaves your progress on the device.", "Elimina tu cuenta cuando quieras: Perfil → Ajustes → Tu cuenta → Eliminar mi cuenta. Tu cuenta y la copia del progreso se eliminan de inmediato; el progreso en tu dispositivo se queda hasta que lo borres. Al cerrar sesión, la cuenta se conserva y tu progreso sigue en el dispositivo.")}</li>
          <li>${X("Find a Church: your ZIP code is looked up on your device, and the church list (OpenStreetMap data we refresh weekly) is downloaded for your area and searched on your device. Only if that list can't load does your device send an approximate location (the ZIP code's center, or your location if you choose \"Use my location\") to the OpenStreetMap Overpass service. We do not receive or store it.", "Buscar Iglesia: tu código postal se busca en tu dispositivo, y la lista de iglesias (datos de OpenStreetMap que actualizamos cada semana) se descarga para tu zona y se busca en tu dispositivo. Solo si esa lista no carga, tu dispositivo envía una ubicación aproximada (el centro del código postal, o tu ubicación si eliges \"Usar mi ubicación\") al servicio Overpass de OpenStreetMap. Nosotros no la recibimos ni la guardamos.")}</li>
          <li>${X("Links to other sites (parish websites, maps, Hymnary.org, search) are governed by those sites' own policies.", "Los enlaces a otros sitios (sitios parroquiales, mapas, Hymnary.org, buscadores) se rigen por las políticas de esos sitios.")}</li>
          <li>${X("Fonts, scripts and all content are served from this site itself; nothing is loaded from advertising or tracking services.", "Las fuentes, los programas y todo el contenido se sirven desde este mismo sitio; no se carga nada de servicios de publicidad o rastreo.")}</li>
          ${window.BPM_COUNT?.on ? `<li>${X("Visit counts: to know how many people use the site, we count page visits with GoatCounter, a privacy-friendly service. It uses no cookies, stores nothing on your device and cannot identify you. It receives only the page name (for example \"Rosary\"), the site that linked you here, your screen size and an approximate country; we also count when a game is finished, something is shared or an account is created. It never receives your email or anything from your account. Your prayers, intentions, game answers and progress are never sent to it.", "Conteo de visitas: para saber cuántas personas usan el sitio, contamos las visitas con GoatCounter, un servicio respetuoso de la privacidad. No usa cookies, no guarda nada en tu dispositivo y no puede identificarte. Solo recibe el nombre de la página (por ejemplo \"Rosario\"), el sitio que te enlazó, el tamaño de tu pantalla y un país aproximado; también contamos cuándo se termina un juego, se comparte algo o se crea una cuenta. Nunca recibe tu correo ni nada de tu cuenta. Tus oraciones, intenciones, respuestas de juegos y progreso nunca se le envían.")}</li>` : ""}
          <li>${X("The iPhone and Android app collects no data at all: it has no visit counting and no account, and everything above that stays on your device stays on your phone. Reminders are notifications the phone schedules itself; your location is asked only when you tap \"Use my location\" in Find a Church. Sharing a picture or saving a backup opens your phone's own share sheet.", "La app para iPhone y Android no recopila ningún dato: no cuenta visitas ni tiene cuentas, y todo lo que arriba se queda en tu dispositivo se queda en tu teléfono. Los recordatorios son notificaciones que programa el propio teléfono; tu ubicación se pide solo si tocas \"Usar mi ubicación\" en Buscar Iglesia. Compartir una imagen o guardar una copia abre el menú para compartir de tu teléfono.")}</li>
          <li>${X("No ads, no tracking of individuals, no selling or sharing of data.", "Sin anuncios, sin rastreo de personas, sin venta ni intercambio de datos.")}</li>
        </ul></section>

      <section class="tsec" id="credits"><h2>${X("Credits and licenses", "Créditos y licencias")}</h2>
        <ul class="know credits">
          <li>${X("Scripture: World English Bible, Catholic Edition (eBible.org), public domain. \"World English Bible\" is a trademark of eBible.org.", "Escritura en inglés: World English Bible, edición católica (eBible.org), dominio público. \"World English Bible\" es marca de eBible.org.")}</li>
          <li>${X("Spanish Scripture: La Sagrada Biblia, translated from the Latin Vulgate by Félix Torres Amat (1825; text of the Barcelona edition of 1883–1884), public domain. Transcription by Emendatio (emendatio.reverdin.eu), dedicated to the public domain (CC0). Its 19th-century spelling is kept as printed.", "Escritura en español: La Sagrada Biblia, traducida de la Vulgata latina por Félix Torres Amat (1825; texto de la edición de Barcelona de 1883–1884), dominio público. Transcripción de Emendatio (emendatio.reverdin.eu), dedicada al dominio público (CC0). Se conserva la ortografía del siglo XIX tal como se imprimió.")}</li>
          <li>${X("Maps and church locations (church data refreshed weekly): © OpenStreetMap contributors, available under the Open Database License (openstreetmap.org/copyright). Coastlines: Natural Earth (public domain).", "Mapas y ubicación de iglesias (datos de iglesias actualizados cada semana): © colaboradores de OpenStreetMap, bajo la Open Database License (openstreetmap.org/copyright). Costas: Natural Earth (dominio público).")} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a></li>
          <li>${X("Liturgical calendar: roman-catholic-church-calendar (MIT / LGPL), a port of calendarium-romanum.", "Calendario litúrgico: roman-catholic-church-calendar (MIT / LGPL), adaptación de calendarium-romanum.")}</li>
          <li>${X("Prayer texts: Prayer Collection by CodexCommunion, and rosario (MIT).", "Textos de oraciones: Prayer Collection de CodexCommunion, y rosario (MIT).")}</li>
          <li>${X("ZIP code locations: us-zips (MIT), from US Census ZCTAs. Word lists: an-array-of-english-words and an-array-of-spanish-words (MIT).", "Ubicación de códigos postales: us-zips (MIT), de las ZCTA del Censo de EE. UU. Listas de palabras: an-array-of-english-words y an-array-of-spanish-words (MIT).")}</li>
          <li>${X("Hymn titles and composers are listed for reference; copyrighted song lyrics are not reproduced.", "Los títulos y compositores de himnos se mencionan como referencia; no se reproducen letras con derechos de autor.")}</li>
          <li>${X("Code: d3 (ISC). Fonts: Alegreya, Alegreya SC and Alegreya Sans by Huerta Tipográfica (SIL Open Font License 1.1).", "Código: d3 (ISC). Fuentes: Alegreya, Alegreya SC y Alegreya Sans de Huerta Tipográfica (SIL Open Font License 1.1).")}</li>
        </ul>
        <h3>${X("Sacred art", "Arte sacro")}</h3><div id="artcredits"></div>
        <p class="gfoot">${X("Teaching notes, saint biographies and guides are study summaries written for this site. For authoritative teaching, consult the Catechism of the Catholic Church and your parish priest.", "Las notas, biografías de santos y guías son resúmenes de estudio escritos para este sitio. Para la enseñanza autorizada, consulte el Catecismo de la Iglesia Católica y a su párroco.")}</p></section>
    </div>`;
    // the paintings: each one's title, artist, date and Commons page
    window.BPM_ART?.ready().then((d) => {
      const el = $("#artcredits", root); if (!el || !d?.items) return;
      // grouped by era, oldest first; within an era by artist
      const ERAS = ["Early Christian", "Byzantine", "Russian icon", "Illuminated manuscript", "Medieval", "Renaissance", "Northern Renaissance", "Baroque", "Colonial Americas", "19th century", "Early 20th century"];
      const A = window.BPM_ART, rank = (e) => (ERAS.indexOf(e) + 1 || 99), groups = new Map();
      const items = Object.entries(d.items).map(([key, a]) => ({ key, ...a }))
        .sort((a, b) => rank(a.era) - rank(b.era) || a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title));
      for (const a of items) { const g = a.era || ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(a); }
      const eraName = (e) => (e ? X(e, A?.eraEs?.[e] || e) : X("Other", "Otras"));
      el.innerHTML = `<p>${X(`The ${items.length} paintings, icons, mosaics and manuscripts are public-domain works from Wikimedia Commons. Each file's Commons page states its public-domain status.`, `Las ${items.length} pinturas, iconos, mosaicos y manuscritos son obras de dominio público de Wikimedia Commons. La página de cada archivo en Commons indica que es de dominio público.`)}</p>
        ${[...groups].map(([era, list]) => `<h4 class="eracred">${esc(eraName(era))} <span class="qmeta">${list.length}</span></h4>
        <ul class="know credits">${list.map((a) => `<li><b>${esc(A?.title ? A.title(a) : a.title)}</b>, ${esc(a.artist)}${a.date ? ` (${esc(a.date)})` : ""}. ${esc(a.license)}. <a href="${esc(a.source)}" target="_blank" rel="noopener">${X("Source", "Fuente")}</a></li>`).join("")}</ul>`).join("")}`;
    });
  }

  /* ---------- My Parish (parish edition pilot) ---------- */
  let INDEX = null;
  const PARISH_CACHE = {};
  const DAYNAME = { en: { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Vigil: "Saturday vigil" },
                    es: { Sun: "Domingo", Mon: "Lunes", Tue: "Martes", Wed: "Miércoles", Thu: "Jueves", Fri: "Viernes", Sat: "Sábado", Vigil: "Sábado (vigilia)" } };
  const dayName = (d) => DAYNAME[window.I18N.lang === "es" ? "es" : "en"][d] || d;
  async function renderParish(root, slug) {
    const ctx = C();
    root.innerHTML = `<div class="skel" aria-busy="true"><i class="tall"></i><i></i><i></i><i></i></div>`;
    try { INDEX ??= await ctx.getJSON("data/parishes/index.json"); } catch { INDEX = []; }
    slug ??= ctx.store.get("bpm.parish", null);
    const head = `<div class="levels finder-switch" role="group"><a href="#mass">${X("Mass", "Misa")}</a><a href="#confess">${X("Confession", "Confesión")}</a><a href="#myparish" class="on">${X("My parish", "Mi parroquia")}</a></div>`;
    const DEMO = "example-st-joseph";
    const entry = INDEX.find((p) => p.slug === slug) || (slug === DEMO ? { slug } : null);
    if (!entry) {
      root.innerHTML = `${head}<div class="hub"><div class="ghead"><h1>${X("My parish", "Mi parroquia")}</h1></div>
        <p class="lede">${X("Choose your parish to see its Mass and confession times, announcements and events in one place.", "Elige tu parroquia para ver en un solo lugar sus horarios de Misa y confesión, avisos y eventos.")}</p>
        ${INDEX.length ? "" : `<p>${X("No parishes have joined yet.", "Todavía no se ha unido ninguna parroquia.")} <button class="ghost small" data-parish="${DEMO}">${X("See an example parish page", "Ver una página parroquial de ejemplo")}</button></p>`}
        <div class="gcards">${INDEX.map((p) => `<button class="gcard" data-parish="${esc(p.slug)}"><span class="gname">${esc(p.name)}</span><span class="gdesc">${esc(p.city || "")}</span>${p.demo ? `<span class="gstat">${X("Example parish", "Parroquia de ejemplo")}</span>` : ""}</button>`).join("")}</div>
        <p class="gfoot">${X("Is your parish missing? Parishes can join for free during the pilot. Ask your parish office to get in touch.", "¿Falta tu parroquia? Durante el programa piloto las parroquias pueden unirse gratis. Pide al despacho parroquial que se comunique con nosotros.")}${CFG().contactEmail ? ` <span class="sel">${esc(CFG().contactEmail)}</span>` : ""}</p></div>`;
      root.querySelectorAll("[data-parish]").forEach((b) => b.onclick = () => { if (b.dataset.parish !== DEMO) ctx.store.set("bpm.parish", b.dataset.parish); renderParish(root, b.dataset.parish); });
      return;
    }
    let p = PARISH_CACHE[slug];
    try { p ??= PARISH_CACHE[slug] = await ctx.getJSON(`data/parishes/${slug}.json`); }
    catch { root.innerHTML = `${head}<p class="loading">${X("This parish page could not load.", "No se pudo cargar esta página parroquial.")}</p>`; return; }
    const d0 = new Date(), today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, "0")}-${String(d0.getDate()).padStart(2, "0")}`;
    const times = (rows) => `<table class="ptimes"><tbody>${rows.map((r) => `<tr><th>${esc(dayName(r.day))}</th><td>${r.times.map(esc).join(" · ")}${r.lang ? ` <span class="tag">${esc(r.lang)}</span>` : ""}${r.note ? ` <span class="qmeta">${esc(L(r.note))}</span>` : ""}</td></tr>`).join("")}</tbody></table>`;
    const ann = (p.announcements || []).filter((a) => !a.until || a.until >= today);
    const ev = (p.events || []).filter((e) => e.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
    root.innerHTML = `${head}<div class="game guide parishpage">
      ${p.demo ? `<p class="demo">${X("Example parish: this page shows what a participating parish would look like.", "Parroquia de ejemplo: esta página muestra cómo se vería una parroquia participante.")}</p>` : ""}
      <div class="ghead"><h1>${esc(p.name)}</h1></div>
      <p class="qmeta">${esc([p.address, p.city].filter(Boolean).join(", "))}${p.phone ? ` · <span class="sel">${esc(p.phone)}</span>` : ""}</p>
      <div class="chips">${p.website ? `<a class="chip" href="${esc(p.website)}" target="_blank" rel="noopener">${X("Parish website", "Sitio de la parroquia")}</a>` : ""}${p.bulletinUrl ? `<a class="chip" href="${esc(p.bulletinUrl)}" target="_blank" rel="noopener">${X("This week's bulletin", "Boletín de esta semana")}</a>` : ""}${p.lat ? `<a class="chip" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${X("Directions", "Cómo llegar")}</a>` : ""}${p.donateUrl ? `<a class="chip" href="${esc(p.donateUrl)}" target="_blank" rel="noopener">${X("Give to the parish", "Donar a la parroquia")}</a>` : ""}</div>
      ${ann.length ? `<section class="tsec"><h2>${X("Announcements", "Avisos")}</h2>${ann.map((a) => `<div class="saint"><b>${esc(L(a.title))}</b>${a.date ? ` <span class="qmeta">${esc(a.date)}</span>` : ""}<p>${esc(L(a.text))}</p></div>`).join("")}</section>` : ""}
      <section class="tsec"><h2>${X("Mass times", "Horario de Misas")}</h2>${times(p.mass || [])}</section>
      ${(p.confession || []).length ? `<section class="tsec"><h2>${X("Confession", "Confesiones")}</h2>${times(p.confession)}</section>` : ""}
      ${(p.adoration || []).length ? `<section class="tsec"><h2>${X("Adoration", "Adoración")}</h2>${times(p.adoration)}</section>` : ""}
      ${ev.length ? `<section class="tsec"><h2>${X("Coming up", "Próximamente")}</h2><ul class="know">${ev.map((e) => `<li><b>${esc(new Date(e.date + "T12:00").toLocaleDateString(window.I18N.locale(), { weekday: "short", month: "short", day: "numeric" }))}${e.time ? ` · ${esc(e.time)}` : ""}</b> ${esc(L(e.title))}${e.place ? ` <span class="qmeta">${esc(e.place)}</span>` : ""}</li>`).join("")}</ul></section>` : ""}
      <button class="ghost small" id="pchange">${X("Choose a different parish", "Elegir otra parroquia")}</button>
    </div>`;
    $("#pchange", root).onclick = () => { ctx.store.set("bpm.parish", null); renderParish(root, ""); };
  }

  window.BPM_ABOUT = { renderAbout, renderParish };
})();
