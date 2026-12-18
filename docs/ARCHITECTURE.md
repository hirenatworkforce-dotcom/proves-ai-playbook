# Architecture

## Request flow

1. The browser loads `index.html`, `styles.css`, `data.js`, `app.js` and `config.json` from S3 through CloudFront.
2. Sign-in goes to the Cognito hosted page (authorization code + PKCE). The browser keeps the ID token and refresh token in local storage.
3. API calls go to `/api/*` on the same CloudFront domain, which forwards them to API Gateway. API Gateway verifies the Cognito token, then calls one Lambda function.
4. The Lambda checks organization membership and role, reads or writes DynamoDB, and adds the call to the organization's monthly usage counters.

## DynamoDB single-table design

| PK | SK | Holds |
| --- | --- | --- |
| `USER#<sub>` | `ORG#<orgId>` | An organization a user belongs to, with role |
| `ORG#<orgId>` | `META` | Name, owner, created date |
| `ORG#<orgId>` | `MEMBER#<sub>` | Member email and role |
| `ORG#<orgId>` | `UC#<id>` | A use case (JSON), with version for optimistic locking |
| `ORG#<orgId>` | `USAGE#<yyyy-mm>` | Requests, capacity units, active-user set |
| `ORG#<orgId>` | `STMT#<yyyy-mm>` | Cost-share statement |
| `USAGEIDX` | `<yyyy-mm>#<orgId>` | Copy of usage for the monthly job and admin view |
| `INVITE#<code>` | `META` | Invite with org, role, optional email, TTL |
| `FEEDBACK` | `FB#<id>` | Feedback item, status, votes, public flag |
| `VOTE#<feedbackId>` | `<sub>` | One vote per person |

## Concurrency

Each use case carries a version number. A save sends the version it started from; if someone else saved first, the API returns 409 with the latest copy, and the app shows it with a notice. The app also polls every 30 seconds for teammates' changes while the tab is visible.

## Roles

| Role | Can |
| --- | --- |
| Viewer | Read use cases, send feedback, see usage |
| Editor | Also create, change and delete use cases |
| Admin | Also invite and remove members, rename the organization |
| Platform admin (Cognito group) | Triage all feedback, see usage across organizations |
