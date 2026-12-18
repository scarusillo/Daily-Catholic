# App Store & Google Play: release checklist

Status on 2026-12-18. Everything that can be done inside the repository is done; what is left needs your Apple and
Google accounts, a Mac (for the iPhone build) and a few clicks in each store. Work top to bottom.

## Done in the repo

- **Native projects** in `app/ios` and `app/android` (Capacitor 9.2, iOS 16+, Android 8+ / target API 37).
  App id `com.thedailycatholic.app`, version 1.0 (build 1), name under the icon "Daily Catholic".
  iPhone only for now (iPads run it in iPhone mode; see "Later" to add iPad).
- **Native features** wired and tested with a fake bridge (`app/tests/native-m.js`): daily reminder, Rosary evening
  reminder, Lent Fridays reminders, tapping a reminder opens its page, haptics, share sheet for pictures and the
  backup file, a progress backup iOS doesn't purge, location for Find a Church. Details: `app/README.md`.
- **Privacy**: the app collects nothing (no visit counting, no account, no location sent anywhere; the church list
  is bundled). `PrivacyInfo.xcprivacy` (Apple's privacy manifest) declares no tracking, no collected data, and the
  two "required reason" APIs the plugins use. `ITSAppUsesNonExemptEncryption = NO` is set, so Apple won't ask the
  export-compliance question. The privacy policy page (`#privacy`) now has a paragraph for the app.
- **Icons and splash screens** for both platforms (`scripts/build_app_assets.py`), the Play icon and feature graphic.
- **Screenshots**, EN and ES, at the exact store sizes, in `docs/store/screenshots/` (list below).
- **Listing text** EN and ES, ready to paste (below).

## Before you start (one-time accounts)

| | Apple App Store | Google Play |
|---|---|---|
| Account | Apple Developer Program, **$99/year**, developer.apple.com/programs/enroll | Play Console, **$25 once**, play.google.com/console/signup |
| As a person | Apple ID with two-factor auth; approval usually 1–2 days | Government ID + verification, a few days. **New personal accounts must run a closed test with at least 12 testers for 14 days in a row** before they can publish to everyone. |
| As an organization (a parish, an apostolate, an LLC) | Needs a D-U-N-S number (free, 1–2 weeks) and a website; the store then shows the organization's name | Needs a D-U-N-S number; **skips the 12-tester rule** |
| Machine | A Mac with the current Xcode (free, Mac App Store) | Android Studio (free; Mac, Windows or Linux) |

Seller name: whatever the account is in is what the stores show as the developer. Decide that first.

## Fill in two settings first (site/config.js)

- `contactEmail`: both stores require a support contact, and Apple's **Support URL** must lead to a way to reach you.
  Set an address (e.g. `support@thedailycatholicapp.com`), deploy the site, and use https://thedailycatholicapp.com/#about
  as the Support URL.
- `reviewedBy`: optional; once the priest/catechist review (docs/REVIEW_PACKET.md) is done.

Then rebuild the app's web files: `cd app && npm ci && npm run sync` (Node 24+).

## iPhone: build and upload (about 30 minutes the first time)

1. On the Mac: `git clone` the repo, then `cd app && npm ci && npm run sync && npx cap open ios`.
2. Xcode → click **App** (blue icon, left) → target **App** → **Signing & Capabilities** → tick *Automatically manage
   signing* → **Team**: your developer account. (Bundle identifier stays `com.thedailycatholic.app`.)
3. Plug in an iPhone or pick a simulator → ▶ Run. Check: Today loads; Me → Daily reminder → Remind me asks for
   notifications; Pray → Rosary → Evening reminder; Me → Holy cards → open a card → Share opens the share sheet;
   Pray → Find a Church → Use my location asks for location; airplane mode: the app still works.
4. In App Store Connect (appstoreconnect.apple.com) → **Apps → + → New App**: iOS, name **The Daily Catholic**,
   primary language **English (U.S.)**, bundle id `com.thedailycatholic.app`, SKU `daily-catholic-ios`.
   If the name is taken, use **The Daily Catholic: Mass & Rosary**.
5. Xcode: scheme **App**, destination **Any iOS Device (arm64)** → **Product → Archive** → **Distribute App →
   App Store Connect → Upload**. The build appears in App Store Connect after 10–30 minutes of processing.

## iPhone: App Store Connect pages

**App Information**: Category **Lifestyle**, secondary **Education**. Content Rights: *Yes, it contains third-party
content, and I have the rights* (public-domain Bible text and paintings, OpenStreetMap data under ODbL).
Add localization **Spanish (Mexico)** and paste the Spanish texts there.

**App Privacy** → Privacy Policy URL `https://thedailycatholicapp.com/#privacy` → *Get Started* →
"Do you or your third-party partners collect data from this app?" → **No, we do not collect data from this app.**
Result: **Data Not Collected**.

**Age Rating** questionnaire: answer **None / No** to everything (no violence beyond sacred art, no mature themes,
no gambling, no user-generated content, no chat, no unrestricted web browser: links open in Safari, no ads),
except, honestly: *Medical or wellness topics*: No; *Contests*: No. Expected rating **4+**. If you prefer to be
cautious about the paintings of the Crucifixion and martyrdoms, answer *Infrequent/Mild Realistic Violence* →
the rating becomes 9+; both are defensible, 4+ is what most Bible apps carry.

**Pricing and Availability**: Free, all countries (or United States + Latin America + Spain to start).

**Version 1.0 page**: screenshots (6.9" slot: `ios-6.9/`; Apple scales them to smaller iPhones; the 6.5" set
`ios-6.5/` is there if it asks), promotional text, description, keywords, support URL, marketing URL
`https://thedailycatholicapp.com/`, copyright `2026 <your name or organization>`, the build from step 5.
Sign-in required: **No**. Review notes: paste the text in "Review notes" below. Then **Add for Review → Submit**.

Review takes about 1–2 days. If it is rejected under 4.2, reply in Resolution Center with the review notes and,
if needed, a short screen recording of the reminders and the share sheet.

## Android: build and upload (about 30 minutes)

1. `cd app && npm ci && npm run sync && npx cap open android` (Android Studio; let Gradle finish syncing).
2. Optional: run on a phone or emulator (▶) and do the same checks as on the iPhone.
3. **Build → Generate Signed App Bundle or APK → Android App Bundle** → *Create new* key store: save the `.jks`
   file and both passwords somewhere safe **outside the repo** (losing it means you can't update the app; Play App
   Signing below makes it an "upload key", which Google can reset if lost) → release → Create. The file is
   `app/android/app/release/app-release.aab`.
4. Play Console → **Create app**: name **The Daily Catholic**, default language **English (United States)**, App,
   Free, accept the declarations.
5. **Set up your app** (left menu → Dashboard lists these):
   - *Privacy policy*: `https://thedailycatholicapp.com/#privacy`
   - *App access*: All functionality is available without special access.
   - *Ads*: No, my app does not contain ads.
   - *Content rating*: questionnaire → category **Reference, News, or Educational** → answer No to violence,
     sexuality, language, drugs, gambling, user interaction/sharing (sharing a picture through the phone's share
     sheet is not in-app user interaction), location sharing with others: No. Expected: **Everyone / PEGI 3**.
   - *Target audience*: the app has a Kids level and a family mode, so the honest answer includes children.
     Choose **Ages 9–12, 13–15, 16–17, 18+** (or all ages). That puts the app under the Families policy, which it
     meets: no ads, no SDKs, no data collected, approximate location used only on the phone. Answer the follow-up
     "Does your app unintentionally appeal to children?" accordingly. (If you'd rather avoid the Families review at
     first, choose 13+ only, but then don't mention children in the listing.)
   - *News app*: No. *COVID-19*: No. *Government app*: No. *Financial features*: none. *Health*: none.
   - *Data safety*: "Does your app collect or share any of the required user data types?" → **No**. "Is all of
     the user data collected by your app encrypted in transit?" is skipped when nothing is collected. Account
     deletion: not applicable (no accounts in the app). Result: **No data collected · No data shared**.
   - *App category*: **Books & Reference** (or Lifestyle); contact email (required, shown publicly) and website.
6. **Main store listing**: name, short and full description, icon `docs/store/play-icon-512.png`, feature graphic
   `docs/store/feature-graphic-en.png`, phone screenshots `android-phone/en/` (2–8), 7" and 10" tablet screenshots
   (`android-tablet-7/`, `android-tablet-10/`, optional but they unlock "designed for tablets"). Add translation
   **Spanish (Latin America) – es-419** with the Spanish texts and the `es` images.
7. **Testing → Closed testing** (personal accounts must do this first): create a track, add at least 12 testers'
   Google emails (a Google Group is easiest: parish friends), upload the `.aab`, release name `1.0`, release
   notes below, roll out. Testers must **opt in** through the link and keep the app installed. After **14 days**
   the Dashboard unlocks **Apply for production** (Google asks a few questions about the test; review up to 7 days).
   Organization accounts: go straight to **Production → Create new release**.
8. Play App Signing: accept the default (Google keeps the app signing key; yours is the upload key).

## Listing text (paste as is)

**Name** (both stores, 30 max): The Daily Catholic

**Subtitle** (Apple, 30 max) EN: `Readings, Rosary & Bible games` · ES: `Lecturas, Rosario y juegos`

**Short description** (Google, 80 max)
- EN: `Mass readings, a guided Rosary and daily Bible games. Free, no ads, no account.`
- ES: `Lecturas de la Misa, Rosario guiado y juegos bíblicos. Gratis y sin anuncios.`

**Promotional text** (Apple, 170 max; can be changed any time without review)
- EN: `Advent and Christmas are here: the Jesse Tree, the O Antiphons and Las Posadas, then a Nativity for the whole family. Every day: readings, a saint, a crossword.`
- ES: `Llegan el Adviento y la Navidad: el Árbol de Jesé, las Antífonas O y Las Posadas, y un Nacimiento para toda la familia. Cada día: lecturas, un santo y un crucigrama.`

**Keywords** (Apple, 100 max, no spaces after commas)
- EN: `mass,saint of the day,prayer,crossword,confession,advent,lent,jesse tree,examen,holy cards,church`
- ES: `misa,santo del día,oración,crucigrama,confesión,adviento,cuaresma,examen,estampas,familia,biblia`

**What's new** (1.0) EN: `The first version of The Daily Catholic for iPhone and Android.` · ES: `La primera versión de The Daily Catholic para iPhone y Android.`

**Description** (both stores) — English:

```
The Daily Catholic is a free companion for living the faith every day, in English and Spanish. Three minutes in the morning, a prayer at night, and something to share with the family.

TODAY
• The Mass readings for every day of the year, with the people of Scripture who appear in them
• The saint of the day, with a short story and a holy card to collect
• The liturgical season and color, holy days of obligation and the feasts as they come
• "Start today": the Gospel, a saint, a game and a prayer, about three minutes

PRAY
• A guided Rosary that counts the beads with you and chooses the day's mysteries; pray for the people you name, one decade each
• The Divine Mercy Chaplet, the Angelus, the Stations of the Cross and 57 traditional prayers
• An evening Examen to end the day with gratitude
• A gentle guide to Confession, with an examination of conscience for children, teens and adults
• The Mass explained step by step

THROUGH THE YEAR
• Advent: the Jesse Tree, one ornament a day, the O Antiphons and Las Posadas
• Christmas: a Nativity for the whole family and a Christmas card to send
• Lent: your three promises, the Fridays and the Stations of the Cross
• A look back at your Year in Faith, and reading plans for the new year

PLAY AND LEARN
• Scripture Squares, a small daily crossword of Bible and Church words
• Five Loaves, Lineage Links, Pilgrimage, Threads, Holy Land Tap and In the Picture
• A Kids level for younger players, and family mode: everyone plays on one phone with their own results
• An interactive map of 1,800 people of the Catholic Bible and how they connect

FOR PARISH LIFE
• Find a Church: Catholic churches near you, with Mass and confession times where listed
• What to bring for Baptism, First Communion, Confirmation, Marriage, funerals and OCIA
• Music at Mass: the parts of the Mass and the hymns you hear

ON YOUR PHONE
• Gentle reminders you choose: one in the morning naming the day's saint or Gospel, one for the Rosary at night
• Works offline: the readings, prayers, Bible and art are inside the app
• Share holy cards and results with family and friends

OUR PROMISE
Free to pray, forever. No account. No ads. No tracking: the app collects no data at all. No celebrity or political sponsors.

Scripture text: World English Bible, Catholic Edition (public domain). For the official texts of the day's readings, the app links to the USCCB. The Daily Catholic is an independent app; it is not an official publication of the Church or of any diocese.
```

Spanish:

```
The Daily Catholic es un compañero gratuito para vivir la fe cada día, en español y en inglés. Tres minutos por la mañana, una oración por la noche y algo para compartir en familia.

HOY
• Las lecturas de la Misa de cada día del año, con los personajes de la Escritura que aparecen en ellas
• El santo del día, con su historia y una estampa para coleccionar
• El tiempo litúrgico y su color, los días de precepto y las fiestas según llegan
• «Empezar hoy»: el Evangelio, un santo, un juego y una oración, en unos tres minutos

ORAR
• Un Rosario guiado que cuenta las cuentas contigo y elige los misterios del día; reza por las personas que nombres, un misterio por cada una
• La Coronilla de la Divina Misericordia, el Ángelus, el Vía Crucis y 57 oraciones tradicionales
• Un examen de conciencia por la noche para terminar el día con gratitud
• Una guía sencilla para confesarse, con examen de conciencia para niños, jóvenes y adultos
• La Misa explicada paso a paso

DURANTE EL AÑO
• Adviento: el Árbol de Jesé, un adorno cada día, las Antífonas O y Las Posadas
• Navidad: un Nacimiento para toda la familia y una tarjeta de Navidad para enviar
• Cuaresma: tus tres propósitos, los viernes y el Vía Crucis
• Un repaso de tu Año en la fe y planes de lectura para el año nuevo

JUGAR Y APRENDER
• Crucigrama bíblico: un pequeño crucigrama diario de palabras de la Biblia y de la Iglesia
• Cinco Panes, Linajes, Peregrinación, Hilos, Toca Tierra Santa y En el cuadro
• Un nivel para niños, y el modo familia: todos juegan en un solo teléfono, cada uno con sus resultados
• Un mapa interactivo de 1.800 personajes de la Biblia católica y cómo se relacionan

VIDA PARROQUIAL
• Buscar Iglesia: iglesias católicas cercanas, con horarios de Misa y confesión cuando están disponibles
• Lo que necesitas para el Bautismo, la Primera Comunión, la Confirmación, el Matrimonio, los funerales y el OCIA
• Música en la Misa: las partes de la Misa y los cantos que escuchas

EN TU TELÉFONO
• Recordatorios suaves que tú eliges: uno por la mañana con el santo o el Evangelio del día, y otro por la noche para el Rosario
• Funciona sin conexión: las lecturas, las oraciones, la Biblia y el arte están dentro de la app
• Comparte estampas y resultados con tu familia y amigos

NUESTRA PROMESA
Gratis para orar, siempre. Sin cuenta. Sin anuncios. Sin rastreo: la app no recopila ningún dato. Sin patrocinadores famosos ni políticos.

Texto bíblico: World English Bible, edición católica (dominio público); en español, la app enlaza a la Biblia de los obispos de EE. UU. (USCCB). The Daily Catholic es una app independiente; no es una publicación oficial de la Iglesia ni de ninguna diócesis.
```

## Review notes (Apple: App Review Information → Notes; keep for Google if asked)

```
The Daily Catholic is a free Catholic prayer and Bible companion (English/Spanish). No account, no ads, no data collected. Everything is bundled in the app and works offline (try airplane mode).

Native features to review:
1. Local notifications: Me tab → Daily reminder → choose a time → "Remind me". It schedules 30 daily notifications, each naming that day's saint or Gospel. Pray tab → Rosary → "Evening reminder" schedules a nightly Rosary notification. Tapping a notification opens the matching page.
2. Share sheet: Me tab → Holy cards → open a card → Share (also Today → Share on the day's painting, and the result screen of each daily game). Me → Settings → Export saves a backup file through the share sheet.
3. Location (optional): Pray tab → Find a Church → "Use my location" lists nearby Catholic churches; the search runs on the device. A ZIP code works too (e.g. 60614).
4. Haptic feedback in the daily games (Play tab).
5. Daily content changes every day from a bundled 10-year liturgical calendar: Mass readings, saint of the day, seasonal devotions (Advent Jesse Tree, Christmas Nativity, Lent), and seven daily puzzles with a Kids level and a family mode for several players on one phone.

Language: Me tab → Settings → Language (English / Español).
```

## Apple guideline 4.2 (minimum functionality): our case

A web view wrapper is rejected when it is "just a website". What this app has that a bookmark doesn't:
- **Local notifications** scheduled on the phone, three kinds (daily with the day's saint/Gospel, Rosary at night,
  Lent Fridays), and tapping one opens the right page.
- **Fully offline**: 10 years of calendar and readings, the whole Bible, 1,812 people, 340 saints, 222 paintings
  and the US church list ship inside the app; nothing needs the network.
- **The system share sheet** for images (holy cards, Christmas cards, game results) and files (backup).
- **Haptics** in the games; **location** for the church finder; progress mirrored into native preferences so iOS
  storage clean-up doesn't erase it.
- Real app-like depth: daily games with streaks and stats, a guided Rosary, an evening Examen, family mode.

Remaining risk: moderate-low. If a reviewer still objects, the usual next steps are a home-screen widget (the day's
saint and Gospel) or Siri/App Shortcuts ("Pray the Rosary"); both need Swift code in `app/ios`.

## Screenshots and graphics (all in `docs/store/`)

| Set (JPEG) | Size (px) | Use | Files |
|---|---|---|---|
| `screenshots/ios-6.9/{en,es}/` | 1290 × 2796 | App Store, iPhone 6.9" / 6.7" slot (required) | 8 each |
| `screenshots/ios-6.5/{en,es}/` | 1242 × 2688 | App Store, 6.5" slot (only if asked) | 8 each |
| `screenshots/android-phone/{en,es}/` | 1080 × 2160 | Play, phone | 8 each |
| `screenshots/android-tablet-7/{en,es}/` | 1200 × 1920 | Play, 7" tablet (optional) | 4 each |
| `screenshots/android-tablet-10/{en,es}/` | 1600 × 2560 | Play, 10" tablet (optional) | 4 each |
| `feature-graphic-{en,es}.png` | 1024 × 500 | Play feature graphic (required) | |
| `play-icon-512.png` | 512 × 512 | Play app icon (required) | |
| `app-store-icon-1024.png` | 1024 × 1024 | Same as the icon inside the iOS project (for reference) | |

Order: 1 Today · 2 Rosary · 3 Scripture Squares · 4 Holy cards · 5 Family · 6 Christmas Nativity · 7 Jesse Tree ·
8 Find a Church. 6 and 7 are seasonal: after Christmas, drop them (or move them last) and they can come back next
Advent. To regenerate after design changes, see the end of this file.

## Compliance notes
- Never write that the app is approved or endorsed by the Church, a bishop or a diocese (it isn't). "Faithful to
  Catholic teaching" is fine; "reviewed by …" only once `reviewedBy` is set after the review.
- The app has no account; if accounts are ever turned on inside the app, both privacy answers change (email and
  user content, linked to the person) and Apple then requires in-app account deletion (it exists: Me → Settings).
- The church list inside the app is the snapshot from the build; it refreshes with each app update (the website
  keeps refreshing weekly).
- Spanish Bible text is not bundled (only English WEB); the Spanish listing says so via the USCCB link.

## Every later update
1. Website changes merged → `cd app && npm run sync`.
2. Raise the versions (`app/README.md` → Version numbers).
3. iPhone: Archive → Upload → in App Store Connect add a version, What's New, pick the build, submit.
4. Android: Generate Signed Bundle → Play Console → Production (or the testing track) → Create new release.

## Later (optional)
- iPad: in Xcode, General → Supported Destinations → add iPad (or set `TARGETED_DEVICE_FAMILY = "1,2"`); App Store
  then requires 13" iPad screenshots (2064 × 2752).
- Home-screen widget / App Shortcuts (see 4.2 above).

## Regenerating the assets
- Icons/splash: `python3 scripts/build_app_assets.py`.
- Screenshots and feature graphics: `python3 scripts/build_web.py && (cd dist && python3 -m http.server 8811 &) &&
  bash scripts/store/make.sh` (Node with Playwright + Pillow; ~15 min). Scenes, dates and captions are in
  `scripts/store/scenes.js` and `scripts/store/frame.js`. Output is JPEG (the stores refuse transparency).
