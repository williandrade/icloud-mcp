// Fork-only tests for Nylas outbound routing. Run: node --test 'test/fork/*.test.js'
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const smtp = require('../../email/smtp-client');
const outbound = require('../../email/outbound');

function withNylas(fn) {
  return async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nylas-test-'));
    fs.writeFileSync(path.join(dir, 'nylas-api-key'), 'test-key\n');
    const saved = { grant: process.env.NYLAS_GRANT_ID, creds: process.env.CREDENTIALS_DIRECTORY, fetch: global.fetch };
    process.env.NYLAS_GRANT_ID = 'grant-1';
    process.env.CREDENTIALS_DIRECTORY = dir;
    try {
      await fn();
    } finally {
      if (saved.grant === undefined) delete process.env.NYLAS_GRANT_ID; else process.env.NYLAS_GRANT_ID = saved.grant;
      if (saved.creds === undefined) delete process.env.CREDENTIALS_DIRECTORY; else process.env.CREDENTIALS_DIRECTORY = saved.creds;
      global.fetch = saved.fetch;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

test('uses SMTP when NYLAS_GRANT_ID is not set', async () => {
  delete process.env.NYLAS_GRANT_ID;
  const original = smtp.sendEmail;
  smtp.sendEmail = async () => ({ success: true, messageId: 'smtp-1' });
  try {
    assert.deepEqual(await outbound.sendEmail({ to: 'a@example.com', subject: 's', body: 'b' }), { success: true, messageId: 'smtp-1' });
  } finally {
    smtp.sendEmail = original;
  }
});

test('sends through Nylas when NYLAS_GRANT_ID is set', withNylas(async () => {
  let request;
  global.fetch = async (url, init) => {
    request = { url, init };
    return { ok: true, status: 200, json: async () => ({ data: { id: 'nylas-1' } }) };
  };
  const result = await outbound.sendEmail({ to: 'A <a@example.com>', cc: 'c@example.com', subject: 's', body: 'b' });
  assert.deepEqual(result, { success: true, messageId: 'nylas-1' });
  assert.equal(request.url, 'https://api.us.nylas.com/v3/grants/grant-1/messages/send');
  assert.equal(request.init.headers.Authorization, 'Bearer test-key');
  const body = JSON.parse(request.init.body);
  assert.deepEqual(body.to, [{ email: 'a@example.com', name: 'A' }]);
  assert.deepEqual(body.cc, [{ email: 'c@example.com' }]);
  assert.equal(body.plaintext, true);
}));

test('rejects attachments and threaded replies under Nylas without sending', withNylas(async () => {
  global.fetch = async () => assert.fail('fetch must not be called');
  await assert.rejects(outbound.sendEmail({ to: 'a@example.com', subject: 's', body: 'b', attachments: [{ filename: 'x' }] }), /Attachments/);
  await assert.rejects(outbound.sendEmail({ to: 'a@example.com', subject: 's', body: 'b', inReplyTo: '<m@x>' }), /Threaded replies/);
}));
