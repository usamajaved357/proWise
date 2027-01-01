// The client's first name, for the greeting. Upwork never shows it, but many clients sign their
// post, and many freelancers use it in a review. A wrong name is worse than none, so a name only
// counts when it stands in the text, and "Hi there," is the answer to every doubt.
import { askForText } from './claude';
import type { JobPost } from './input';
import { signature } from './letter-asks';
import type { Env } from '../env';

const NOT_NAMES = new Set(('this that the and for our but all has with your they have from will been when more also just than into over what which their would there could other these those some such even were well then only time like each need want work same know here where most down made both very said high real name call back good days team none great nice dear hello sure glad hope best much many next last first client owner looking seeking hiring based currently please regards founder startup company available ready open he she him her his you mr mrs ms miss sir madam dr prof amazing excellent wonderful awesome fantastic pleasure thanks thank highly overall working super always everything urgent upwork').split(' '));
/** A first name as people write it: Nick, José, Jean-Luc, O'Brien, McKenzie. Not "SaaS" or "API". */
export const isName = (name: string) => /^\p{Lu}(?:\p{Ll}|['’]\p{Lu}\p{Ll})\p{L}{0,18}(?:-\p{Lu}\p{Ll}{1,18})?$/u.test(name) && !/\p{Lu}$/u.test(name) && !NOT_NAMES.has(name.toLowerCase());

const SYSTEM = 'You find the first name of a client, so that a letter can greet them. Reply with that one name, or with the word none. No other words, no punctuation.';
/** Names stand at the start of a post or under it, so a long one loses its middle. */
const ends = (post: string) => (post.length > 2400 ? `${post.slice(0, 1400)}\n[...]\n${post.slice(-900)}` : post);
const question = (job: JobPost) => `On Upwork a CLIENT posts jobs and FREELANCERS do them. What is the first name of the client who posted this job?

WHAT FREELANCERS WROTE ABOUT THIS CLIENT, one review per line, newest first:
${job.reviews.slice(0, 2400) || 'no reviews'}

THE JOB POST, written by the client:
${ends(job.description)}

How to find it:
- In a review, it is the name of the person the freelancer worked for or thanks: "I've worked with Sarah", "Thank you Michael, for the chance", "Jason is one of the best clients", "Anna and her team are easy to work with".
- In the post, it is the name the writer uses for themselves ("I'm Tom", "Sarah here", "Thanks, Mike", a name under the post, also above a P.S. or a job title), or the person the letter should be addressed to. The post counts more than the reviews.
- One review with a clear name is enough.

Reply none when:
- the name belongs to a company, brand, product, tool or place
- it is a colleague or a helper of the client ("Tom's designer Eva"), a freelancer, or the name of the person who wrote the review. After "To freelancer:" stands a freelancer, and what follows is about that freelancer
- there is only a surname, like "Mr. Smith"
- two different people are named as the client and neither is named more often
- nobody is named`;

/** `seen`: where it was found. A name from a review is worth a look by the sender. */
export interface Found { name: string; seen: 'post' | 'review' | '' }
const NOBODY: Found = { name: '', seen: '' };

export async function findClient(env: Env, job: JobPost, sender: string, signal?: AbortSignal): Promise<Found> {
  if (isName(job.clientName)) return { name: job.clientName, seen: 'post' };
  const signed = signature(job.description);
  if (isName(signed)) return { name: signed, seen: 'post' };
  const answer = (await askForText({ env, job: 'name', signal, maxTokens: 2000, system: SYSTEM, user: question(job) })
    .catch(() => '')).trim().replace(/[.!"'“”]+$|^["'“”]+/g, ''); // a letter without the name is still a good letter
  const name = answer.replace(/^\p{Ll}/u, (c) => c.toUpperCase()); // freelancers often write "abby was great"
  if (!isName(name) || name.toLowerCase() === sender.split(/\s+/)[0]?.toLowerCase()) return NOBODY;
  const stands = (text: string) => new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  // Without what an older extension sends along: the client's words about a freelancer.
  const reviews = job.reviews.replace(/To freelancer:[\s\S]*?(?=\n[A-Z][a-z]{2} \d{4} - |$)/g, '');
  return stands(reviews) ? { name, seen: 'review' } : stands(job.description) ? { name, seen: 'post' } : NOBODY;
}
