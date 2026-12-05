# Moving The Daily Catholic to AWS with your own domain

Today the site is live on GitHub Pages: https://scarusillo.github.io/Daily-Catholic/
These steps put it on AWS at your own domain. Expected cost: about $14/year for a .com
plus about $0.50/month (Route 53 hosted zone); S3 and CloudFront stay within free tiers at this size.

## 1. Buy the domain (Route 53)
AWS console → Route 53 → Registered domains → Register domain (e.g. thedailycatholic.com).
Route 53 creates the hosted zone automatically. (If you buy elsewhere, create a Route 53 hosted zone
and point the registrar's nameservers at it.)

### Bought the domain at Cloudflare instead?
That works too, and AWS never needs to own the domain. Leave Cloudflare's nameservers as they are, and in step 2
add the word `cloudflare` at the end of the command. The script then prints the DNS records to add in Cloudflare
(DNS → Records → Add record, **Proxy status: DNS only**, the grey cloud) and waits for them.

## 2. Create the AWS resources (one command)
In the AWS console, open **CloudShell** (the `>_` icon in the top bar). It is a terminal already signed in
to your account. Paste this, with your own domain and email:

```bash
git clone https://github.com/scarusillo/Daily-Catholic && cd Daily-Catholic/infra && bash setup.sh yourdomain.com you@example.com
```

It takes 10–20 minutes (certificate + CloudFront) and ends by printing the three values for step 3.
It builds: a private S3 bucket, CloudFront with HTTPS, the certificate, DNS records, a www redirect,
a $5/month spending alert to your email, and a sign-in role that lets GitHub deploy without stored keys.
The record of what was built is kept in a separate S3 bucket in your account, so it is safe to close
CloudShell; running the command again later is harmless.

A brand-new AWS account sometimes refuses CloudFront until the account is verified (usually within a day).
If the command stops with a message about verification, wait and run it again.

## 3. Connect GitHub
GitHub → Daily-Catholic → Settings → Secrets and variables → Actions → **Variables** → add:
- `AWS_ROLE_ARN`
- `S3_BUCKET`
- `CF_DISTRIBUTION_ID`

(the values printed at the end of step 2)

Then Actions → "Deploy to AWS" → Run workflow. Every push to main deploys automatically after that.
No AWS keys are stored in GitHub; it signs in with a short-lived role.

## 4. Point the app at the new address
Edit `site/config.js`: set `siteUrl` to `https://yourdomain.com/`. Commit and push.
Optional in the same file: `donateUrl` (Stripe Payment Link, Givebutter…), `contactEmail`,
`reviewedBy` (after the priest's review).

## 5. Optional
- Keep GitHub Pages as a backup, or turn it off in Settings → Pages.
- Add `https://yourdomain.com` to Google Search Console so people can find it.

## 6. Turn on accounts (optional sign-in to save progress)
Accounts are optional for everyone: the app works the same without one. Until this step is done the site hides
every account feature by itself, so it is safe to deploy the site first.

1. In CloudShell, run the same one command from step 2 again (with `cloudflare` at the end if you used it).
   It adds: an Amazon Cognito user pool (email + password sign-in), a small DynamoDB table holding one progress
   copy per person, a Lambda function behind an API, and an `/api/*` path on your CloudFront address so the site
   reaches it at its own domain. Nothing else changes, and there is nothing to copy into GitHub or `config.js`:
   the site reads the sign-in ids from `https://yourdomain.com/api/config`.
2. Wait for CloudFront to finish updating (the command waits; a few minutes). Open the site, go to **Me**:
   a "Save your progress" row appears in Settings.

Cost stays at about $0: Cognito's free tier covers 10,000 monthly active users, and DynamoDB, Lambda and the API
stay inside their free tiers at this size. The API is rate-limited (10 requests a second across everyone) so
nobody can run up a bill.

**Email limit:** verification and password-reset codes are sent by Cognito's built-in sender, which allows about
**50 emails a day**. That is plenty to start. If sign-ups ever outgrow it, Amazon SES can be connected to the user
pool later (verify the domain in SES, then set `email_configuration` in `infra/accounts.tf` to use it).

**How many people have accounts:** AWS console → Cognito → User pools → `yourdomain-com-accounts` → Users
(the list shows the total; setup.sh also prints the pool id). In GoatCounter, the events `account/created`,
`account/signin` and `account/deleted` count them over time (no emails or names are ever sent to GoatCounter).

**Deleting someone's account by request:** people can do it themselves (Me → Settings → Delete my account).
To do it for them: Cognito → Users → select the email → Delete, and in DynamoDB → Tables →
`yourdomain-com-accounts-progress`, delete the item whose `sub` matches the user's "sub" attribute.

## 7. Church data for "Find a Church" (weekly, automatic)

The church finder searches a prebuilt list instead of asking a busy public map server at search time.
The workflow **Church data** (`.github/workflows/churches-data.yml`, Mondays 06:17 UTC, or Actions → Church data →
Run workflow) runs `scripts/churches_data.py`, which:

- pulls every US state and territory from OpenStreetMap's Overpass API (stalest first, paced, with retries and a
  second mirror), keeping churches tagged Catholic (Latin or Eastern) plus untagged Christian churches whose
  names look Catholic ("St. …", "Our Lady …", "… RC Church"), minus names with Lutheran, Episcopal, Orthodox,
  Baptist and similar words;
- checks the name-only matches that the map links to Wikidata: if Wikidata says the church is Catholic it is
  shown as confirmed, if it says another church it is left out (`data/churches/wikidata.json`);
- saves each state to `data/churches/states/US-XX.json` and the 1°×1° tiles the app loads to
  `public/data/churches/` (`index.json` + `t/<lat>_<lon>.json`). The service worker keeps tiles once used, so a
  repeat search works offline;
- **never replaces good data with a bad pull**: a state that comes back empty or with fewer than 85% of its
  previous churches keeps its old file, and the run is marked failed (red) so you notice. Details are in
  `data/churches/last_run.log`; `data/churches/mirrors.txt` shows which Overpass servers answered.
- has a time budget (4 h): if a run can't finish every state, the next run continues with the rest. To refresh
  one area by hand, run the workflow with "only" set, e.g. `CT,NY`.

On `main` the workflow commits the new data and then starts the two publish workflows (a commit made by a
workflow doesn't trigger them on its own). If Overpass is down, nothing changes: the app keeps the last good list.
Churches marked only by name show "Not marked Catholic on the map — check the parish website"; anyone can fix a
church at openstreetmap.org (add `denomination=catholic`) and it appears confirmed after the next weekly run.
Data © OpenStreetMap contributors, ODbL (credited on the About page).

## 8. Parish kit and tagged links
The parish kit is a plain page at `https://yourdomain.com/kit/` (source: `site/kit/`): a printable flyer (PDF),
bulletin notices, a bulletin ad box, a pulpit announcement, email and social posts, QR codes and a note for the
pastor, in English and Spanish. Its links carry `?from=<tag>` so GoatCounter shows which channel brought each visit;
the tag list and where to look in GoatCounter are in [docs/LINKS.md](docs/LINKS.md).

- `/kit/` needs the CloudFront function in `infra/main.tf` (it serves a folder's `index.html`); run
  `terraform -chdir=infra apply` once after this change. Until then `/kit/` still works: the app page that answers
  sends the visitor on to `/kit/index.html`.
- The kit's files are committed. After changing its copy or tags, rebuild them with
  `pip install qrcode pillow && python3 scripts/kit/build_kit.py` (needs Node with Playwright for the PDFs) and commit
  the result. The deploy build itself needs nothing new.
- The kit is not part of the offline app: the service worker leaves `/kit/` alone.
