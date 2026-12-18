// Minimal in-memory stand-in for the DynamoDB document client.
export function fakeDoc() {
  const items = new Map();
  const k = (key) => `${key.PK}|${key.SK}`;
  const fail = () => { const e = new Error('cond'); e.name = 'ConditionalCheckFailedException'; throw e; };
  const check = (cur, input) => {
    const c = input.ConditionExpression;
    if (!c) return;
    if (/attribute_not_exists/.test(c) && cur) fail();
    if (/attribute_exists/.test(c) && !cur) fail();
    if (/#v = :v/.test(c) && (!cur || cur.version !== input.ExpressionAttributeValues[':v'])) fail();
  };
  return {
    items,
    async send(cmd) {
      const name = cmd.constructor.name, i = cmd.input;
      const cap = { ConsumedCapacity: { CapacityUnits: 1 } };
      if (name === 'GetCommand') return { Item: items.get(k(i.Key)), ...cap };
      if (name === 'PutCommand') { check(items.get(k(i.Item)), i); items.set(k(i.Item), structuredClone(i.Item)); return cap; }
      if (name === 'DeleteCommand') { items.delete(k(i.Key)); return cap; }
      if (name === 'QueryCommand') {
        const v = i.ExpressionAttributeValues;
        let out = [...items.values()].filter((x) => x.PK === v[':p'] && x.SK.startsWith(v[':s'])).sort((a, b) => a.SK.localeCompare(b.SK));
        if (i.ScanIndexForward === false) out.reverse();
        if (i.Limit) out = out.slice(0, i.Limit);
        return { Items: structuredClone(out), ...cap };
      }
      if (name === 'UpdateCommand') {
        const cur = items.get(k(i.Key));
        check(cur, i);
        const it = cur || { ...i.Key };
        const names = i.ExpressionAttributeNames || {}, vals = i.ExpressionAttributeValues;
        const [addPart, setPart] = i.UpdateExpression.split(' SET ');
        const nm = (s) => names[s] || s;
        if (addPart.startsWith('ADD ')) for (const p of addPart.slice(4).split(',')) {
          const [a, v] = p.trim().split(' '); const val = vals[v];
          if (val instanceof Set) it[nm(a)] = new Set([...(it[nm(a)] || []), ...val]); else it[nm(a)] = (it[nm(a)] || 0) + val;
        }
        const sets = addPart.startsWith('SET ') ? addPart.slice(4) : setPart;
        if (sets) for (const p of sets.split(',')) { const [a, v] = p.split('=').map((s) => s.trim()); it[nm(a)] = vals[v]; }
        items.set(k(i.Key), it);
        return cap;
      }
      throw new Error('unsupported ' + name);
    },
  };
}
