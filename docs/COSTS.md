# Running costs

PROVES uses only pay-per-use services, with no servers that run all the time. The figures below are approximate list prices for us-east-1 as of late 2026, rounded. Check them in the [AWS Pricing Calculator](https://calculator.aws/) before you commit to a budget.

| Service | What it does here | Free allowance (approx.) | Beyond that (approx.) |
| --- | --- | --- | --- |
| CloudFront | Serves the site and proxies `/api` | Always free: 1 TB out and 10M requests a month | Cents per GB |
| S3 | Holds the static site (under 1 MB) | Negligible | Negligible |
| API Gateway HTTP API | Routes API calls, checks sign-in tokens | 1M calls a month for the first 12 months | About $1 per million calls |
| Lambda (ARM, 256 MB) | Runs the API | Always free: 1M requests and 400,000 GB-seconds a month | About $0.20 per million requests plus compute |
| DynamoDB on-demand | Stores organizations, use cases, feedback, usage | Always free: 25 GB storage | About $0.63 per million writes and $0.13 per million reads |
| Cognito (Lite plan) | Sign-up and sign-in | First 10,000 monthly active users | A fraction of a cent per user |
| CloudWatch Logs | One week of API logs | 5 GB a month | About $0.50 per GB |
| Cost Explorer API | One call a month for cost statements | None | $0.01 per call |
| AWS Budgets | Optional cost alert | Simple cost budgets have no charge | |

## Rough monthly estimates

| Stage | Assumption | Estimated cost |
| --- | --- | --- |
| MVP | Up to 5 organizations, 50 users, about 50,000 API calls | Under $1 (often $0 inside free tiers) |
| Early customers | 25 organizations, 500 users, about 500,000 API calls | About $1 to $3 |
| Growing | 100 organizations, 3,000 users, about 5M API calls | About $10 to $20 |

A user working actively for an hour makes roughly 100 to 300 API calls, because the page saves as you type (with a short delay) and checks for teammates' changes every 30 seconds.

## Cost guardrails built in

- API throttling (25 requests a second, burst 50 by default) caps runaway cost from bugs or abuse.
- Logs are kept one week.
- DynamoDB point-in-time recovery is off by default (`-c backups=true` turns it on).
- An optional budget alert emails you at 80% and 100% of a monthly limit.
- No custom domain by default. Adding one costs about $0.50 a month for a Route 53 hosted zone, plus the domain registration.

## When to scale up

Change nothing until usage demands it. Signals and next steps:

- **More than about 10,000 monthly active users:** check Cognito pricing for the next tier.
- **Real-time co-editing needed:** add API Gateway WebSockets in place of 30-second polling.
- **Large organizations want isolation:** they can deploy their own copy into their own AWS account (see COST_SHARING.md).
