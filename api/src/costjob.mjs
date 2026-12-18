// Monthly job (EventBridge, 3rd of each month): read last month's actual AWS
// cost for this app from Cost Explorer and write a pass-through statement for
// each organization. One Cost Explorer request per month (about $0.01).
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { CostExplorerClient, GetCostAndUsageCommand } from '@aws-sdk/client-cost-explorer';
import { allocate, previousMonth } from './costshare.mjs';

export async function runCostJob({ doc, ce, table, tagKey = 'app', tagValue = 'proves', mode = 'tag', now = new Date() }) {
  const { month, start, end } = previousMonth(now);
  const req = {
    TimePeriod: { Start: start, End: end }, Granularity: 'MONTHLY', Metrics: ['UnblendedCost'],
    GroupBy: [{ Type: 'DIMENSION', Key: 'SERVICE' }],
    ...(mode === 'tag' ? { Filter: { Tags: { Key: tagKey, Values: [tagValue], MatchOptions: ['EQUALS'] } } } : {}),
  };
  const out = await ce.send(new GetCostAndUsageCommand(req));
  const costs = {};
  for (const g of out.ResultsByTime?.[0]?.Groups || []) costs[g.Keys[0]] = Number(g.Metrics.UnblendedCost.Amount) || 0;

  const rows = [];
  let key;
  do {
    const r = await doc.send(new QueryCommand({ TableName: table, KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)', ExpressionAttributeValues: { ':p': 'USAGEIDX', ':s': `${month}#` }, ExclusiveStartKey: key }));
    rows.push(...(r.Items || []));
    key = r.LastEvaluatedKey;
  } while (key);
  const usage = rows.filter((r) => r.orgId && r.orgId !== 'PLATFORM').map((r) => ({
    orgId: r.orgId, requests: r.requests || 0, capacity: r.capacity || 0, users: r.users ? (r.users.size ?? r.users.length) : 0,
  }));
  const { orgs, unallocated } = allocate(costs, usage);
  const platformTotal = Math.round(Object.values(costs).reduce((a, b) => a + b, 0) * 100) / 100;
  for (const [orgId, s] of Object.entries(orgs)) {
    await doc.send(new PutCommand({ TableName: table, Item: { PK: `ORG#${orgId}`, SK: `STMT#${month}`, total: s.total, lines: s.lines, platformTotal, created: now.toISOString() } }));
  }
  await doc.send(new PutCommand({ TableName: table, Item: { PK: 'PLATFORM', SK: `STMT#${month}`, costs, platformTotal, unallocated, orgs: Object.keys(orgs).length, created: now.toISOString() } }));
  return { month, platformTotal, unallocated, orgs: Object.keys(orgs).length };
}

export const handler = async () => {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const ce = new CostExplorerClient({ region: 'us-east-1' });
  const r = await runCostJob({ doc, ce, table: process.env.TABLE_NAME, tagKey: process.env.COST_TAG_KEY, tagValue: process.env.COST_TAG_VALUE, mode: process.env.COST_MODE || 'tag' });
  console.log(JSON.stringify(r));
  return r;
};
