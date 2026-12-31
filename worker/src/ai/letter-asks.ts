// What the client wants to see in a proposal, taken from the post by code, so the AI can't overlook any of it.

/** Where a post starts talking to the person who applies. */
const STARTS = /\b(?:please|kindly|also|then)\s+(?:also\s+)?(?:reply|respond|include|share|send|provide|mention|attach|describe|answer|tell|specify|state|list)\b|\bwhen applying\b|\bto (?:apply|be considered)\b|\bin your (?:proposal|application|cover letter|bid|reply|response|message)\b|\b(?:send|tell|show) (?:us|me)\b|\bplease send your (?:application|proposal)\b|\binterested in connecting with developers that\b/gi;
const ITEM = /^\s*(?:\d{1,2}[.)]|[-•*–])\s+(\S.*)$/;
const clean = (s: string) => s.replace(/\*\*/g, '').replace(/^\s*(?:\d{1,2}[.)]|[-•])\s+/, '').replace(/^\s*to apply:?\s+/i, '').replace(/\s+/g, ' ').trim().replace(/[;,:]$/, '').slice(0, 300);

/** Each thing the post asks an applicant to say or show, in the client's order and words. At most 10. */
export function requests(post: string): string[] {
  const found: { at: number; to: number; text: string }[] = [], add = (at: number, to: number, text: string) => {
    if (clean(text).length > 7 && !found.some((x) => at < x.to && to > x.at)) found.push({ at, to, text: clean(text) });
  };
  for (const start of post.matchAll(STARTS)) {
    const at = start.index, rest = post.slice(at), stop = rest.search(/\n/), first = stop < 0 ? rest : rest.slice(0, stop);
    // "Please reply with: 1) price. 2) timeline." on one line
    const inline = [...first.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+/g)];
    if (inline.length > 1) {
      inline.forEach((m, i) => { const from = at + m.index + m[0].length, to = i + 1 < inline.length ? at + inline[i + 1]!.index : at + first.length; add(from, to, post.slice(from, to)); });
      continue;
    }
    // or a list on the lines below it
    let from = at + first.length + 1, listed = 0;
    for (const line of post.slice(from).split('\n')) {
      const item = ITEM.exec(line);
      if (item) { add(from, from + line.length, item[1]!); listed++; } else if (line.trim() && (listed || !/^\s*(?:send us|please|in your)/i.test(line))) break;
      from += line.length + 1;
    }
    if (listed) continue;
    // or a plain sentence, which may run over a few short lines
    const sentence = /^[\s\S]*?(?:[.!?](?=\s|$)|\n\s*\n|$)/.exec(rest)![0], before = /[^.!?\n]*$/.exec(post.slice(0, at))![0];
    add(at - before.length, at + sentence.length, before + sentence);
  }
  // Questions to the person who applies can stand anywhere in the post.
  for (const m of post.matchAll(/[^.!?\n]*\byour?\b[^.!?\n]*\?/gi)) add(m.index, m.index + m[0].length, m[0]);
  // The first word and Upwork's own question fields are looked after elsewhere.
  return found.sort((a, b) => a.at - b.at).map((x) => x.text).filter((x) => !/\b(?:start|begin)\b.*\bword\b|\banswer (?:all )?(?:the|these|our) (?:screening )?questions\b/i.test(x)).slice(0, 10);
}

/** The client wants to see work: the one case where a second project helps. */
export const wantsWork = (asked: string[], post: string) => asked.some((x) => /\b(links?|examples?|samples?|portfolio|references?|similar|relevant projects?|apps? you|work you)\b/i.test(x))
  || /\b(?:send|share|show|include|attach|provide|link|see)\b.{0,40}\b(?:examples|samples|portfolio|similar (?:work|projects?|apps?)|past work|previous work)\b|\bportfolio required\b/i.test(post);
