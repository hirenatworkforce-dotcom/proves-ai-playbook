# PROVES - Your AI Playbook for Recruitment

PROVES is an open-source web app that helps talent acquisition teams find where they lose time across applications, then prove which mix of integration, automation and AI gets it back, from pilot to production with a measured result at every step. It works with the AI features in Avature, Workday, SAP SuccessFactors / SmartRecruiters, Phenom, Eightfold AI, Ashby, Workable, Juicebox and Deel, or any other platform.

**PROVES** = Prioritize, Ready, Operate, Validate, Embed, Scale.

**Live app:** https://proves-ai.net · **Demo (no sign-in, data stays in your browser):** https://demo.proves-ai.net

- **Find savings.** Starts from one question: *Where is your team losing time?* Tap the manual tasks that bounce between applications (19 recruiting tasks across the hiring journey, or your own), with rough hours and people. Not sure? A short yes-or-no question library picks tasks for you. Details stay hidden until you select something.
- **What can help.** Tasks are ranked by hours lost. Each shows where the work bounces and four kinds of fix to tick or skip: **Integration** (connect apps), **Automation** (fixed rules), **AI** (analyze, generate or act) and **Already in your platform** (the vendor's own feature names). An editable, clearly labelled estimate of hours back sits next to published examples with their sources.
- **Pilot board.** Up to five use cases run at once, each with its own baseline, six-week measurement and decision. Park one with a reason, swap it with another, and resume it later where it stopped. Changing a use case's fixes restarts its measurement, and every move is kept in the pilot history.
- **Idea Lab.** Pick your platform (Avature, Workday, SAP SuccessFactors, Phenom, Eightfold AI, Ashby, Workable, Juicebox or Deel), see its AI at a glance in the vendor's own product names, and browse 90 recruiting ideas with published results across the hiring journey, each linked to a public source and translated to your platform's features.
- **Method you can defend.** Every score, check and decision rule is listed on the in-app Method page with its basis: a published source, standard statistics or a labelled PROVES convention. Targets lock when the pilot starts, a confidence check guards the go-live decision, and default numbers are labelled until you replace them.
- **Pressure-test an idea.** Type a use case in one line for a rule-based first guess (a keyword check, not AI) at whether it needs automation, AI or integration, why, and what's often missed. A 3-question check confirms it, then one click starts the use case with the Breakdown lanes filled in. Runs in the browser; nothing typed is sent anywhere.
- **Break it down.** Split each idea into what automation, AI and integration can each do, then plan two delivery waves.
- **Baseline builder.** Name the data source and window, paste the values, run quality checks and lock a versioned baseline with a readiness score.
- **Guided route.** Six stages, each with an exit gate and a "next step" coach.
- **Measured outcomes.** Locked baseline, control group, weekly pilot log, guardrails, a four-fifths fairness screen, a value model and a go / iterate / hold / stop recommendation.
- **Thirteen starter templates** (interview scheduling, AI screening, offers, onboarding, talent rediscovery, a general cross-app task and more), each with a KPI and guardrails, and a published customer result where one exists.
- **Team workspaces.** Organizations, invite links and admin, editor and viewer roles.
- **Community ideas.** Teams can suggest ideas; client names stay hidden unless a public source names them, and maintainers review each one.
- **Feedback loop.** In-app feedback, a public roadmap, voting and maintainer triage.
- **Fair cost sharing.** Every request is metered per organization, and the actual monthly AWS bill can be split by usage at cost.

## Architecture

All pay-per-use AWS services. At pilot scale, most of it sits inside AWS free tiers.

```
Browser ── CloudFront ──┬── S3 (static site: web/)
                        └── /api/* ── API Gateway HTTP API (JWT auth) ── Lambda (Node 22, ARM) ── DynamoDB (on-demand)
Cognito (Lite plan) for sign-in · EventBridge monthly → Lambda → Cost Explorer → cost-share statements
```

| Folder | What it holds |
| --- | --- |
| `web/` | The whole front end: plain HTML, CSS and JavaScript, no build step |
| `api/` | Lambda handlers, unit tests and a local dev server |
| `infra/` | AWS CDK stack (JavaScript) |
| `docs/` | Cost model, cost-sharing policy, architecture notes |

## Run it locally (no AWS needed)

```bash
cd api && npm install && npm test && npm run dev
# open http://localhost:8080 — sign in with any email; admin@example.com is a platform admin
```

The dev server runs the real API handler against an in-memory database and fakes the sign-in page. Data resets when it stops.

## Deploy to your AWS account

Prerequisites: an AWS account, Node 22, the AWS CLI signed in (`aws configure` or SSO).

```bash
cd api && npm install && cd ../infra && npm install
npx cdk bootstrap                      # once per account and region
npx cdk deploy \
  -c budgetEmail=you@example.com \     # optional: email alert at 80% and 100% of budget
  -c budgetUsd=10 \
  -c repoUrl=https://github.com/<you>/proves-ai-playbook
```

The deploy prints `SiteUrl` and a `MakeMeAdmin` command. Then:

1. Open `SiteUrl`, create your account, and create your organization.
2. Run the `MakeMeAdmin` command with your email so you can triage feedback and see platform usage.
3. In the AWS Billing console, go to **Cost allocation tags** and activate the `app` tag. Cost Explorer needs this for cost-share statements; tags start showing about 24 hours after activation.

Useful context flags (`-c key=value`): `authDomainPrefix` (must be globally unique; defaults to `proves-<account id>`), `costShare=false` to turn off the monthly job, `costMode=account` if this account runs nothing else, `backups=true` for DynamoDB point-in-time recovery, and `rateLimit` / `burstLimit` for API throttling.

To remove everything except the user pool and table (kept on purpose so data isn't lost): `npx cdk destroy`.

## Keep GitHub and AWS in sync

One push to `main` runs the tests, deploys to your AWS account and publishes a demo to GitHub Pages, all from the same commit. No AWS keys are stored in GitHub. See [docs/DEPLOY_FROM_GITHUB.md](docs/DEPLOY_FROM_GITHUB.md).

## Costs

See [docs/COSTS.md](docs/COSTS.md) for estimates and [docs/COST_SHARING.md](docs/COST_SHARING.md) for how usage-based sharing works. In short: there's no always-on compute, no NAT gateway and no database server, so a quiet month costs close to nothing.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

Apache License 2.0. See [LICENSE](LICENSE).

## Disclaimer

PROVES is provided as is, without warranties. It is not legal, financial or employment advice. Ideas and results summarize public sources as those sources reported them and are not independently verified. Product and company names are trademarks of their owners, and PROVES is not affiliated with or endorsed by them. The full text is in [NOTICE](NOTICE) and on the app's Legal and disclosures page.
