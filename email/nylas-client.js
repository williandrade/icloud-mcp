const { readFile } = require('node:fs/promises');
const path = require('node:path');
const parseAddresses = require('nodemailer/lib/addressparser');

function recipients(list) {
  if (!list) return undefined;

  const addresses = parseAddresses(list, { flatten: true });
  if (!addresses.length || addresses.some(({ address }) => !/^[^\s@]+@[^\s@]+$/.test(address || ''))) {
    throw new Error('Use valid email addresses for To, CC, and BCC.');
  }

  return addresses.map(({ address, name }) => ({
    email: address,
    ...(name ? { name } : {})
  }));
}

async function sendEmail({ to, cc, bcc, subject, body, isHtml = false }) {
  const grantId = process.env.NYLAS_GRANT_ID;
  const credentialDirectory = process.env.CREDENTIALS_DIRECTORY;

  if (!grantId || !credentialDirectory) {
    throw new Error('Nylas sending is missing its mailbox or API credential.');
  }

  const message = {
    to: recipients(to),
    cc: recipients(cc),
    bcc: recipients(bcc),
    subject,
    body,
    plaintext: !isHtml
  };
  const apiKey = (await readFile(path.join(credentialDirectory, 'nylas-api-key'), 'utf8')).trim();
  if (!apiKey) {
    throw new Error('The Nylas API credential is empty.');
  }

  let response;
  try {
    response = await fetch(`https://api.us.nylas.com/v3/grants/${encodeURIComponent(grantId)}/messages/send`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new Error('Nylas delivery could not be confirmed. Check Sent before retrying.');
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 402 || response.status === 422 || response.status >= 500) {
      throw new Error('Nylas delivery could not be confirmed. Check Sent before retrying.');
    }
    throw new Error(`Nylas rejected the send request (HTTP ${response.status}).`);
  }

  const result = await response.json().catch(() => null);
  if (!result?.data?.id) {
    throw new Error('Nylas delivery could not be confirmed. Check Sent before retrying.');
  }

  return { success: true, messageId: result.data.id };
}

module.exports = { sendEmail };
