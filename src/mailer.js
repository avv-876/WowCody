const dns = require('dns').promises;
const tls = require('tls');
const net = require('net');

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'yopmail.com',
  'throwawaymail.com',
  'trashmail.com',
  'sharklasers.com',
  'fakeinbox.com',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'localhost'
]);

/**
 * Validates strict Gmail local-part rules and checks DNS MX records for real mail servers.
 * @param {string} email
 */
async function verifyRealEmailAddress(email) {
  const clean = String(email || '').trim().toLowerCase();
  const atIdx = clean.lastIndexOf('@');
  if (atIdx <= 0) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, error: 'Disposable or placeholder email domains are not allowed. Use a real email (e.g. Gmail).' };
  }

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const cleanLocal = local.split('+')[0];
    if (
      cleanLocal.length < 6 ||
      cleanLocal.length > 30 ||
      !/^[a-z0-9.]+$/.test(cleanLocal) ||
      cleanLocal.startsWith('.') ||
      cleanLocal.endsWith('.') ||
      cleanLocal.includes('..')
    ) {
      return {
        ok: false,
        error: 'Please enter a valid Gmail address (6-30 characters, letters/numbers/single dots).'
      };
    }
  }

  try {
    const mxRecords = await Promise.race([
      dns.resolveMx(domain),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 3500))
    ]);
    if (!Array.isArray(mxRecords) || mxRecords.length === 0) {
      return { ok: false, error: `The domain "${domain}" cannot receive email (no MX records found).` };
    }

    // Optional live SMTP RCPT probe when outbound port 25 is reachable to catch non-existent Gmail mailboxes
    const sortedMx = [...mxRecords].sort((a, b) => (a.priority || 10) - (b.priority || 10));
    const probeHost = sortedMx[0] && sortedMx[0].exchange;
    if (probeHost) {
      const mailboxCheck = await probeMailboxExists(probeHost, clean).catch(() => ({ inconclusive: true }));
      if (mailboxCheck && mailboxCheck.exists === false) {
        return {
          ok: false,
          error: `The mailbox "${clean}" does not exist on ${domain}. Please enter your real email address.`
        };
      }
    }
  } catch (err) {
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA' || err.code === 'ENXDOMAIN') {
      return { ok: false, error: `Email domain "${domain}" does not exist. Please use a real email address.` };
    }
    // On offline/DNS timeout environments, fall through gracefully after syntax/disposable checks
  }

  return { ok: true };
}

function probeMailboxExists(mxHost, targetEmail) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: mxHost, port: 25 });
    sock.setTimeout(3000);
    let stage = 0;
    let buf = '';
    let settled = false;

    const finish = (res) => {
      if (settled) return;
      settled = true;
      try {
        sock.destroy();
      } catch (_) {}
      resolve(res);
    };

    sock.on('timeout', () => finish({ inconclusive: true }));
    sock.on('error', () => finish({ inconclusive: true }));
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      if (lines.length < 2) return;
      const lastComplete = lines[lines.length - 2];
      if (!/^\d{3} /.test(lastComplete)) return;
      buf = lines[lines.length - 1];
      const code = Number(lastComplete.slice(0, 3));

      if (stage === 0 && code === 220) {
        stage = 1;
        sock.write('EHLO wowcody.local\r\n');
      } else if (stage === 1 && code === 250) {
        stage = 2;
        sock.write('MAIL FROM:<verify@wowcody.local>\r\n');
      } else if (stage === 2 && code === 250) {
        stage = 3;
        sock.write(`RCPT TO:<${targetEmail}>\r\n`);
      } else if (stage === 3) {
        sock.write('QUIT\r\n');
        if (code === 550 || code === 551 || code === 553) {
          finish({ exists: false });
        } else if (code === 250 || code === 251) {
          finish({ exists: true });
        } else {
          finish({ inconclusive: true });
        }
      } else {
        finish({ inconclusive: true });
      }
    });
  });
}

function getSmtpConfig() {
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const from = String(process.env.SMTP_FROM || user).trim();
  return {
    configured: Boolean(user && pass),
    host,
    port,
    user,
    pass,
    from
  };
}

