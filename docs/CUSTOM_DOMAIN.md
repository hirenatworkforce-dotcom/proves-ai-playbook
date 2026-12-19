# Use your own domain

The app works on its CloudFront address out of the box. To serve it on your own domain (for example `proves-ai.net`):

1. **Certificate (AWS Certificate Manager, region us-east-1 — CloudFront requires it).** Request a public certificate for your domain, choose DNS validation, and add the CNAME record it shows at your DNS provider. With Cloudflare, set that record to **DNS only** (grey cloud). Wait until the status is *Issued*.
2. **Tell the deploy about it.** Add to the `CDK_EXTRA_CONTEXT` repository variable:
   `-c domainName=proves-ai.net -c certificateArn=arn:aws:acm:us-east-1:<account>:certificate/<id>`
   and set `LIVE_URL` to `https://proves-ai.net`. Push or re-run the Deploy workflow.
3. **Point the domain at CloudFront.** At your DNS provider, add a `CNAME` for the domain (Cloudflare flattens it at the apex) to the distribution's `*.cloudfront.net` address, **DNS only**.

Both the custom domain and the CloudFront address keep working, and both can sign in.

Optional:
- **Demo on a subdomain:** in GitHub, Settings → Pages → Custom domain, enter e.g. `demo.proves-ai.net`; add a `CNAME` record `demo` → `<owner>.github.io` (DNS only); tick *Enforce HTTPS* once offered.
- **Second domain that redirects:** with Cloudflare, add a proxied record for it and a Redirect Rule (301) to your main domain.
