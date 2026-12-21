/**
 * Fork-only outbound mail routing (williandrade/icloud-mcp).
 *
 * The deployment host blocks outbound SMTP, so CLOUD sends go through Nylas
 * when NYLAS_GRANT_ID is set. Without it, upstream SMTP behaviour is unchanged.
 */

const nylas = require('./nylas-client');

function usesNylas() {
  return Boolean(process.env.NYLAS_GRANT_ID);
}

async function sendEmail(message) {
  // Resolve at call time so a reloaded smtp-client (as the upstream tests do)
  // is the one that sends.
  if (!usesNylas()) return require('./smtp-client').sendEmail(message);

  // Fail closed: the Nylas client does not send these fields yet, and a
  // silent drop would deliver a different message than the caller asked for.
  if (message.attachments?.length) {
    throw new Error('Attachments are not supported by the Nylas sender. Send without attachments or save a draft.');
  }
  if (message.inReplyTo || message.references) {
    throw new Error('Threaded replies are not supported by the Nylas sender. Use send-email or save-draft.');
  }
  return nylas.sendEmail(message);
}

module.exports = { sendEmail, usesNylas };
