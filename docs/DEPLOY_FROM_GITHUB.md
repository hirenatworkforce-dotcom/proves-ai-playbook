# Deploy from GitHub to AWS and GitHub Pages

One push to `main` does three things, from the same commit:

1. Runs the API tests and checks the web app parses.
2. Deploys the team app to your AWS account (if you've connected it).
3. Publishes a public demo to GitHub Pages. The demo runs in local mode: each visitor's work stays in their own browser, and it costs nothing.

Both sites get the same `version.json`, so the footer shows the commit that is live. The demo footer links to your team app.

No AWS keys are stored in GitHub. GitHub Actions signs a short-lived token (OIDC). Your AWS account trusts it only for your repository's `main` branch, and the role can only use the roles that `cdk bootstrap` created.

## One-time setup

You need the AWS CLI signed in to your account, and Node 22.

### 1. Create the deploy role in AWS

The quickest way is the setup script. It does everything in this step, deploys the app once and prints the values for step 2:

```bash
./scripts/first-deploy.sh <owner>/<repo> you@example.com   # the email is optional, for a budget alert
```

Or run the commands yourself:

```bash
cd api && npm install && cd ../infra && npm install
npx cdk bootstrap        # skip if you've already bootstrapped this account and region
npx cdk deploy ProvesGithubDeploy -c githubRepo=<owner>/<repo>
```

It prints `DeployRoleArn`. If your account already has a GitHub OIDC provider, add `-c githubOidcProviderArn=<its ARN>` so it's reused instead of created again.

### 2. Add repository variables in GitHub

In your repository, go to **Settings → Secrets and variables → Actions → Variables** and add:

| Variable | Value |
| --- | --- |
| `AWS_DEPLOY_ROLE` | The `DeployRoleArn` from step 1 |
| `AWS_REGION` | Optional. Defaults to `us-east-1` |
| `LIVE_URL` | Optional. Your team app's address, if you want to set it by hand |
| `CDK_EXTRA_CONTEXT` | Optional. For example `-c budgetEmail=you@example.com -c budgetUsd=10` |

These are variables, not secrets: the role ARN isn't sensitive on its own, because only your repository's `main` branch can use it.

### 3. Turn on GitHub Pages

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

### 4. Protect main (recommended)

**Settings → Branches → Add rule for `main`:** require a pull request before merging. Only `main` can deploy to AWS, so this makes every AWS change go through review.

(The workflow deliberately doesn't use a GitHub environment for the AWS job: an environment changes the identity GitHub presents to AWS, and the deploy role trusts only the `main` branch.)

## Day to day

- Push to `main` (or merge a pull request). The **Deploy** workflow does the rest.
- Pull requests run the **CI** workflow only: tests, parse check and `cdk synth`. Nothing is deployed.
- Leave `AWS_DEPLOY_ROLE` unset to publish only the GitHub Pages demo.

## Costs

GitHub Actions minutes and GitHub Pages are free for public repositories. The AWS side costs what the app uses; see [COSTS.md](COSTS.md).

## Removing access

Delete the `ProvesGithubDeploy` stack (`npx cdk destroy ProvesGithubDeploy -c githubRepo=<owner>/<repo>`) or the `AWS_DEPLOY_ROLE` variable. Either one stops GitHub from deploying.
