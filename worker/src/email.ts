// The emails Snag AI sends, and sending them.
import type { Env } from './env';

export interface Email { subject: string; heading: string; text: string; button?: { label: string; url: string }; note?: string }

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const verifyEmail = (url: string): Email => ({
  subject: 'Confirm your email for Snag AI',
  heading: 'Confirm your email',
  text: 'One click and your Snag AI account is ready.',
  button: { label: 'Confirm email', url },
  note: "The link works for 1 hour. If you didn't create an account, you can ignore this email."
});

export const resetPasswordEmail = (url: string): Email => ({
  subject: 'Reset your Snag AI password',
  heading: 'Reset your password',
  text: 'Choose a new password for your Snag AI account.',
  button: { label: 'Choose a new password', url },
  note: "The link works for 1 hour. If you didn't ask for this, ignore this email and your password stays the same."
});

export const finishAccountEmail = (url: string): Email => ({
  subject: 'Finish your Snag AI account',
  heading: 'One step left',
  text: 'Choose a password and your Snag AI account is ready.',
  button: { label: 'Choose a password', url },
  note: "The link works for 1 hour. If you didn't create an account, you can ignore this email."
});

export const alreadyRegisteredEmail = (site: string): Email => ({
  subject: 'You already have a Snag AI account',
  heading: 'You already have an account',
  text: 'Someone tried to sign up with this email address. If it was you, sign in instead, or reset your password if you forgot it.',
  button: { label: 'Sign in', url: `${site}/sign-in.html` },
  note: "If it wasn't you, there's nothing to do. Nobody got into your account."
});

export const changeEmailEmail = (newEmail: string, url: string): Email => ({
  subject: 'Confirm your new email for Snag AI',
  heading: 'Change your email?',
  text: `You asked to change your Snag AI email to ${newEmail}. Confirm it here, then open the link we send to the new address.`,
  button: { label: 'Yes, change it', url },
  note: "If you didn't ask for this, don't click the button, and change your password."
});

export function render(email: Email): { html: string; text: string } {
  const button = email.button
    ? `<a href="${escape(email.button.url)}" style="display:inline-block;padding:14px 26px;border-radius:10px;background:#5B5BF7;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none">${escape(email.button.label)}</a>`
    : '';
  const note = email.note ? `<p style="margin:26px 0 0;font-size:13.5px;line-height:1.6;color:#667085">${escape(email.note)}</p>` : '';
  return {
    html: `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:32px 16px;background:#F7F8FB;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#101828">
<div style="max-width:480px;margin:0 auto;padding:36px 32px;border:1px solid #DDDFEC;border-radius:16px;background:#ffffff">
<p style="margin:0 0 26px;font-size:18px;font-weight:700;letter-spacing:-.02em"><img src="https://snagai.pro/assets/logo.png" width="30" height="30" alt="" style="vertical-align:middle;margin-right:9px">Snag AI</p>
<h1 style="margin:0 0 10px;font-size:23px;line-height:1.25;letter-spacing:-.02em">${escape(email.heading)}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#344054">${escape(email.text)}</p>
${button}${note}
</div></body></html>`,
    text: [email.heading, email.text, email.button && `${email.button.label}: ${email.button.url}`, email.note].filter(Boolean).join('\n\n')
  };
}

export async function sendEmail(env: Env, to: string, email: Email): Promise<void> {
  const { html, text } = render(email);
  if (env.EMAIL_MODE !== 'send') {
    console.log(`\n[email to ${to}] ${email.subject}\n${email.button?.url ?? text}\n`);
    return;
  }
  await env.EMAIL.send({ to, from: { email: env.EMAIL_FROM, name: 'Snag AI' }, subject: email.subject, html, text });
}
