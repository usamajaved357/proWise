// Accounts: email and password, "Continue with Google", and the emails around them.
// Better Auth serves everything under /api/auth.
import { waitUntil } from 'cloudflare:workers';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { stopBilling } from './billing';
import { alreadyRegisteredEmail, changeEmailEmail, resetPasswordEmail, sendEmail, verifyEmail } from './email';
import type { Env } from './env';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The sites and extension builds allowed to act for a signed-in person. */
export function trustedOrigins(env: Env): string[] {
  const extensions = env.EXTENSION_IDS.split(',').map((id) => id.trim()).filter(Boolean);
  return [env.SITE_URL, ...extensions.map((id) => `chrome-extension://${id}`)];
}

function createAuth(env: Env) {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be set and at least 32 characters long.');
  }
  const later = (task: Promise<unknown>) => waitUntil(task.catch((error) => console.error('[email]', error)));

  return betterAuth({
    appName: 'Snag AI',
    baseURL: env.SITE_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: trustedOrigins(env),

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // Emails go out after the reply, so its speed never shows whether an account exists.
      sendResetPassword: async ({ user, url }) => later(sendEmail(env, user.email, resetPasswordEmail(url))),
      onExistingUserSignUp: async ({ user }) => later(sendEmail(env, user.email, alreadyRegisteredEmail(env.SITE_URL)))
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: HOUR,
      sendVerificationEmail: async ({ user, url }) => later(sendEmail(env, user.email, verifyEmail(url)))
    },

    // The button only shows once both values are set (see /api/options).
    socialProviders: googleReady(env)
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' } }
      : {},

    user: {
      changeEmail: {
        enabled: true,
        // Asks the old address first, then the new one, so a stolen session can't move the account.
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => later(sendEmail(env, user.email, changeEmailEmail(newEmail, url)))
      },
      deleteUser: {
        enabled: true,
        // If the plan can't be stopped, the account stays, so nobody keeps paying without one.
        beforeDelete: async (user) => {
          try {
            await stopBilling(env, user.id);
          } catch (error) {
            console.error('[billing]', error);
            throw new APIError('SERVICE_UNAVAILABLE', { code: 'PLAN_NOT_STOPPED', message: "The plan couldn't be stopped." });
          }
        }
      }
    },

    session: { expiresIn: 30 * DAY, updateAge: DAY, freshAge: DAY },

    rateLimit: {
      enabled: true,
      storage: 'database',
      window: MINUTE,
      max: 100,
      customRules: {
        '/sign-in/email': { window: MINUTE, max: 8 },
        '/sign-up/email': { window: HOUR, max: 10 },
        '/request-password-reset': { window: HOUR, max: 6 },
        '/send-verification-email': { window: HOUR, max: 6 },
        '/reset-password': { window: MINUTE, max: 8 },
        '/change-password': { window: MINUTE, max: 8 },
        '/change-email': { window: HOUR, max: 6 }
      }
    },

    advanced: {
      cookiePrefix: 'snagai',
      backgroundTasks: { handler: waitUntil },
      // Cloudflare sets this header itself; a visitor can't fake it.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] }
    }
  });
}

export type Auth = ReturnType<typeof createAuth>;

export function googleReady(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

let ready: { env: Env; auth: Auth } | undefined;
export function getAuth(env: Env): Auth {
  if (ready?.env !== env) ready = { env, auth: createAuth(env) };
  return ready.auth;
}
