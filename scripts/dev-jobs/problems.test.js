const assert = require('node:assert/strict');
const { test } = require('node:test');

const { summarize } = require('./problems');

const entry = (fields) => ({
  severity: 'ERROR',
  resource: { labels: { service_name: 'sendoffer' } },
  ...fields,
});

test('groups the same problem and puts the most frequent first', () => {
  const failed = entry({
    jsonPayload: { message: 'TypeError: x\n    at run (/workspace/lib/index.js:120:4)' },
  });
  const refused = entry({ severity: 'WARNING', httpRequest: { status: 403 } });
  assert.equal(
    summarize([refused, failed, failed]),
    '2 x sendoffer · ERROR · TypeError · index.js:120\n1 x sendoffer · WARNING · HTTP 403',
  );
});

test('never prints the message itself', () => {
  const output = summarize([
    entry({
      textPayload:
        'Error: 7 PERMISSION_DENIED for dana@example.com +972501234567 users/AbC123 token=s3cret',
      httpRequest: { status: 500, remoteIp: '10.1.2.3', requestUrl: 'https://x/?q=dana' },
    }),
  ]);
  assert.equal(output, '1 x sendoffer · ERROR · HTTP 500 · Error · PERMISSION_DENIED');
});

test('shows the status an outside service answered, only when it is a number', () => {
  const answered = (status) => entry({ jsonPayload: { message: 'x', status } });
  assert.equal(summarize([answered(401)]), '1 x sendoffer · ERROR · answered 401');
  assert.equal(summarize([answered('dana')]), '1 x sendoffer · ERROR');
});

test('says so when there is nothing', () => {
  assert.equal(summarize([]), 'None');
});
