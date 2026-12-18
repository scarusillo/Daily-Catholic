/* The iPhone/Android app (Capacitor, see app/): small bridges so the website's own code works the same inside it.
   Does nothing in a browser. Loaded before the other scripts.
   - Sharing: the phone app's web view has no Web Share on Android, and saving a file through a download link does
     nothing on either phone. Here navigator.share/canShare go to the phone's own share sheet (Share plugin), with any
     picture first written to the app's cache (Filesystem plugin); a "download" (a picture, a backup file) opens the
     same share sheet, where the person can save it to Photos or Files.
   - Notifications: tapping a reminder opens the page it is about (extra.hash: "rosary", "pray"), else Today.
   Nothing is sent anywhere: every file stays in the app's cache until the phone clears it. */
(() => {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return;
  const P = cap.Plugins || {};
  document.documentElement.classList.add("native", `native-${cap.getPlatform?.() || "app"}`);

  const b64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  const safeName = (n, type) => (String(n || "").replace(/[^\w.-]+/g, "-").replace(/^-+/, "") || "daily-catholic") +
    (/\.\w{2,5}$/.test(String(n || "")) ? "" : ({ "image/png": ".png", "application/json": ".json", "text/calendar": ".ics" }[type] || ""));
  async function toUri(blob, name) {
    const { uri } = await P.Filesystem.writeFile({ path: `share/${safeName(name, blob.type)}`, data: await b64(blob), directory: "CACHE", recursive: true });
    return uri;
  }
  const abort = () => { try { return new DOMException("Share canceled", "AbortError"); } catch { const e = new Error("Share canceled"); e.name = "AbortError"; return e; } };
  async function nativeShare(data = {}) {
    const files = [];
    for (const f of data.files || []) files.push(await toUri(f, f.name));
    try {
      await P.Share.share({ title: data.title || undefined, text: data.text || undefined, url: data.url || undefined, files: files.length ? files : undefined, dialogTitle: data.title || undefined });
    } catch (e) {
      // closing the sheet is not an error for the page
      if (/cancel/i.test(String(e?.message || e))) throw abort();
      throw e;
    }
  }

  if (P.Share && P.Filesystem) {
    try {
      Object.defineProperty(navigator, "share", { configurable: true, value: nativeShare });
      Object.defineProperty(navigator, "canShare", { configurable: true, value: (d) => !!d && !!(d.text || d.url || d.title || (d.files && d.files.length)) });
    } catch { /* leave the web view's own */ }
    // a download link to a file made on the page (blob: or data:) → the share sheet with that file
    document.addEventListener("click", (e) => {
      const a = e.target?.closest?.("a[download]");
      if (!a || !/^(blob|data):/.test(a.href)) return;
      e.preventDefault();
      const name = a.getAttribute("download") || "daily-catholic";
      fetch(a.href).then((r) => r.blob()).then((blob) => nativeShare({ files: [new File([blob], name, { type: blob.type })] })).catch(() => {});
    }, true);
  }

  const LN = P.LocalNotifications;
  if (LN?.addListener) {
    try {
      LN.addListener("localNotificationActionPerformed", (a) => {
        const h = String(a?.notification?.extra?.hash || "today").replace(/[^\w-]/g, "");
        if (location.hash !== "#" + h) location.hash = h;
      });
    } catch { /* no notifications here */ }
  }
})();
