// What every request carries: the settings, and who is signed in.
import type { Auth } from './auth';
import type { Env } from './env';

type Session = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
export type App = { Bindings: Env; Variables: { user: Session['user'] } };
