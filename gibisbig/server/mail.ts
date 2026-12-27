export interface Mail { to: string; subject: string; text: string; link: { label: string; url: string }; stop?: string }
export interface Mailer {
  /** 'test' until EMAIL_FROM is set: Resend's own sender only delivers to the person who owns the Resend account. */
  state: 'test' | 'on';
  /** Sends one email to each person. Never throws: it returns what went wrong, or null. The key stops the same event being sent twice. */
  send(mail: Mail[], key: string): Promise<string | null>;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (m: Mail, site: string) => `<!doctype html><html lang="en"><body style="margin:0;background:#fff3e6;padding:24px 12px;font:17px/1.5 system-ui,Arial,sans-serif;color:#241037">
<div style="max-width:520px;margin:0 auto;background:#fff;border-top:10px solid #ff6a00;padding:26px">
<p style="margin:0 0 18px;font-weight:800;font-size:22px;color:#c44f07"><img src="${esc(site)}/icon-192.png" width="40" height="40" alt="" style="vertical-align:middle;margin-right:6px">GIBISBIG</p>
<h1 style="margin:0 0 10px;font-size:23px;line-height:1.2">${esc(m.subject)}</h1>
<p style="margin:0 0 22px">${esc(m.text)}</p>
<p style="margin:0 0 22px"><a href="${esc(site + m.link.url)}" style="display:inline-block;background:#241037;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:99px">${esc(m.link.label)}</a></p>
<p style="margin:0;font-size:14px;color:#6b5c78">GIBISBIG never asks for your 5 digit code by email.${m.stop ? ` <a href="${esc(site + m.stop)}" style="color:#6b5c78">Stop these emails</a>` : ''}</p>
</div></body></html>`;

/** Email through Resend (https://resend.com). Uses its web API directly, so there is no package to install. */
export function createMailer(key: string, from: string, site: string, post: typeof fetch = fetch): Mailer {
  return {
    state: from ? 'on' : 'test',
    async send(mail, event) {
      for (let i = 0; i < mail.length; i += 100) {
        try {
          const r = await post('https://api.resend.com/emails/batch', {
            method: 'POST', signal: AbortSignal.timeout(6000),
            headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'user-agent': 'gibisbig', 'idempotency-key': `${event}/${i}` },
            body: JSON.stringify(mail.slice(i, i + 100).map((m) => ({
              from: from || 'GIBISBIG <onboarding@resend.dev>', to: [m.to], subject: m.subject, html: page(m, site),
              text: `${m.text}\n\n${m.link.label}: ${site}${m.link.url}\n\nGIBISBIG never asks for your 5 digit code by email.${m.stop ? `\nStop these emails: ${site}${m.stop}` : ''}`,
            }))),
          });
          if (!r.ok) {
            const said = ((await r.json().catch(() => ({}))) as { message?: string }).message ?? `error ${r.status}`;
            console.error('email failed', r.status, said);
            return said;
          }
        } catch (e) { console.error('email failed', (e as Error).message); return 'Resend did not answer. Try again in a minute.'; }
      }
      return null;
    },
  };
}
