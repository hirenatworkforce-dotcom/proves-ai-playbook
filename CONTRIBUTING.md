# Contributing to PROVES

Thanks for helping make recruiting AI measurable.

## Ways to help

- **Use it and tell us what's missing.** The in-app Feedback button reaches the maintainers, or open a GitHub issue.
- **Add an idea to the library.** Ideas live in the `IDEAS` array in `web/data.js`. See "Adding an idea" below.
- **Add a use-case template.** Templates live in the `T` array in `web/data.js`. Each needs a KPI, two guardrails, a published, linkable customer result and a matching breakdown preset in `BD`.
- **Improve the measurement model.** Changes to scoring, decision rules or the value formula need a short rationale in the pull request.
- **Fix bugs and improve accessibility.**

## Adding an idea

Every idea must come from a public source anyone can open: a vendor customer story, a company's own announcement, press or analyst coverage, or a published survey. One entry looks like this:

```js
{id:'sched-acme', t:'Self-scheduling by text', step:'schedule', lens:['auto','ai'],
 plat:'workday', who:'Acme Retail', proof:'Time to schedule cut 60%',
 src:'https://example.com/public-customer-story', tpl:'sched'}
```

- `step` is one of: attract, apply, screen, schedule, interview, offer, onboard, move.
- `kind` says who published the result: leave it out for a vendor case study, or use `vendorfig` (a vendor's own figure or study with no named customer), `customer` (the customer's own account) or `research` (independent research). It shows as a tag on the card.
- Copy figures exactly as the source states them, with any qualifier it gives ("nearly doubled", "over 18 months"). The app shows them as reported, not verified.
- `lens` uses `auto` (automation), `ai` and `int` (integration).
- `plat` is `avature`, `workday`, `sap` or `other`. `tpl` must match a template id in `T`.
- `src` must be an `https://` link to the public page that states the result.

Rules that keep everyone safe:

- **Name a company only if the source names it.** If the company isn't named publicly, write a description instead, such as "A pharmaceutical company".
- **Quote figures as the source reports them.** Don't round up, combine sources or add your own estimates.
- **No confidential or client information.** Nothing from private calls, contracts, RFPs, internal decks or non-public data, even if you have permission to see it.
- **Short summaries only.** Write the result in your own words; don't paste text from the source.

Ideas shared inside the app follow the same rules. The API stores a company name only when the submitter gives a public source and confirms it names them. Otherwise it shows a label like "A retail employer on Workday". Maintainers review each one before anyone else sees it.

## Development

```bash
cd api && npm install
npm test        # unit tests for the API, metering and cost sharing
npm run dev     # full app at http://localhost:8080, no AWS needed
cd ../infra && npm install && npx cdk synth   # checks the AWS stack builds
```

The front end is four plain files in `web/` (`index.html`, `styles.css`, `data.js`, `app.js`) with no build step. Keep it that way unless there's a strong reason.

## Pull requests

- Keep each pull request focused on one change.
- Add or update tests for API changes.
- Keep running costs near zero: no always-on compute, NAT gateways or provisioned databases without a discussion first.
- Never commit AWS credentials, account IDs or customer data.

By contributing, you agree that your contributions are licensed under the Apache License 2.0.
