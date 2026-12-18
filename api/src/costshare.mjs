// Pass-through cost sharing: split the platform's actual AWS bill across
// organizations in proportion to what each one used. No markup, no fees.
//
// Each AWS service cost is split by the usage driver that best explains it:
//   API Gateway, Lambda, CloudWatch -> API requests
//   DynamoDB                        -> DynamoDB capacity units consumed
//   Cognito, CloudFront, S3, other  -> active users in the month
// Usage that is not tied to an organization (sign-in, feedback) is spread over
// organizations by the same shares, so nobody absorbs another's overhead.

export const DRIVERS = {
  'Amazon API Gateway': 'requests',
  'AWS Lambda': 'requests',
  AmazonCloudWatch: 'requests',
  'Amazon DynamoDB': 'capacity',
  'Amazon Cognito': 'users',
  'Amazon CloudFront': 'users',
  'Amazon Simple Storage Service': 'users',
};
export const driverFor = (service) => DRIVERS[service] || 'users';

const cents = (x) => Math.round(x * 100) / 100;

/**
 * @param {Record<string, number>} costs  USD per AWS service for the month
 * @param {Array<{orgId:string, requests:number, capacity:number, users:number}>} usage
 * @returns {{orgs: Record<string, {total:number, lines:Array}>, unallocated:number}}
 */
export function allocate(costs, usage) {
  const orgs = {};
  for (const u of usage) orgs[u.orgId] = { total: 0, lines: [] };
  let unallocated = 0;
  for (const [service, cost] of Object.entries(costs)) {
    if (!(cost > 0)) continue;
    const d = driverFor(service);
    const sum = usage.reduce((a, u) => a + (Number(u[d]) || 0), 0);
    if (!sum) { unallocated += cost; continue; }
    for (const u of usage) {
      const units = Number(u[d]) || 0;
      if (!units) continue;
      const share = units / sum;
      orgs[u.orgId].lines.push({ service, driver: d, units, totalUnits: sum, share, amount: cost * share });
    }
  }
  // If a whole service had no driver usage, fall back to request share.
  if (unallocated > 0) {
    const sum = usage.reduce((a, u) => a + (Number(u.requests) || 0), 0);
    if (sum) {
      for (const u of usage) {
        const units = Number(u.requests) || 0;
        if (!units) continue;
        orgs[u.orgId].lines.push({ service: 'Unattributed services', driver: 'requests', units, totalUnits: sum, share: units / sum, amount: unallocated * units / sum });
      }
      unallocated = 0;
    }
  }
  for (const o of Object.values(orgs)) {
    o.lines = o.lines.map((l) => ({ ...l, share: Math.round(l.share * 10000) / 10000, amount: cents(l.amount) }));
    o.total = cents(o.lines.reduce((a, l) => a + l.amount, 0));
  }
  return { orgs, unallocated: cents(unallocated) };
}

export function previousMonth(now = new Date()) {
  const y = now.getUTCFullYear(), m = now.getUTCMonth(); // m: 0-11, current month
  const start = new Date(Date.UTC(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  const iso = (d) => d.toISOString().slice(0, 10);
  return { month: iso(start).slice(0, 7), start: iso(start), end: iso(end) };
}
