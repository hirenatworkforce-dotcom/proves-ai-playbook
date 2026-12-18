# Usage-based cost sharing

PROVES has no subscription, markup or platform fee. There are two ways to use it, and both are pure pass-through of AWS costs.

## Option A: run your own copy (zero middleman)

Any organization can deploy PROVES into its own AWS account with `npx cdk deploy`. AWS bills that organization directly for what it uses, with nobody in between. This suits heavy users, regulated employers, and anyone who wants their data in their own account.

## Option B: join a shared instance

Smaller organizations can join an instance someone else runs, and share its actual AWS bill in proportion to use.

### What is measured

Every API call adds to the calling organization's counters for the month:

| Driver | Counted as |
| --- | --- |
| Requests | Number of API calls |
| Capacity | DynamoDB read and write capacity units actually consumed |
| Active users | Distinct people who used the organization that month |

Members can see these numbers on the **Usage** page at any time.

### How the bill is split

On the 3rd of each month, a scheduled job reads the previous month's actual cost for resources tagged `app=proves` from AWS Cost Explorer, by AWS service. Each service's cost is split by the driver that causes it:

| AWS service | Split by |
| --- | --- |
| API Gateway, Lambda, CloudWatch | Requests |
| DynamoDB | Capacity units |
| Cognito, CloudFront, S3 and anything else | Active users |

For each service, an organization's amount = service cost × (its driver units ÷ all organizations' driver units).

Usage that belongs to no organization, such as sign-in or feedback, is spread across organizations by the same shares. Because the split uses the real bill, AWS free-tier savings pass straight through: if the bill is $0, everyone's share is $0.

Statements appear on each organization's **Usage** page with line-by-line amounts.

### Collecting payment

The app calculates shares; it does not take payments, because every card processor charges a fee. To keep the model free of middle charges:

- Settle by bank transfer or ACH, which usually costs little or nothing.
- Settle quarterly or yearly, or waive amounts under a threshold you publish (for example $5), so tiny invoices don't cost more to pay than they're worth.
- Publish the platform's total monthly bill so members can check the math.
- If an organization's share regularly passes a threshold you choose, suggest Option A.

### Things the operator should know

- Activate the `app` cost allocation tag in the Billing console, or statements will show $0.
- For the cleanest numbers, run the shared instance in its own AWS account (inside AWS Organizations) and set `-c costMode=account`. Then every cost in the account belongs to PROVES.
- Taxes and AWS support plans show up as separate lines and are split by active users unless you exclude them.
