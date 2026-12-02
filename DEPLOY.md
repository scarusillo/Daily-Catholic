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
