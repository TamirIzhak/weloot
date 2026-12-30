const assert = require('node:assert/strict');
const { test } = require('node:test');

const { handleBudgetMessage } = require('./shutoff');

const PERMISSION = 'resourcemanager.projects.deleteBillingAssignment';
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64');

/** Google's three endpoints; `calls` keeps what was sent. */
function google({ permissions = [PERMISSION], billingStatus = 200 } = {}) {
  const calls = [];
  const fetchFn = async (url, options) => {
    calls.push({ url, method: options.method ?? 'GET', body: options.body });
    if (url.includes('metadata')) return Response.json({ access_token: 'token' });
    if (url.includes('testIamPermissions')) return Response.json({ permissions });
    return Response.json({}, { status: billingStatus });
  };
  return { calls, fetchFn, turnedOff: () => calls.filter((call) => call.method === 'PUT') };
}

const run = (budget, api) =>
  handleBudgetMessage(encode(budget), { project: 'dev-project', fetchFn: api.fetchFn });

test('keeps billing on under the budget', async () => {
  const api = google();
  assert.equal(await run({ costAmount: 4.99, budgetAmount: 5 }, api), 'armed');
  assert.equal(api.turnedOff().length, 0);
});

test('turns billing off at the budget and over it, for the given project only', async () => {
  for (const costAmount of [5, 5.01, 80]) {
    const api = google();
    assert.equal(await run({ costAmount, budgetAmount: 5 }, api), 'disabled');
    assert.deepEqual(api.turnedOff(), [
      {
        url: 'https://cloudbilling.googleapis.com/v1/projects/dev-project/billingInfo',
        method: 'PUT',
        body: '{"billingAccountName":""}',
      },
    ]);
  }
});

test('reports a missing permission before it is needed', async () => {
  const api = google({ permissions: [] });
  assert.equal(await run({ costAmount: 0, budgetAmount: 5 }, api), 'not-allowed');
});

test('fails loudly when Google refuses to turn billing off', async () => {
  await assert.rejects(
    run({ costAmount: 6, budgetAmount: 5 }, google({ billingStatus: 403 })),
    /403/,
  );
});

test('ignores anything that is not a budget update', async () => {
  const bad = [
    {},
    { costAmount: 9 },
    { costAmount: '9', budgetAmount: 5 },
    { costAmount: 0, budgetAmount: 0 },
  ];
  for (const data of [undefined, 'bm90IGpzb24=', encode(null), ...bad.map(encode)]) {
    const api = google();
    assert.equal(
      await handleBudgetMessage(data, { project: 'dev-project', fetchFn: api.fetchFn }),
      'invalid',
    );
    assert.equal(api.calls.length, 0);
  }
});
