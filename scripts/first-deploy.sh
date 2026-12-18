#!/usr/bin/env bash
# One-time AWS setup for PROVES. Run it on your own computer, signed in to AWS.
#
#   ./scripts/first-deploy.sh <github-owner>/<repo> [budget-email]
#
# It prepares your AWS account for CDK, creates the keyless GitHub deploy role,
# deploys the app once, and prints the values to paste into GitHub.
# Safe to run again; CloudFormation only changes what differs.
set -euo pipefail

REPO="${1:-}"
EMAIL="${2:-}"
REGION="${AWS_REGION:-us-east-1}"

if [[ ! "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo "Usage: $0 <github-owner>/<repo> [budget-email]" >&2
  exit 1
fi
command -v node >/dev/null || { echo "Install Node.js 22 first: https://nodejs.org" >&2; exit 1; }
command -v aws  >/dev/null || { echo "Install the AWS CLI first: https://aws.amazon.com/cli/" >&2; exit 1; }

echo "Checking your AWS sign-in..."
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)" || {
  echo "Not signed in. Run 'aws configure' or 'aws sso login' and try again." >&2; exit 1; }
echo "  Account ${ACCOUNT:0:4}******** in $REGION"

cd "$(dirname "$0")/.."
export CDK_DEFAULT_ACCOUNT="$ACCOUNT" CDK_DEFAULT_REGION="$REGION" AWS_REGION="$REGION"

echo "Installing dependencies..."
(cd api && npm ci --silent)
(cd infra && npm ci --silent)
cd infra

echo "Preparing the account for CDK (once per account and region)..."
npx cdk bootstrap "aws://$ACCOUNT/$REGION" >/dev/null

echo "Creating the GitHub deploy role for $REPO (main branch only)..."
EXISTING="$(aws iam list-open-id-connect-providers --query "OpenIDConnectProviderList[?ends_with(Arn,'token.actions.githubusercontent.com')].Arn" --output text)"
EXTRA=()
[[ -n "$EXISTING" && "$EXISTING" != "None" ]] && EXTRA=(-c "githubOidcProviderArn=$EXISTING")
IDS="$(curl -fsS "https://api.github.com/repos/$REPO" 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const r=JSON.parse(d);console.log(r.owner.id+"/"+r.id)}catch(e){}})' || true)"
[[ "$IDS" =~ ^[0-9]+/[0-9]+$ ]] && EXTRA+=(-c "githubIds=$IDS")
npx cdk deploy ProvesGithubDeploy -c "githubRepo=$REPO" ${EXTRA[@]+"${EXTRA[@]}"} \
  --require-approval never --outputs-file github-out.json >/dev/null

echo "Deploying PROVES..."
CTX=(-c "repoUrl=https://github.com/$REPO")
[[ -n "$EMAIL" ]] && CTX+=(-c "budgetEmail=$EMAIL" -c "budgetUsd=10")
npx cdk deploy Proves "${CTX[@]}" --require-approval never --outputs-file out.json >/dev/null

ROLE="$(node -e "console.log(require('./github-out.json').ProvesGithubDeploy.DeployRoleArn)")"
SITE="$(node -e "console.log(require('./out.json').Proves.SiteUrl)")"
ADMIN="$(node -e "console.log(require('./out.json').Proves.MakeMeAdmin)")"
rm -f github-out.json out.json

cat <<EOF

Done. Your team app is live at:
  $SITE

Next, in GitHub: Settings > Secrets and variables > Actions > Variables, add:
  AWS_DEPLOY_ROLE   = $ROLE
  AWS_REGION        = $REGION
  LIVE_URL          = $SITE
$( [[ -n "$EMAIL" ]] && echo "  CDK_EXTRA_CONTEXT = -c budgetEmail=$EMAIL -c budgetUsd=10" )

Then: Settings > Pages > Source: GitHub Actions.

After you sign up in the app, make yourself the platform admin with:
  $ADMIN

Finally, in AWS Billing > Cost allocation tags, activate the "app" tag
so monthly cost-share statements work.
EOF
