# Tagged links: which channel brought each visit

Add `?from=<tag>` to the site address in anything you hand out, and GoatCounter shows how many visits each channel
brought. The parish kit (https://thedailycatholicapp.com/kit/) already uses these tags in its flyer, bulletin notices,
posts and QR codes.

    https://thedailycatholicapp.com/?from=bulletin
    https://thedailycatholicapp.com/?from=bulletin-es

## The tags

| Tag | Where it's used |
|---|---|
| `bulletin` | Parish bulletin: notices and the 3.5 × 2 in ad box |
| `flyer` | Printed flyers and posters |
| `pulpit` | A QR code shown with a pulpit announcement (screen or handout). The spoken address itself carries no tag, so visits from people who type it count as direct visits. |
| `email` | Parish email blast |
| `facebook` | Facebook posts |
| `instagram` | Instagram bio or story link |
| `whatsapp` | WhatsApp groups, text messages |
| `youth` | Youth ministry |
| `ocia` | OCIA (formerly RCIA); `rcia` works too |
| `school` | Parish school, religious education |
| `qr` | Any other QR code |
| `christmas` | The kit's Christmas set in print: the half-page bulletin insert, the Christmas flyer and the Christmas bulletin notice |
| `christmas-social` | The kit's Christmas pictures for social media (square post and Story) and their suggested post |
| `xmascard` | "Share the app" in the app itself, under a family Christmas card and on the Nativity day-by-day sheet (`xmascard-es` when the app is in Spanish) |

Spanish-language material uses the same tag with `-es` at the end (`bulletin-es`, `flyer-es`, `email-es`…), so you can
tell which language's bulletin worked. A `-es` link also opens the app in Spanish the first time (unless the visitor
already picked a language).

A tag is lowercase letters, digits and `-`, at most 32 characters; you can make up new ones (`?from=mens-group`) and
they show up the same way. `?utm_source=<tag>` works too. Always use the bare domain (`thedailycatholicapp.com`, not
`www.`): the `www` redirect does not carry the tag along.

## Where to see them in GoatCounter

At https://dailycatholic.goatcounter.com:

- **Campaigns**: each tag is a row (`bulletin`, `flyer-es`…) with its number of visits. If the dashboard doesn't show
  a Campaigns panel, add it under Settings → Dashboard → widgets.
- **Referrers**: the same tags are listed there as the referrer of the first page of each tagged visit, next to sites
  like google.com.
- **Events**: each tagged arrival is also counted once as the event `from/<tag>` (e.g. `from/bulletin`); type `from/`
  in the dashboard's path filter to see them all side by side.

A tag is counted once per visit (opening the same tagged link again in the same tab doesn't count twice), then removed
from the address bar, so a bookmark or a link the visitor shares on doesn't keep the tag. GoatCounter receives only the
tag, never anything about the person.

## How it works

`site/count.js` reads `from` (or `utm_source`) from the address on arrival, keeps it if it is a valid tag, sends it with
the first page view (as the referrer `r=<tag>` and the campaign `q=?utm_campaign=<tag>`) plus the event `from/<tag>`,
and removes `from` and any `utm_*` from the address with `history.replaceState`, keeping the `#page` part (and the
challenge links' `#play/<game>?c=…`, which live in the hash) as they are.

The QR codes, flyers, bulletin box and the Christmas set (insert, flyer, square post, Story, drawn with the app's own
Nativity scene from `site/nativity.js`) are made by `scripts/kit/build_kit.py` (see its header); the outputs are
committed under `site/kit/`.