export const wantsFixedPrice = (asked: string[]) => asked.some((x) => /\bfixed[- ]?price|\bfixed (?:cost|quote)\b/i.test(x));
export const wantsTime = (asked: string[]) => asked.some((x) => /\b(timeline|time ?frame|turnaround|delivery|completion|how long|deadline)\b/i.test(x));
export const wantsTotal = (asked: string[]) => asked.some((x) => /\b(estimated? (?:cost|price|budget)|total cost|cost and|quote|your price|milestone breakdown)\b/i.test(x));
/** Badges and scores stay out of a letter, unless the client made them a condition. */
export const wantsBadge = (post: string) => /\btop[- ]rated\b|\bjob success\b|\bjss\b/i.test(post);

/** The name under the post: "Thank you, Rana" on the last lines, or "I'm Tom" in the text. */
export function signature(post: string): string {
  const lines = post.trim().split('\n').map((l) => l.trim()).filter(Boolean), end = lines.at(-1) ?? '', before = lines.at(-2) ?? '';
  const name = /^[-–~]?\s*(\p{Lu}\p{Ll}{1,19})(?:\s(\p{Lu}[\p{L}.]*))?[.!]?$/u.exec(end);
  if (name && !/^(?:team|studios?|llc|ltd|inc|agency|group|labs?|media|digital|solutions|company|software)$/i.test(name[2] ?? '') && (/^[-–~]/.test(end) || /^(?:many |kind |best |warm )?(?:thanks?(?: you)?|regards|best|cheers|sincerely)\b[^\n]{0,25}$/i.test(before))) return name[1]!;
  return /\b(?:[Mm]y name is|[Mm]y name['’]s|I['’]m|I am|[Tt]his is)\s+(\p{Lu}\p{Ll}{1,19})(?=\s*(?:[,.!]|\band\b|\n))/u.exec(post)?.[1] ?? '';
}

const wordsOf = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
/** Leaves out what one of Upwork's own question fields asks as well: that is answered there, once. */
export const without = (asked: string[], questions: string[]) => asked.filter((x) => {
  const words = [...wordsOf(x)];
  return !questions.some((q) => { const there = wordsOf(q); return words.length > 0 && words.filter((w) => there.has(w)).length >= Math.max(2, words.length * 0.6); });
});

// ── The price ────────────────────────────────────────────────────────────
const MONEY = /\b(?:rates?|pric(?:e|es|ing)|costs?|quotes?|budget|bid|fees?|how much|salary|compensation)\b/i;
/** The client wants to hear a price. Without that, a letter says nothing about money: Upwork's own form shows the rate already. */
export const wantsPrice = (asked: string[], post = '') => asked.some((x) => MONEY.test(x) && !/\b(?:hire|success|conversion|frame|refresh|error) rates?\b/i.test(x))
  || /\byour\s+(?:\w+\s+){0,2}(?:rate|price|pricing|quote|bid|cost)\b/i.test(post)
  || /\b(?:share|send|include|state|mention|provide|quote|tell us|give us)\b[^.\n]{0,50}\b(?:hourly rate|rates?|price|pricing|quote|cost estimate|estimated cost)\b/i.test(post);

// ── What the client made a condition ─────────────────────────────────────
export interface Condition { kind: 'full' | 'long' | 'hours' | 'solo' | 'now'; say: string }
/** The big things that decide who gets the job, whatever the skills are. */
export function conditions(post: string, agency = false): Condition[] {
  const found: Condition[] = [], add = (kind: Condition['kind'], say: string) => found.push({ kind, say });
  if (/\bfull[- ]time\b|\b40\+?\s*(?:hours|hrs)\s*(?:a|per|\/)\s*week\b/i.test(post) && !/\bpart[- ]time (?:or|and|\/) full[- ]time\b|\bfull[- ]time (?:or|and|\/) part[- ]time\b|\bnot (?:a )?full[- ]time\b/i.test(post)) add('full', 'full time');
  if (/\blong[- ]term\b|\bfor years\b|\bpermanent\b/i.test(post)) add('long', 'somebody who stays for the long run');
  const hours = /[^.\n]*\b(?:time ?zone|overlap|working hours|business hours)\b[^.\n]*/i.exec(post)?.[0].trim();
  if (hours) add('hours', `their hours: "${hours.slice(0, 160)}"`);
  if (!agency && /\bno agenc(?:y|ies)\b|\bnot agenc(?:y|ies)\b|\bindividual freelancers? only\b|\bnothing outsourced\b/i.test(post)) add('solo', 'one person who does the work alone, no agency');
  if (/\b(?:start|available|begin) (?:immediately|asap|right away|this week)\b/i.test(post)) add('now', 'an early start');
  return found;
}

