// Reads a freelancer's own profile page, only when they press the button.
Snag.readProfile = (() => {
  // ── Name ─────────────────────────────────────────────────────────────────────
  function readName() {
    const m = document.title.match(/^(.+?)\s*\|\s*Upwork/i);
    const name = m?.[1].split(/\s+[-–|]\s+/)[0].trim(); // "Ann L. - Her title | Upwork"
    if (name?.length > 1 && name.length < 80) return name;
    for (const sel of ['[data-test="pib-name"]','[data-test="freelancer-name"]','h2[class*="name"]']) {
      try { const el = document.querySelector(sel); if (el) { const t = el.innerText.trim().split('\n')[0]; if (t.length > 1 && t.length < 80) return t; } } catch(e) {}
    }
    const h2 = document.querySelector('h2');
    if (h2) { const t = h2.innerText.trim().split('\n')[0]; if (t.length > 1 && t.length < 80 && /[A-Za-z]/.test(t)) return t; }
    return '';
  }

  // ── Title ────────────────────────────────────────────────────────────────────
  function readTitle(pt, rateM) {
    for (const sel of ['[data-test="pib-title"]','[data-test="freelancer-title"]','[class*="developer-tagline"]']) {
      try { const el = document.querySelector(sel); if (el) { const t = el.innerText.trim().split('\n')[0]; if (t.length > 10) return t; } } catch(e) {}
    }
    if (rateM) {
      const idx = pt.indexOf('$' + rateM[1]);
      if (idx > -1) {
        const lines = pt.slice(Math.max(0, idx - 600), idx).split('\n').map(l => l.trim()).filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          const l = lines[i];
          if (l.length > 15 && l.length < 150 && !/^\$|%|Job Success|Total|Rising|Top Rated|Expert/i.test(l)) return l;
        }
      }
    }
    return '';
  }

  // ── Skill validators ─────────────────────────────────────────────────────────
  const UPWORK_TRAITS   = /^(Committed to|Clear Communicator|Accountable for|Detail Oriented|Solution Oriented|Collaborative$|Reliable$|Professional$|Deadline|Self-Motivated|Highly Organized|Effective Communicator|Client Focused|Results Driven|Independent|Interpersonal)/i;
  const PORTFOLIO_NOISE = /^(From \$|\$\d|Your project|Manage project|View project|Add project|Pagination|Current page|go to page|\d+ days delivery|\d+ hrs|of \d+$)/i;
  function isValidSkill(s) {
    if (!s || s.length < 2 || s.length > 60) return false;
    if (UPWORK_TRAITS.test(s) || PORTFOLIO_NOISE.test(s)) return false;
    if (/^\d+(\.\d+)?$/.test(s)) return false;
    if (/\$\d/.test(s)) return false;
    if (/\brating\b|\bout of \d|\bstars?\b|\breview/i.test(s)) return false;
    if (/^\d+\.\d+\s*out|^Rating is/i.test(s)) return false;
    if (/\b(is|was|are|were|have|has|had|will|would|could|should|need|want|looking|help|finishing|fixing|building)\b/i.test(s)) return false;
    if (/^(Help|Need|Want|Looking|Build|Fix|Create|Make|Develop|Design|Get|Find|Add|Update|Improve|Write|Test|Review|Deploy|Manage|Handle|Working|See|Show|View|Click|Go|Back|Next|Prev|Load|Save|Submit|Cancel|Close|Open)$/i.test(s)) return false;
    if (/^Published (on|in)\b|^\d{1,2},?\s+\d{4}$|^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(s)) return false;
    if (/\bdelivery\b|\bpaginat|\bcurrent page|\bgo to page/i.test(s)) return false;
    if (s.split(' ').length > 5) return false;
    return true;
  }

  // ── Skills ───────────────────────────────────────────────────────────────────
  // Upwork's Work History summary shows two auto-generated blocks that must never
  // be treated as the freelancer's editable Skills: "Skills used" (tags Uma infers
  // from completed jobs) and "Insights from completed jobs" (client-endorsed trait
  // words like "Professional", "Reliable"). Upwork sometimes renders all of these
  // with the same badge markup as the real Skills section, so an unscoped DOM query
  // can merge them together. We exclude everything between "Skills used" and
  // "Completed jobs (" — which spans both auto-generated blocks — from the real
  // skills list, while keeping a narrower "Skills used"→"Insights..." slice
  // separately labeled as Uma's inferred tags for informational context only.
  const SKILL_SELECTORS = ['.up-skill-badge','[data-test="FreelancerCard-skill"]','[data-test="skill-badge"]','.skill-name','[class*="skill-badge"]','[class*="skillBadge"]'];

  function findSkillsUsedRange() {
    const all = [...document.querySelectorAll('body *')].filter(el => el.children.length === 0);
    const start = all.find(el => /^skills used$/i.test((el.innerText || '').trim()));
    if (!start) return null;
    const tagsEnd = all.find(el => /^insights from completed jobs$/i.test((el.innerText || '').trim()));
    const fullEnd = all.find(el => /^completed jobs\s*\(/i.test((el.innerText || '').trim()));
    return { start, tagsEnd, fullEnd: fullEnd || tagsEnd };
  }

  function isBetween(el, start, end) {
    if (!start) return false;
    const afterStart = !!(start.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (!afterStart) return false;
    if (!end) return true;
    return !!(el.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function readSkills() {
    const roots = [document.querySelector('[data-test="skills-section"]'), document.querySelector('[class*="skills-section"]'), document].filter(Boolean);
    const range = findSkillsUsedRange();
    for (const root of roots) {
      for (const sel of SKILL_SELECTORS) {
        try {
          const els = [...root.querySelectorAll(sel)].filter(e => !range || !isBetween(e, range.start, range.fullEnd));
          if (els.length > 0) {
            const ex = [...new Set(els.map(e => e.innerText.trim().split('\n')[0].trim()).filter(isValidSkill))];
            if (ex.length >= 2 || root !== document) return ex;
          }
        } catch(e) {}
      }
      if (root === roots[0] && roots.length > 1) continue; break;
    }
    let pt = document.body.innerText;
    const umaStart = pt.search(/Skills used/i);
    if (umaStart > -1) {
      const umaEnd = pt.search(/Completed jobs\s*\(/i);
      pt = umaEnd > umaStart ? pt.slice(0, umaStart) + pt.slice(umaEnd) : pt.slice(0, umaStart);
    }
    const ss = pt.search(/\n(?:Skills|Top Skills)\s*\n/i);
    if (ss > -1) {
      const after = pt.slice(ss + 8, ss + 1200);
      const end   = after.search(/\n(?:Portfolio|Work history|Employment|Education|Testimonials|Certifications|Languages)\s*\n/i);
      const chunk = end > -1 ? after.slice(0, end) : after.slice(0, 500);
      const lines = [];
      for (const l of chunk.split('\n').map(l => l.trim()).filter(l => l.length >= 2 && l.length <= 60 && !/^\d+$/.test(l) && !/^(Skills|See more|Less|Show more)$/i.test(l))) {
        if (UPWORK_TRAITS.test(l) || PORTFOLIO_NOISE.test(l)) break;
        if (isValidSkill(l)) lines.push(l);
      }
      if (lines.length) return [...new Set(lines)];
    }
    return [];
  }

  // ── Uma's AI-inferred "Skills used" tags (informational only, not editable) ───
  function readUmaSkillTags() {
    const range = findSkillsUsedRange();
    if (!range) return [];
    for (const sel of SKILL_SELECTORS) {
      try {
        const els = [...document.querySelectorAll(sel)].filter(e => isBetween(e, range.start, range.tagsEnd));
        if (els.length > 0) {
          return [...new Set(els.map(e => e.innerText.trim().split('\n')[0].trim()).filter(isValidSkill))];
        }
      } catch(e) {}
    }
    return [];
  }

  // ── Employment / Education / Languages ───────────────────────────────────────
  function readEmployment(pt) {
    const emp = []; const sec = document.querySelector('.work-history-section,[class*="work-history"],[data-test*="employment"]');
    if (sec) { sec.querySelectorAll('[class*="air3-card-section"],li').forEach(e => { const t = e.innerText.trim(); if (t.length > 15 && !t.startsWith('Work history')) emp.push(t.slice(0, 250)); }); if (emp.length) return emp; }
    const i = pt.search(/\nEmployment history\s*\n/i), en = pt.search(/\n(?:Education|Languages|Certifications|Portfolio)\s*\n/i);
    if (i > -1) pt.slice(i+20, en>i?en:i+1200).split('\n\n').filter(b=>b.trim().length>20).slice(0,6).forEach(b=>emp.push(b.trim().slice(0,250)));
    return emp;
  }
  function readEducation(pt) {
    const ed = [], i = pt.search(/\nEducation\s*\n/i), en = pt.search(/\n(?:Languages|Certifications|Portfolio|Other Experience)\s*\n/i);
    if (i > -1) pt.slice(i+11, en>i?en:i+600).split('\n').map(l=>l.trim()).filter(l=>l.length>3).slice(0,8).forEach(l=>ed.push(l));
    return ed;
  }
  function readLanguages(pt) {
    const lg = [], i = pt.search(/\nLanguages\s*\n/i);
    if (i > -1) pt.slice(i+11, i+400).split('\n').filter(l=>l.includes(':')||/\b(Native|Fluent|Conversational|Basic)\b/i.test(l)).forEach(l=>lg.push(l.trim()));
    return lg;
  }

  // ── Bio ───────────────────────────────────────────────────────────────────────
  const UI_REJECT = /\b(Edit|Buy Connects|View details|Hours per week|contract to hire|Open to|Verifications|Military|Boost your profile|Video introduction|Profile strength|Documents|Licenses|My Stats|Proposals sent|Job invites|Profile views)\b/i;
  function readBio(pt) {
    for (const sel of ['[data-test="AboutMe-section"] [data-test="pre-line-text"]','[data-test="AboutMe-section"] p','[data-test="overview-content"]','[class*="AboutSection"]','[class*="overview-text"]']) {
      try { const el = document.querySelector(sel); if (el) { const t = el.innerText.trim().replace(/\n+/g,' ').replace(/\s+/g,' '); if (t.length>80&&!UI_REJECT.test(t)) return (t); } } catch(e) {}
    }
    const os = pt.search(/\nOverview\s*\n/i);
    if (os > -1) {
      const after = pt.slice(os+10, os+2000), se = after.search(/\n(?:Work history|Skills|Portfolio|Employment|Education|Certifications|Languages)\s*\n/i);
      const lines = (se>-1?after.slice(0,se):after).split('\n').map(l=>l.trim()).filter(l=>l.length>25&&!UI_REJECT.test(l)&&/[a-z]{4,}/i.test(l));
      if (lines.length) { const t=lines.join(' ').replace(/\s+/g,' ').trim(); if(t.length>80) return (t); }
    }
    for (const b of pt.split('\n\n')) {
      const c = b.trim().replace(/\n+/g,' ').replace(/\s+/g,' ');
      if (c.length>=120&&c.length<=2000&&!UI_REJECT.test(c)&&/[a-z]{5,}.*[a-z]{5,}/i.test(c)&&/[.!?]/.test(c)&&!/^(Languages|Education|Employment|Certifications|Skills)\b/i.test(c)) return (c);
    }
    return '';
  }
  function readAvailability(pt) {
    const m = pt.match(/More than 30 hrs\/week|Less than 30 hrs\/week|As needed[\s—-]+open to offers|As needed/i);
    if (!m) return '';
    const v = m[0].toLowerCase();
    if (v.includes('more than 30')) return 'Available 30+ hrs/week';
    if (v.includes('less than 30'))  return 'Available <30 hrs/week';
    if (v.includes('as needed'))     return 'Available as needed';
    return '';
  }


  /** Everything the letters and the profile audit need, read in one go. */
  return async function readProfile() {
    // Upwork draws the page in pieces; the facts at the top come early, the rest with the work history.
    for (let i = 0; i < 14 && !/Work history|Total (?:jobs|hours|earnings)/i.test(document.body.innerText); i++) await new Promise((r) => setTimeout(r, 300));
    const pt = document.body.innerText;
    const jssM = pt.match(/(\d+)%\s*Job Success/i);
    const rateM = pt.match(/\$(\d+(?:\.\d+)?)\s*\/\s*hr/i);
    const tierM = pt.match(/Expert[\s-]Vetted|Top Rated Plus|Top Rated|Rising Talent/i);
    const earningsM = pt.match(/\$([\d,.]+[KkMm+]*)\s*[\r\n]+Total earnings/i) || pt.match(/Total earnings[\r\n]+\$([\d,.]+[KkMm+]*)/i);
    const jobsM = pt.match(/([\d,]+)\s*[\r\n]+Total jobs/i) || pt.match(/Total jobs[\r\n]+([\d,]+)/i);
    const hoursM = pt.match(/([\d,]+)\s*[\r\n]+Total hours/i) || pt.match(/Total hours[\r\n]+([\d,]+)/i);
    const locM = pt.match(/([\w][\w\s,]+?)\s*[–—-]\s*\d+:\d+\s*(?:am|pm)\s*local time/i);

    const completedM = pt.match(/Completed jobs \((\d+)\)/i);
    const completedJobs = completedM ? parseInt(completedM[1]) : null;

    // Reviews — actual format: "Rating is 5.0 out of 5.\n5.0\nDate\n"review text"\nEndorsed"
    const reviewTexts = [];
    const reviewRe = /Rating is (\d+(?:\.\d+)?) out of 5\.[\s\S]{1,200}?[“”"]([^“”"\n]{10,800})[“”"]/gi;
    let rm;
    while ((rm = reviewRe.exec(pt)) !== null && reviewTexts.length < 8) {
      const rating = rm[1];
      const text = rm[2].trim();
      if (text.length > 10) reviewTexts.push(`${rating}★ — "${text}"`);
    }


    // Project catalog — "You will get " prefix is unique to catalog items
    const catalogTitles = [];
    const catRe = /You will get ([^\n]{10,120})/g;
    let catM;
    while ((catM = catRe.exec(pt)) !== null) catalogTitles.push(catM[1].trim());

    // Upwork's own AI summary of the finished jobs. Between its heading and the text are a switch and a line about Uma.
    const aiSumM = pt.match(/Generated by Uma[^\n]*\n+([\s\S]{20,1200}?)\n+\s*Skills used/i) ?? pt.match(/Summary\n([\s\S]{40,900}?)(?:\nGenerated by|\n+Skills used)/i);
    const aiSummary = aiSumM ? aiSumM[1].replace(/…?\s*Show more\s*$/i, '…').trim() : '';

    // What only the owner sees at the side: whether clients are told they are open for work.
    const openForWork = pt.match(/Open for work\s*\n+\s*(On|Off|Active|Paused|Inactive)\b/i)?.[1] ?? '', profileBoost = pt.match(/Boost your profile\s*\n+\s*(On|Off|Active|Paused|Inactive)\b/i)?.[1] ?? '';

    // Testimonials — curly quotes: "..." and client name on next line
    const testimonials = [];
    const testSection = pt.match(/Testimonials[\s\S]{0,80}?Endorsements from past clients\n([\s\S]{0,3000}?)(?:\nVisibility|\nRequest a new|\nCertifications)/i);
    if (testSection) {
      const tRe = /["""]([^"""]{20,600})["""]\s*\n+([A-Z][a-zA-Z'. ]+)\s*\|/g;
      let tm;
      while ((tm = tRe.exec(testSection[1])) !== null) {
        testimonials.push(`"${tm[1].trim()}" — ${tm[2].trim()}`);
      }
    }

    // Certifications
    const certs = [];
    const certSection = pt.match(/Certifications\n([\s\S]{0,1500}?)(?:\nEmployment history|\nOther experiences|\nFooter)/i);
    if (certSection) {
      const certRe = /^(.{5,80})\nProvider: (.+)/gm;
      let cm;
      while ((cm = certRe.exec(certSection[1])) !== null) {
        certs.push(`${cm[1].trim()} (${cm[2].trim()})`);
      }
    }

    // Employment
    const empSection = pt.match(/Employment history\n([\s\S]{0,8000}?)(?:\nOther experiences|\nFooter navigation)/i);
    const empSummary = empSection ? empSection[1].trim() : '';
    const empCount = (empSection?.[1].match(/\n[A-Z].{10,100}\n\s*\n[A-Z]/g) || []).length || (empSection ? 1 : 0);

    // Other experiences — additional roles Upwork lists separately from Employment history
    const otherExpSection = pt.match(/\nOther experiences\n([\s\S]{0,6000}?)(?:\nFooter navigation|\nTestimonials|\nCertifications|$)/i);
    const otherExperience = otherExpSection ? otherExpSection[1].trim() : '';

    // Video introduction — the "Video introduction" heading appears in the
    // freelancer's own self-view regardless of whether one is recorded (it's
    // a settings/CTA section), so the heading's presence alone is not a
    // signal. A real recorded video shows its duration ("0:45" etc.) directly
    // under the heading; an unrecorded one goes straight to the next section
    // with nothing in between — so the duration timestamp is what we check for.
    const hasVideoIntro = /Video introduction\s*\n\s*\d{1,2}:\d{2}/i.test(pt);

    // ID verification — under "Verifications", the "ID:" label is immediately
    // followed by "Verified" only when Upwork has actually verified it.
    const idVerified = /ID:\s*\n?\s*Verified/i.test(pt);

    // Linked accounts — "GitHub Since YYYY" and "StackOverflow\n<name>" are unique strings
    // that only appear in the linked accounts section, so safe to search full page text
    const githubLinked = /github since \d{4}/i.test(pt);
    const soLinked = /stackoverflow\s*\n[A-Z]/i.test(pt);

    // Response time & availability
    const respM = pt.match(/Avg\. response\n(.+)/i);
    const respTime = respM ? respM[1].trim() : '';
    const availM = pt.match(/(More than 30 hrs\/week|Less than 30 hrs\/week|As needed)/i);
    const availability = availM ? availM[1] : '';

    // Languages
    const langSection = pt.match(/Languages\n([\s\S]{0,300}?)(?:\nVerifications|\nID:)/i);
    const languages = langSection ? langSection[1].trim().replace(/\n/g, ', ') : readLanguages(pt).join(', ') || '';

    // Education
    const eduSection = pt.match(/Education\n([\s\S]{0,400}?)(?:\nLinked accounts|\nTestimonials|\nCertifications)/i);
    const education = eduSection ? eduSection[1].trim().split('\n').filter(l => l.trim()).slice(0, 4).join(' | ') : '';


    const ratings = reviewTexts.map((r) => parseFloat(r)).filter(Number.isFinite);
    const fullBio = (() => {
        // Full bio for audit — don't truncate, metrics are deep in the text.
        // Search from after the hourly-rate line (title/rate always precede the
        // bio) so a title starting with "Full Stack"/"Senior"/etc. doesn't get
        // mistaken for the bio's own opening line.
        const rateIdx = pt.search(/\$\d+(?:\.\d+)?\s*\/\s*hr/i);
        const searchFrom = rateIdx > -1 ? rateIdx : 0;
        const relOs = pt.slice(searchFrom).search(/\n(?:Full Stack|Senior|Junior|Lead|Expert|Freelance|Developer|Designer|Engineer|I build|I am|I help|I create)/i);
        if (relOs > -1) {
          const os = searchFrom + relOs;
          const after = pt.slice(os, os + 6000);
          const end = after.search(/\n(?:Consultations|Portfolio|Work history|more\n)/i);
          return end > -1 ? after.slice(0, end).trim() : after.trim();
        }
        return readBio(pt);
    })();
    // What Upwork's own page data has is complete, so it goes over what was read from the screen.
    const more = await chrome.runtime.sendMessage({ type: 'page', what: 'freelancer' });
    const skillsArr = readSkills();
    const read = {
      projects: more?.projects ?? [], total: more?.total ?? null, photo: more?.photo ?? '',
      raw: {
        name: readName(), title: readTitle(pt, rateM), bio: fullBio || readBio(pt),
        country: locM ? locM[1].trim().split('\n').pop().trim() : '',
        jss: jssM ? jssM[1] + '%' : '', hourlyRate: rateM ? String(+rateM[1]) : '', rate: rateM ? '$' + +rateM[1] + '/hr' : '',
        tier: tierM ? tierM[0] : '', earnings: earningsM ? '$' + earningsM[1] : '', jobs: jobsM ? jobsM[1] : '', hours: hoursM ? hoursM[1] : '',
        skillsArr, umaSkillTags: readUmaSkillTags(), extra: readAvailability(pt),
        completedJobs, avgRating: ratings.length > 2 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : null,
        reviewCount: reviewTexts.length, reviewsText: reviewTexts.join('\n'),
        projectCatalogCount: catalogTitles.length, catalogTitles, aiSummary,
        testimonials: testimonials.join('\n'), testimonialCount: testimonials.length,
        certifications: certs.join('\n'), certificationCount: certs.length,
        employmentSummary: empSummary || readEmployment(pt).join('\n'), employmentCount: empCount, otherExperience,
        education: education || readEducation(pt).join(' | '), languages, responseTime: respTime, availability,
        hasVideoIntro, idVerified, githubLinked, stackOverflowLinked: soLinked, openForWork, profileBoost,
        ...more?.raw
      }
    };
    for (const [k, x] of Object.entries(more?.spare ?? {})) read.raw[k] ||= x;
    return read;
  };
})();
