// Reads the open job: first what is written on the page, then Upwork's own page data,
// which knows more. Anything that can't be read stays null, so nothing is ever guessed.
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

  /** "5 to 10", "Less than 5" or "50+": the words on the page, and the most it can be. */
  function proposals(text) {
    const m = /Proposals[:\s(]+(less than \d+|\d+\s*(?:to|-)\s*\d+|\d+\+?)/i.exec(text);
    if (!m) return { proposalRangeLabel: null, proposalCount: null };
    const label = m[1].replace(/\s+/g, ' ').replace(/^l/, 'L'), n = label.match(/\d+/g).map(Number);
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

  function age(page) {
    const m = /Posted\s+(?:(\d+)\s+(minute|hour|day|week|month)s?\s+ago|(just now|yesterday|last week|last month))/i.exec(page);
    if (!m) return { timePosted: null, timePostedMinutes: null };
    const minutes = m[1] ? m[1] * { minute: 1, hour: 60, day: 1440, week: 10080, month: 43200 }[m[2].toLowerCase()] : { 'just now': 0, yesterday: 1440, 'last week': 10080, 'last month': 43200 }[m[3].toLowerCase()];
    return { timePosted: m[0].replace(/^Posted\s+/i, ''), timePostedMinutes: minutes };
  }

  const NAMES = [
    /([A-Z][a-z]{2,})(?:\s[A-Z][a-z]+)?\s+is\s+(?:an?\s+)?(?:exceptional|great|wonderful|amazing|fantastic|excellent|outstanding|awesome)\s+client/,
    /([A-Z][a-z]{2,})(?:\s[A-Z][a-z]+)?\s+(?:was|is)\s+(?:a\s+)?great\s+(?:client|person|partner)/,
    /[Ww]orking\s+with\s+([A-Z][a-z]{2,})(?:\s[A-Z][a-z]+)?\s+(?:was|is|has)/,
    /[Tt]hanks?\s+(?:to\s+)?([A-Z][a-z]{2,})\s+for/
  ];

  function fromPage() {
    const page = document.body.innerText, side = sideText(page), aboutAt = side.search(/About the client/i), activity = aboutAt > -1 ? side.slice(0, aboutAt) : side;
    const title = first(['h1[data-test="job-title"]', '[data-test="job-title"]', 'h1.m-0', '[class*="JobTitle"]', '[class*="job-title"]', 'h1']) || document.title.replace(/\s+[|–-]\s.*$/, '').trim();
    const description = first(['[data-test="Description"] .air3-truncation', '[data-test="Description"]', '.job-description', '[class*="description"]']).replace(/^Summary\s*\n\s*/, '');
    const skills = [...new Set([...document.querySelectorAll('[data-test="Skill"] span, [data-test="Skill"], .air3-badge span, [data-test="attr-item"] span, .skills-list span, .skills-list .air3-badge, .up-skill-badge')]
      .map((s) => s.innerText.trim()).filter((s) => s.length > 1 && s.length < 60 && !/\n/.test(s)))];
    const asked = page.split(/You will be asked to answer the following questions[^:]*:/)[1]?.split(/\nAbout the client|\nRequired Connects|\nActivity on this job|\nSkills and Expertise/)[0] ?? '';
    const reviews = page.indexOf("Client's recent history"), reviewText = reviews > -1 ? page.slice(reviews, reviews + 600) : '';
    const hourly = /\$([\d,.]+)\s*(?:-|–|to)\s*\$([\d,.]+)\s*(?:\/hr)?\s*\n?\s*Hourly/i.exec(page), fixed = /\$([\d,]+(?:\.\d+)?)\s*\n?\s*Fixed[\s-]price/i.exec(page) ?? /Fixed[\s-]price\s*\n?\s*\$([\d,]+(?:\.\d+)?)/i.exec(page);
    const num = (s) => (s ? parseFloat(s.replace(/,/g, '')) : null), spent = /\$([\d,.]+)([KM]?)\+?\s+total\s+spent/i.exec(side), avg = /\$([\d,]+(?:\.\d+)?)\s*\/hr\s+avg/i.exec(side);
    const verified = /Payment method verified/i.test(side) ? true : /Payment method not verified|Payment unverified/i.test(side) ? false : null;
    return {
      title, description, skills, reviewText, questions: asked.trim().slice(0, 1500),
      budget: first(['[data-test="budget"] strong', '[data-test="Budget"] strong', '[data-test="budget"]', '[data-test="Budget"]', '[class*="BudgetAmount"]', '[data-test="fixed-price"] strong', '[data-test="hourly-rate"] strong']) || (hourly ?? fixed)?.[0].replace(/\s+/g, ' ') || '',
      location: first(['[data-test="client-location"] strong']),
      clientName: NAMES.map((n) => n.exec(reviewText)?.[1]).find(Boolean) ?? /(?:I'm|I am|My name is|This is)\s+([A-Z][a-z]{2,})(?:\s|,|\.)/.exec(description)?.[1] ?? '',
      jobStats: {
        ...proposals(side), ...age(page),
        interviewingCount: int(/Interview(?:ing|s)[:\s(]+(\d+)/i.exec(activity)), invitesSent: int(/Invites(?: sent)?[:\s(]+(\d+)/i.exec(activity)), unansweredInvites: int(/Unanswered invites[:\s]+(\d+)/i.exec(activity)),
        // Only from the activity box: "12 hires" beside the client is about all their jobs.
        hiredCount: int(/Hires?[:\s(]+(\d+)/i.exec(activity)),
        clientHireRate: int(/(\d+)%\s+hire\s+rate/i.exec(side)), clientTotalSpent: spent ? `$${spent[1]}${spent[2]}` : null, clientSpentNum: spent ? num(spent[1]) * ({ K: 1e3, M: 1e6 }[spent[2].toUpperCase()] ?? 1) : null,
        clientAvgRate: avg ? num(avg[1]) : null, clientRating: num(/Rating is (\d+(?:\.\d+)?) out of 5/i.exec(side)?.[1]), clientTotalHires: int(/([\d,]+)\s+hires?,/i.exec(side)), clientTotalJobs: int(/([\d,]+)\s+jobs? posted/i.exec(side)),
        reqJSS: int(/Job Success Score[:\s]+At least\s*(\d+)%/i.exec(side)), reqTalentType: /Talent Type[:\s]+(Independent|Agency|Any)/i.exec(side)?.[1] ?? null,
        paymentVerified: verified, phoneVerified: /Phone number verified|Phone verified/i.test(side),
        jobType: hourly ? 'hourly' : fixed ? 'fixed' : null, payMin: num(hourly?.[1]), payMax: num(hourly?.[2]), budgetNum: num(fixed?.[1]),
        jobUnavailable: /this job is no longer available/i.test(page) || !!document.querySelector('[data-test="job-unavailable"], .job-unavailable, [data-test="not-available"]')
      }
    };
  }

  let last = null; // the job read before this one, on the same page

  /**
   * The whole job, or null when it can't be read for sure. Upwork swaps jobs without reloading:
   * for a second or two the address is new while the page, or its data, is still the old job's.
   */
  Snag.readJob = async () => {
    const id = Snag.jobId(), url = location.href.split(/[?#]/)[0], moved = last && last.id !== id;
    let job, more, before = '';
    for (let i = 0; ; i++) {
      await ready();
      job = fromPage();
      more = await chrome.runtime.sendMessage({ type: 'page', what: 'job' });
      if (Snag.jobId() !== id) return null; // moved on while reading
      const now = JSON.stringify([job.title, job.description, job.jobStats.proposalRangeLabel, job.jobStats.clientTotalSpent]);
      const old = (more?.key && id && more.key !== id) || (moved && now === last.seen);
      if (!old && (!moved || now === before)) { last = { id, seen: now }; break; } // twice the same: it has settled
      if (i >= 24) return null;
      before = old ? '' : now;
      await wait(400);
    }
    if (more) {
      // What Upwork writes on the page wins for these; the rest is more exact in its page data.
      const page = { ...job.jobStats };
      const { key, title, description, ...stats } = more;
      if (title) job.title = title.trim();
      if (description) job.description = description.trim();
      for (const [k, v] of Object.entries(stats)) if (v !== null) job.jobStats[k] = v;
      if (page.timePostedMinutes !== null) Object.assign(job.jobStats, { timePosted: page.timePosted, timePostedMinutes: page.timePostedMinutes });
      if (page.clientHireRate !== null) job.jobStats.clientHireRate = page.clientHireRate;
      job.location ||= more.clientLocation ?? '';
    }
    // Nobody can have hired yet on a first job: "0% hire rate" says nothing about them.
    if (job.jobStats.clientHireRate === 0 && (job.jobStats.clientTotalJobs ?? 0) <= 1) Object.assign(job.jobStats, { clientHireRate: null, newClient: true });
    if (!job.title && !job.description) return null;
    if (!job.description) job.description = document.body.innerText.slice(0, 3000);
    return { id, url, at: Date.now(), ...job };
  };
}
