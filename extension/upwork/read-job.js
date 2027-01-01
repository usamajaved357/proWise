// Reads the open job, only when the person asks, and only what is written on the page.
// Anything that can't be read stays null, so nothing is ever guessed.
{
  const first = (selectors) => { for (const s of selectors) { const t = document.querySelector(s)?.innerText?.trim(); if (t) return t; } return ''; };
  const int = (m) => (m ? parseInt(m[1].replace(/,/g, ''), 10) : null);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  /** The job number in the address, like ~0123abc. */
  Snag.jobId = (url = location.href) => /~\w{6,}/.exec(url)?.[0] ?? null;

  /** Upwork draws the activity box last. Without it, proposals would be missing. */
  async function ready() {
    for (let i = 0; i < 20; i++) {
      if (/\n(?:Proposals|Activity on this job)[:\s]/i.test(document.body.innerText)) return;
      await wait(300);
    }
  }

  /** "5 to 10", "Less than 5", "Fewer than 5" or "50+": the words on the page, and the most it can be. */
  function proposals(text) {
    const m = /Proposals[:\s(]+((?:less|fewer) than \d+|\d+\s*(?:to|-)\s*\d+|\d+\+?)/i.exec(text);
    if (!m) return { proposalRangeLabel: null, proposalCount: null };
    const label = m[1].replace(/\s+/g, ' ').replace(/^(less|fewer)/i, 'Less'), n = label.match(/\d+/g).map(Number);
    return { proposalRangeLabel: label, proposalCount: /less/i.test(label) ? n[0] - 1 : /\+/.test(label) ? n[0] : n.at(-1) };
  }

  /** The boxes beside the job, without Upwork's own menus. */
  function sideText(page) {
    const boxes = ['[data-test="sidebar"]', '[data-test="client-info"]', '[data-test="about-client-wrapper"]', '[data-test="job-activity"]', '[data-test="ClientStats"]', '.client-stats', '[class*="sidebar"]', '[class*="AboutClient"]', '[class*="JobActivity"]']
      .map((s) => document.querySelector(s)?.innerText ?? '').filter((t) => /Proposals|Interviewing|Activity on this job|About the client/i.test(t));
    const text = boxes.join('\n');
    if (/Proposals/i.test(text) && /About the client/i.test(text)) return text;
    const at = page.search(/\n(?:Proposals|Interviewing|Activity on this job|About the client)[:\s]/i);
    return text + '\n' + (at > -1 ? page.slice(Math.max(0, at - 200), at + 4000) : page.slice(-5000));
  }

  const AGO = '(?:(\\d+)\\s+(second|minute|hour|day|week|month|year)s?\\s+ago|(just now|yesterday|last week|last month|last year))';
  /** How long ago something was, in the words of the page and in minutes. */
  function ago(before, page) {
    const m = new RegExp(`${before}${AGO}`, 'i').exec(page);
    if (!m) return null;
    const minutes = m[1] ? Math.floor(m[1] * { second: 1 / 60, minute: 1, hour: 60, day: 1440, week: 10080, month: 43200, year: 525600 }[m[2].toLowerCase()]) : { 'just now': 0, yesterday: 1440, 'last week': 10080, 'last month': 43200, 'last year': 525600 }[m[3].toLowerCase()];
    return { words: m[1] ? `${m[1]} ${m[2].toLowerCase()}${m[1] === '1' ? '' : 's'} ago` : m[3], minutes };
  }
  function age(page) { const at = ago('Posted\\s+', page); return { timePosted: at?.words ?? null, timePostedMinutes: at?.minutes ?? null }; }

  Snag.read = { proposals, age }; // the cards on the feed say these the same way

  /** The rest of what the page says about the job and who may apply. */
  function details(page) {
    const place = /Posted[^\n]*\n+([^\n]{2,80})\n+(?:Needs to hire[^\n]*\n+)?Summary/.exec(page)?.[1].trim() ?? '';
    const only = /Only freelancers located in (?:the )?(.+?) may apply/i.exec(page)?.[1] ?? (place && !/^worldwide$/i.test(place) ? place.replace(/\s+only$/i, '') : '');
    const tier = /\n\s*(Entry level|Intermediate|Expert)\s*\n+\s*(?:I am (?:willing|looking)|Experience level)/i.exec(page)?.[1].toLowerCase();
    return {
      numberOfPositions: int(/^[ \t]*Needs to hire (\d+) freelancers?[ \t]*$/im.exec(page)), // only written when it is more than one
      hasLocationFilter: !!only, reqCountries: only ? [Snag.country(only)] : null, contractorTier: { 'entry level': 1, intermediate: 2, expert: 3 }[tier] ?? null,
      engagementDuration: /(Less than (?:1|a) (?:week|month)|1 to 3 months|3 to 6 months|More than 6 months)\s*\n+\s*(?:Duration|Project length)/i.exec(page)?.[1] ?? null,
      requiredConnects: int(/(?:Send a proposal for|Required Connects to submit a proposal):?\s*(\d+)/i.exec(page)), availableConnects: int(/Available Connects:?\s*(\d+)/i.exec(page)), isContractToHire: /contract-to-hire/i.test(page), clientMemberSince: /Member since ([A-Z][a-z]{2} \d{1,2}, \d{4})/.exec(page)?.[1] ?? null
    };
  }
  /** The client's country: the first line about them that is not a number, a badge or a rating. */
  function country(page) {
    const lines = (/About the client\s*\n([\s\S]{0,700})/i.exec(page)?.[1] ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
    const line = lines.slice(0, 9).find((s) => /^[A-Z][A-Za-z .,'&()-]{2,40}$/.test(s) && !/verified|rating|review|spent|hire|posted|member|payment|phone|quality|preview/i.test(s));
    return line ? Snag.country(line) : '';
  }

  /**
   * What freelancers wrote about this client, one review per line, newest first. Often the client's
   * first name is in there. Under each review stands "To freelancer:" with what the client wrote
   * back: that names the freelancer, so it is left out.
   */
  function aboutClient(page) {
    const list = (page.split(/\nClient['’]s recent history[^\n]*\n/i)[1] ?? '').split(/\n(?:Other open jobs by this client|Footer navigation)/i)[0], said = [];
    let turn = ''; // whose words come next: 'theirs' a freelancer's, 'back' and 'answer' the client's, '' nobody's
    for (const line of list.split('\n').map((l) => l.trim()).filter(Boolean)) {
      if (/^To freelancer:/i.test(line)) turn = /No feedback given$/i.test(line) ? '' : 'back';
      else if (/^Rating is [\d.]+ out of 5/i.test(line)) turn = turn === 'back' ? 'answer' : 'theirs';
      else if (/^(?:No feedback given|[A-Z][a-z]{2} \d{4} - .*|View more.*|Jobs in progress)$/i.test(line)) turn = '';
      else if (turn === 'theirs' && !/^\d(?:\.\d+)?$/.test(line)) said.push(line.replace(/\s*(?:…|\.\.\.)?\s*\b(?:more|less)$/i, (cut) => (/…|\.\./.test(cut) ? '…' : cut)));
    }
    return said.map((x) => `- ${x}`).join('\n').slice(0, 2400);
  }

  function fromPage() {
    const page = document.body.innerText, looked = ago('Last viewed by client:?\\s+', page), side = sideText(page), aboutAt = side.search(/About the client/i), activity = /Activity on this job([\s\S]*?)(?:\nAbout the client|\nJob link|\nClient.s recent history|$)/i.exec(page)?.[1] ?? (aboutAt > -1 ? side.slice(0, aboutAt) : side);
    const title = first(['h1[data-test="job-title"]', '[data-test="job-title"]', 'h1.m-0', '[class*="JobTitle"]', '[class*="job-title"]', 'h1']) || document.title.replace(/\s+[|–-]\s.*$/, '').trim();
    const description = first(['[data-test="Description"] .air3-truncation', '[data-test="Description"]', '.job-description', '[class*="description"]']).replace(/^Summary\s*\n\s*/, '');
    const skills = [...new Set([...document.querySelectorAll('[data-test="Skill"] span, [data-test="Skill"], .air3-badge span, [data-test="attr-item"] span, .skills-list span, .skills-list .air3-badge, .up-skill-badge')]
      .map((s) => s.innerText.trim()).filter((s) => s.length > 1 && s.length < 60 && !/\n/.test(s)))];
    const asked = page.split(/You will be asked to answer the following questions[^:]*:/)[1]?.split(/\nAbout the client|\nRequired Connects|\nActivity on this job|\nSkills and Expertise/)[0] ?? '';
    const hourly = /\$([\d,.]+)\s*(?:-|–|to)\s*\$([\d,.]+)\s*(?:\/hr)?\s*\n?\s*Hourly/i.exec(page), fixed = /\$([\d,]+(?:\.\d+)?)\s*\n?\s*Fixed[\s-]price/i.exec(page) ?? /Fixed[\s-]price\s*\n?\s*\$([\d,]+(?:\.\d+)?)/i.exec(page);
    const num = (s) => (s ? parseFloat(s.replace(/,/g, '')) : null), spent = /\$([\d,.]+)([KM]?)\+?\s+total\s+spent/i.exec(side), avg = /\$([\d,]+(?:\.\d+)?)\s*\/hr\s+avg/i.exec(side);
    const verified = /Payment method verified/i.test(side) ? true : /Payment method not verified|Payment unverified/i.test(side) ? false : null;
    return {
      title, description, skills, reviewText: aboutClient(page), questions: asked.trim().slice(0, 1500),
      budget: first(['[data-test="budget"] strong', '[data-test="Budget"] strong', '[data-test="budget"]', '[data-test="Budget"]', '[class*="BudgetAmount"]', '[data-test="fixed-price"] strong', '[data-test="hourly-rate"] strong']) || (hourly ?? fixed)?.[0].replace(/\s+/g, ' ') || '',
      location: first(['[data-test="client-location"] strong']) || country(page),
      clientName: '', // the server looks for it in the post and the reviews
      jobStats: {
        ...details(page), ...proposals(/Proposals/i.test(activity) ? activity : side), ...age(page), clientViewed: looked?.words ?? null, clientViewedMinutes: looked?.minutes ?? null, clientLocation: country(page) || null,
        interviewingCount: int(/Interview(?:ing|s)[:\s(]+(\d+)/i.exec(activity)), invitesSent: int(/Invites(?: sent)?[:\s(]+(\d+)/i.exec(activity)), unansweredInvites: int(/Unanswered invites[:\s]+(\d+)/i.exec(activity)),
        // Only from the activity box: "12 hires" beside the client is about all their jobs.
        hiredCount: int(/Hires?[:\s(]+(\d+)/i.exec(activity)),
        clientHireRate: int(/(\d+)%\s+hire\s+rate/i.exec(side)), clientTotalSpent: spent ? `$${spent[1]}${spent[2]}` : null, clientSpentNum: spent ? num(spent[1]) * ({ K: 1e3, M: 1e6 }[spent[2].toUpperCase()] ?? 1) : null,
        clientAvgRate: avg ? num(avg[1]) : null, clientRating: num(/Rating is (\d+(?:\.\d+)?) out of 5/i.exec(side)?.[1]), clientTotalHires: int(/([\d,]+)\s+hires?,/i.exec(side)), clientTotalJobs: int(/([\d,]+)\s+jobs? posted/i.exec(side)),
        reqJSS: int(/Job Success Score[:\s]+At least\s*(\d+)%/i.exec(side)), reqTalentType: /Talent Type[:\s]+(Independent|Agency|Any)/i.exec(side)?.[1] ?? null,
        paymentVerified: verified, phoneVerified: /Phone number verified|Phone verified/i.test(side),
        jobType: hourly || /\nHourly\s*\n/.test(page) ? 'hourly' : fixed || /\nFixed[- ]price\s*\n/i.test(page) ? 'fixed' : null, payMin: num(hourly?.[1]), payMax: num(hourly?.[2]), budgetNum: num(fixed?.[1]),
        jobUnavailable: /this job is no longer available/i.test(page) || !!document.querySelector('[data-test="job-unavailable"], .job-unavailable, [data-test="not-available"]')
      }
    };
  }

  let last = null; // the job read before this one, on the same page

  /**
   * The whole job, or null when it can't be read for sure. Upwork swaps jobs without reloading:
   * for a second or two the address is new while the page is still the old job's.
   */
  Snag.readJob = async () => {
    const id = Snag.jobId(), url = location.href.split(/[?#]/)[0], moved = last && last.id !== id;
    let job, before = '';
    for (let i = 0; ; i++) {
      await ready();
      job = fromPage();
      if (Snag.jobId() !== id) return null; // moved on while reading
      const now = JSON.stringify([job.title, job.description, job.jobStats.proposalRangeLabel, job.jobStats.clientTotalSpent]);
      if (now === before && !(moved && now === last.seen)) { last = { id, seen: now }; break; } // twice the same: it has settled
      if (i >= 24) return null;
      before = now;
      await wait(400);
    }
    // Nobody can have hired yet on a first job: "0% hire rate" says nothing about them.
    if (job.jobStats.clientHireRate === 0 && (job.jobStats.clientTotalJobs ?? 0) <= 1) Object.assign(job.jobStats, { clientHireRate: null, newClient: true });
    if (!job.title && !job.description) return null;
    if (!job.description) job.description = document.body.innerText.slice(0, 3000);
    return { id, url, at: Date.now(), ...job };
  };
}