function sendSmtpRaw({ host, port, user, pass, from, to, subject, textBody, htmlBody }) {
  return new Promise((resolve, reject) => {
    const useTls = port === 465;
    const socket = useTls
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });

    socket.setTimeout(12000);
    let buffer = '';
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    };

    const readResponse = () =>
      new Promise((res, rej) => {
        const check = () => {
          const lines = buffer.split(/\r?\n/);
          for (let i = 0; i < lines.length - 1; i++) {
            const line = lines[i];
            if (/^\d{3} /.test(line)) {
              buffer = lines.slice(i + 1).join('\n');
              const code = Number(line.slice(0, 3));
              cleanup();
              res({ code, message: lines.slice(0, i + 1).join('\n') });
              return;
            }
          }
        };
        const onData = (chunk) => {
          buffer += chunk.toString('utf8');
          check();
        };
        const onErr = (e) => {
          cleanup();
          rej(e);
        };
        const cleanup = () => {
          socket.off('data', onData);
          socket.off('error', onErr);
        };
        socket.on('data', onData);
        socket.on('error', onErr);
        check();
      });

    const cmd = async (line, expectedPrefix) => {
      socket.write(line + '\r\n');
      const resp = await readResponse();
      if (!String(resp.code).startsWith(expectedPrefix)) {
        throw new Error(`SMTP error (${resp.code}): ${resp.message}`);
      }
      return resp;
    };

    socket.on('timeout', () => fail(new Error('SMTP connection timed out')));
    socket.on('error', fail);

    (async () => {
      try {
        const greet = await readResponse();
        if (greet.code !== 220) throw new Error(`Unexpected SMTP greeting: ${greet.message}`);
        await cmd(`EHLO wowcody.local`, '2');
        await cmd('AUTH LOGIN', '3');
        await cmd(Buffer.from(user, 'utf8').toString('base64'), '3');
        await cmd(Buffer.from(pass, 'utf8').toString('base64'), '2');
        await cmd(`MAIL FROM:<${user}>`, '2');
        await cmd(`RCPT TO:<${to}>`, '2');
        await cmd('DATA', '3');

        const boundary = `wc_${Date.now().toString(36)}`;
        const rawMail = [
          `From: ${from}`,
          `To: ${to}`,
          `Subject: ${subject}`,
          'MIME-Version: 1.0',
          `Content-Type: multipart/alternative; boundary="${boundary}"`,
          '',
          `--${boundary}`,
          'Content-Type: text/plain; charset=utf-8',
          '',
          textBody,
          '',
          `--${boundary}`,
          'Content-Type: text/html; charset=utf-8',
          '',
          htmlBody,
          '',
          `--${boundary}--`,
          '.'
        ].join('\r\n');

        await cmd(rawMail, '2');
        socket.write('QUIT\r\n');
        settled = true;
        socket.end();
        resolve({ sent: true });
      } catch (err) {
        fail(err);
      }
    })();
  });
}

async function sendVerificationEmail(toEmail, name, code) {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const safeName = String(name || 'Developer').replace(/[<>]/g, '');
  const subject = `${code} is your WowCody verification code`;
  const textBody = [
    `Hi ${safeName},`,
    '',
    `Your WowCody 6-digit verification code is: ${code}`,
    'This code expires in 15 minutes.',
    '',
    'If you did not request this, you can safely ignore this email.'
  ].join('\n');

  const htmlBody = `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#090b10;color:#f3f4f6;padding:32px;border-radius:12px;max-width:480px;margin:0 auto;">
      <div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#d99b66;margin-bottom:12px;">WOWCODY STUDIO</div>
      <h2 style="margin:0 0 12px;font-weight:600;color:#ffffff;">Verify your email address</h2>
      <p style="margin:0 0 22px;color:#9ca3af;font-size:14px;line-height:1.6;">
        Hi ${safeName}, enter this 6-digit security code in WowCody to activate your account:
      </p>
      <div style="background:#11141c;border:1px solid rgba(217,155,102,0.45);border-radius:10px;padding:18px;text-align:center;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:10px;color:#fff6ed;margin-bottom:20px;">
        ${code}
      </div>
      <p style="margin:0;color:#6b7280;font-size:12px;">Expires in 15 minutes.</p>
    </div>
  `;

  await sendSmtpRaw({
    ...cfg,
    to: toEmail,
    subject,
    textBody,
    htmlBody
  });

  return { sent: true };
}

module.exports = {
  verifyRealEmailAddress,
  getSmtpConfig,
  sendVerificationEmail
};
