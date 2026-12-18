# Security policy

Please report vulnerabilities privately, not in public issues. Use GitHub's "Report a vulnerability" (private security advisory) on this repository. We aim to acknowledge reports within five business days.

## Design notes

- Sign-in uses Amazon Cognito with the authorization-code flow and PKCE; the browser never holds a client secret.
- The API rejects requests without a valid Cognito ID token, and every organization route checks membership and role on the server.
- Use-case data is visible only to members of its organization. Feedback is private to the author and maintainers until a maintainer publishes it.
- Invite links are random, single-use, can be locked to one email, and expire after 14 days.
- The API is throttled to limit abuse and cost.
- Do not store candidate personal data in PROVES. It is built for aggregate pilot metrics, not individual candidate records.