// ── Skills the profile doesn't show ──────────────────────────────────────
/** Tools with a name of their own, and what else counts as showing them. */
const TOOLS: [string, RegExp][] = ([
  ['Python'], ['Django'], ['FastAPI'], ['Flask'], ['PHP'], ['Laravel'], ['WordPress'], ['Shopify'], ['Ruby', 'ruby(?: on rails)?'], ['Java(?!Script)'], ['Kotlin'], ['Swift', 'swift(?:ui)?'], ['Go(?:lang)', 'golang'], ['Rust'], ['C#', 'c#|\\.net'], ['C\\+\\+'], ['\\.NET', '\\.net|c#'],
  ['TypeScript'], ['JavaScript', 'javascript|typescript|react|node'], ['Node(?:\\.js|JS)?', 'node(?:\\.?js)?|express(?:js)?'], ['React Native'], ['React(?:\\.js|JS)?(?! Native)', 'react(?:\\.js|js)?|next\\.js'], ['Next\\.?js'], ['Vue(?:\\.js)?'], ['Angular'], ['Svelte'], ['Flutter'],
  ['PostgreSQL|Postgres', 'postgres(?:ql)?|supabase'], ['MySQL'], ['MongoDB'], ['Redis'], ['Supabase'], ['Firebase'], ['GraphQL'], ['AWS'], ['Azure'], ['GCP|Google Cloud'], ['Docker'], ['Kubernetes'], ['Terraform'],
  ['LiveKit'], ['WebRTC'], ['Agora'], ['OpenCV'], ['TensorFlow'], ['PyTorch'], ['LangChain'], ['n8n'], ['Zapier'], ['Salesforce'], ['HubSpot'], ['Webflow'], ['Figma'], ['Unity'], ['Solidity'], ['Median'], ['Base44']
] as [string, string?][]).map(([name, shows]) => [name, new RegExp(`(?<![\\w.+#])(?:${shows ?? name})(?![\\w+#])`, 'i')]);
const SOFT = /\b(?:plus|bonus|nice to have|helps?|helpful|preferred|ideally|optional|not required|isn['’]t required|good to have|advantage)\b/i;
/** Tools the post asks for that the profile never names. Not the optional ones, and not when one of a choice is there. */
export function missingTools(job: { title: string; description: string; skills: string }, profile: string): string[] {
  const missing = new Set<string>(), lines = job.description.split(/\n|(?<=[.!?])\s+/), optional = lines.filter((line) => SOFT.test(line)).join('\n').toLowerCase();
  for (const line of [job.title, ...lines, ...job.skills.split(',')]) {
    if (SOFT.test(line)) continue;
    const here = TOOLS.map(([name, shows]) => ({ at: new RegExp(`(?<![\\w.+#])(?:${name})(?![\\w+#])`).exec(line), shows })).filter((x) => x.at).sort((x, y) => x.at!.index - y.at!.index), gone = here.filter((x) => !x.shows.test(profile));
    if (gone.length < here.length && /\bor\b|\//i.test(line)) continue;
    for (const x of gone) if (!optional.includes(x.at![0].toLowerCase())) missing.add(x.at![0]);
  }
  return [...missing].slice(0, 4);
}
