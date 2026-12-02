#!/usr/bin/env bash
# One-time setup of The Daily Catholic on AWS. Run it in AWS CloudShell (the >_ icon in the AWS console),
# which is already signed in to your account:
#
#   git clone https://github.com/scarusillo/Daily-Catholic && cd Daily-Catholic/infra && bash setup.sh yourdomain.com you@example.com
#
# Domain bought somewhere else (e.g. Cloudflare)? Add "cloudflare" at the end: the script then prints each DNS record
# for you to add there, waits for it, and never touches Route 53.
#
#   ... && bash setup.sh yourdomain.com you@example.com cloudflare
#
# Safe to run again: it picks up where it left off. See DEPLOY.md.
set -euo pipefail
DOMAIN="${1:?usage: bash setup.sh yourdomain.com you@example.com}"
EMAIL="${2:?usage: bash setup.sh yourdomain.com you@example.com}"
DNS="${3:-route53}"
case "$DNS" in route53) ;; cloudflare|external) DNS=external ;; *) echo "The third word must be cloudflare (or leave it off for Route 53)."; exit 1 ;; esac
REGION="us-east-1"
TF_VERSION="1.9.8"
cd "$(dirname "$0")"

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
echo "AWS account: $ACCOUNT"

if [ "$DNS" = route53 ] && ! aws route53 list-hosted-zones-by-name --dns-name "$DOMAIN." --query "HostedZones[?Name=='$DOMAIN.'].Id" --output text | grep -q .; then
  echo "No Route 53 hosted zone for $DOMAIN yet. Register the domain in Route 53 first (it can take a few minutes to appear), then run this again."
  exit 1
fi

# Terraform (kept in ~/bin, which CloudShell preserves between visits)
export PATH="$HOME/bin:$PATH"
if ! command -v terraform >/dev/null 2>&1; then
  mkdir -p "$HOME/bin"
  curl -fsSL -o /tmp/terraform.zip "https://releases.hashicorp.com/terraform/${TF_VERSION}/terraform_${TF_VERSION}_linux_amd64.zip"
  unzip -o -q /tmp/terraform.zip terraform -d "$HOME/bin"
fi

# Bucket that remembers what was built
STATE_BUCKET="daily-catholic-tfstate-${ACCOUNT}"
if ! aws s3api head-bucket --bucket "$STATE_BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$STATE_BUCKET" --region "$REGION" >/dev/null
  aws s3api put-bucket-versioning --bucket "$STATE_BUCKET" --versioning-configuration Status=Enabled
  aws s3api put-public-access-block --bucket "$STATE_BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
fi


terraform init -input=false -backend-config="bucket=$STATE_BUCKET" -backend-config="key=daily-catholic/terraform.tfstate" -backend-config="region=$REGION"

# Reuse the GitHub sign-in link if another project in this account already made one. If this setup made it
# (it is in our own records), keep managing it: turning it off here would delete it and break deploys.
OIDC=true
if aws iam list-open-id-connect-providers --query "OpenIDConnectProviderList[].Arn" --output text | grep -q "token.actions.githubusercontent.com" \
  && ! terraform state list 2>/dev/null | grep -q '^aws_iam_openid_connect_provider.github'; then OIDC=false; fi
# Accounts: cap the sign-in API's Lambda at 10 at a time, unless the AWS account is new and only allows 10 in all
# (that limit cannot be reserved; the API's own rate limit still applies).
LAMBDA_CAP=-1
UNRESERVED="$(aws lambda get-account-settings --region "$REGION" --query AccountLimit.UnreservedConcurrentExecutions --output text 2>/dev/null || echo 0)"
if [ "${UNRESERVED:-0}" -ge 30 ] 2>/dev/null; then LAMBDA_CAP=10; fi
printf 'domain                      = "%s"\nbudget_email                = "%s"\ncreate_github_oidc_provider = %s\ndns_provider                = "%s"\naccounts_lambda_concurrency = %s\n' "$DOMAIN" "$EMAIL" "$OIDC" "$DNS" "$LAMBDA_CAP" > terraform.tfvars

if [ "$DNS" = external ]; then
  # 1. the certificate first, so its proof-of-ownership records can be added at the DNS host
  terraform apply -input=false -auto-approve -target=aws_acm_certificate.site
  CERT_ARN="$(terraform output -raw certificate_arn)"
  echo
  echo "================ STEP A: add these records in Cloudflare (DNS > Records > Add record) ================"
  echo "For each one: Type = CNAME, paste Name and Target exactly, set Proxy status to DNS only (grey cloud), Save."
  terraform output -json cert_validation_records | python3 -c '
import json, sys
for r in json.load(sys.stdin):
    print("\n  Type:   " + r["type"] + "\n  Name:   " + r["name"].rstrip(".") + "\n  Target: " + r["target"].rstrip("."))'
  echo
  echo "Waiting for AWS to see them (usually 5-30 minutes). Leave this window open..."
  for i in $(seq 1 120); do
    STATUS="$(aws acm describe-certificate --region us-east-1 --certificate-arn "$CERT_ARN" --query Certificate.Status --output text)"
    [ "$STATUS" = ISSUED ] && break
    [ "$STATUS" = FAILED ] && { echo "AWS rejected the certificate. Check the records above, then run this command again."; exit 1; }
    sleep 30; [ $((i % 4)) = 0 ] && echo "  still waiting ($((i / 2)) min) - status: $STATUS"
  done
  [ "$STATUS" = ISSUED ] || { echo "Still not confirmed after an hour. Check the records, then run this command again - it picks up where it left off."; exit 1; }
  echo "Certificate confirmed."
fi

# 2. everything else (10-20 minutes, mostly CloudFront)
terraform apply -input=false -auto-approve

if [ "$DNS" = external ]; then
  CF="$(terraform output -raw cloudfront_domain)"
  echo
  echo "================ STEP B: two more records in Cloudflare, so the address opens the site ================"
  echo "  Type: CNAME   Name: @     Target: $CF   Proxy status: DNS only (grey cloud)"
  echo "  Type: CNAME   Name: www   Target: $CF   Proxy status: DNS only (grey cloud)"
fi

echo
echo "Done. Add these three values in GitHub: Daily-Catholic > Settings > Secrets and variables > Actions > Variables"
echo "  AWS_ROLE_ARN       = $(terraform output -raw deploy_role_arn)"
echo "  S3_BUCKET          = $(terraform output -raw s3_bucket)"
echo "  CF_DISTRIBUTION_ID = $(terraform output -raw cloudfront_distribution_id)"
echo "Then: GitHub > Actions > Deploy to AWS > Run workflow. Your site: $(terraform output -raw site_url)"
echo
echo "Optional accounts are on: people can save their progress from Me > Settings once the site is deployed."
echo "  Count them: AWS console > Cognito > User pools > $(terraform output -raw accounts_user_pool_id) > Users"
