// Read inside Upwork's own page, where its data is complete. Each function is sent to the
// page by background.js, so it can't use anything outside itself.
Snag.pageData = {
  /** The job: activity, client and requirements. Upwork fills it in a moment after the page opens. */
  job: async function () {
    try {
      // window.__NUXT__.vuex is a one-time SSR snapshot — it's only ever
      // populated for a route that did a full document load. Upwork is an
      // SPA; landing on a job page via client-side nav from the feed/search
      // (the overwhelming common case) never touches it at all, so polling
      // it just waits on a value that can't change. Same bug already found
      // and fixed for agency pages (see agency-data.js) by reading the live
      // reactive store instead — applying that fix here too. Keep the SSR
      // snapshot as a fallback in case a hard-reload landing has it before
      // the live store finishes hydrating.
      let jd = null;
      for (let i = 0; i < 15; i++) {
        jd = window.$nuxt?.$store?.state?.jobDetails || window.__NUXT__?.vuex?.jobDetails;
        if (jd && jd.job) break;
        await new Promise(r => setTimeout(r, 300));
      }
      if (!jd) {
        return null;
      }

      const job      = jd.job      || {};
      const buyer    = jd.buyer    || {};
      const activity = job.clientActivity || {};
      const quals    = job.qualifications || {};
      const stats    = buyer.stats  || {};
      const loc      = buyer.location || {};

      // Time posted — job-reader.js's DOM scrape only searches the
      // sidebar/activity sections (Proposals, Interviewing, etc.); the
      // "Posted X ago" text lives near the job header, outside that scope,
      // so this store read is the only real source for it.
      const postedOn = job.postedOn ? new Date(job.postedOn) : null;
      const mins     = postedOn ? Math.round((Date.now() - postedOn.getTime()) / 60000) : null;
      function fmtAge(m) {
        if (!m) return null;
        const plural = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's') + ' ago';
        if (m < 60)    return plural(m, 'minute');
        if (m < 1440)  return plural(Math.floor(m / 60), 'hour');
        if (m < 10080) return plural(Math.floor(m / 1440), 'day');
        return plural(Math.floor(m / 10080), 'week');
      }

      // Hire rate
      const jobsPosted      = (buyer.jobs || {}).postedCount || 0;
      const totalWithHires  = stats.totalJobsWithHires || 0;
      const clientHireRate  = jobsPosted > 0 ? Math.round((totalWithHires / jobsPosted) * 100) : null;

      // Client rating (null if never rated)
      const clientRating = (stats.feedbackCount || 0) > 0 ? stats.score : null;

      // Client spend
      const totalCharges  = stats.totalCharges;
      const clientSpentNum = totalCharges ? parseFloat(String(totalCharges).replace(/[,$]/g, '')) : 0;

      // English requirement
      const engMap = { 0: null, 1: 'Basic', 2: 'Conversational', 3: 'Fluent', 4: 'Native or Bilingual' };

      // Location restriction
      const hasLocationFilter = !!(quals.locationCheckRequired || quals.countries?.length || quals.regions?.length);
      const reqCountries      = quals.countries  || null;
      const reqRegions        = quals.regions    || null;

      // Talent type
      const talentMap = { 0: 'Any', 1: 'Independent', 2: 'Agency' };

      return {
        // Activity
        // NOTE: proposalCount intentionally omitted — Upwork shows ranges to freelancers,
        // reading the exact count from the store would expose hidden data (ToS risk).
        // We use the DOM-parsed range value from job-reader.js instead.
        hiredCount:          activity.totalHired               ?? 0,
        interviewingCount:   activity.totalInvitedToInterview  ?? null,
        invitesSent:         activity.invitationsSent          ?? null,
        unansweredInvites:   activity.unansweredInvites        ?? null,
        numberOfPositions:   activity.numberOfPositionsToHire  ?? 1,

        // Time
        timePostedMinutes:   mins,
        timePosted:          fmtAge(mins),
        postedOnRaw:         job.postedOn                       || null,
        lastBuyerActivity:   activity.lastBuyerActivity        || null,

        // Client
        paymentVerified:     buyer.isPaymentMethodVerified     ?? null,
        clientHireRate,
        clientRating,
        clientTotalSpent:    totalCharges ? '$' + totalCharges : null,
        clientSpentNum,
        clientAvgRate:       buyer.avgHourlyJobsRate           || null,
        clientLocation:      loc.country                       || null,
        clientTimezone:      loc.countryTimezone               || null,
        clientIsTopClient:   buyer.isTopClient                 || false,
        clientTotalJobs:     jobsPosted,
        clientTotalHires:    totalWithHires,
        clientMemberSince:   (buyer.company || {}).contractDate || null,

        // Requirements
        reqJSS:             quals.minJobSuccessScore > 0 ? quals.minJobSuccessScore : null,
        reqEnglish:         engMap[quals.prefEnglishSkill || 0],
        reqTalentType:      talentMap[quals.type || 0],
        reqRisingTalent:    quals.risingTalent      || false,
        reqMinEarnings:     quals.earnings           || null,
        hasLocationFilter,
        reqCountries,
        reqRegions,

        // Job details
        contractorTier:     job.contractorTier      || null,
        jobType:            job.type === 1 ? 'fixed' : job.type === 2 ? 'hourly' : null,
        engagementDuration: (job.engagementDuration || {}).label || null,
        weeklyHours:        job.workload             || null,
        isContractToHire:   job.isContractToHire    || false,
        requiredConnects:   (jd.connects?.pricing?.price) || null,
        /** Which job this is, to notice when Upwork still holds the previous one. */
        title:              job.title                      || null,
        description:        job.description                || null,
        key:                job.ciphertext || jd.job?.ciphertext || null,
        payMin:             Number(job.extendedBudgetInfo?.hourlyBudgetMin) || null,
        payMax:             Number(job.extendedBudgetInfo?.hourlyBudgetMax) || null,
        budgetNum:          Number(job.budget?.amount) || null,
      };
    } catch(e) { return null; }
  
  },

  /**
   * The freelancer whose profile is open: `raw` holds the facts Upwork's page keeps in full
   * (on screen the overview and long reviews are cut short), `projects` every published
   * portfolio project, `total` how many there should be, `spare` what the top of the page says. Null when it can't be read.
   */
  freelancer: async function () {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    // Upwork moved to a newer framework in 2026; the last way in is for the version before that.
    const find = () => { const el = document.getElementById('__nuxt'); return window.$nuxt?.$store ?? el?.__vue_app__?.config?.globalProperties?.$store ?? el?.__vue__?.$store; };
    const viewer = () => find()?.state?.profileViewer, wanted = /~\w{6,}/.exec(location.pathname)?.[0];
    const here = () => { const v = viewer()?.profile; return v?.profile && (!wanted || !v.identity?.ciphertext || v.identity.ciphertext === wanted) ? v : null; };
    try {
      for (let i = 0; i < 20 && !here(); i++) await nap(300);
      const v = here();
      if (!v) return null;
      const p = v.profile, stats = v.stats ?? {}, state = viewer(), some = (list) => (Array.isArray(list) ? list.filter(Boolean) : []);

      // ── Projects: Upwork loads them in pages, a second or two each. Drafts are private, so they are left alone.
      const found = new Map(), shelf = () => viewer()?.portfolioV2 ?? {};
      const take = () => { for (const x of some(shelf().publishedCurrentPageProjects)) if (x.uid && x.title) found.set(x.uid, x); };
      const load = async (page) => {
        try { await find().dispatch('profileViewer/fetchPortfolioV2Items', { page }); } catch { /* what is on the page already still counts */ }
        for (let i = 0; i < 50 && shelf().isLoading; i++) await nap(120);
        take();
      };
      take();
      await load(1);
      const total = () => shelf().publishedTotalProjects || stats.totalPortfolioItems || 0, size = shelf().publishedCurrentPageLimit || 3;
      let page = 2;
      for (; found.size < total() && page <= Math.min(40, Math.ceil(total() / size) + 1); page++) await load(page);
      if (page > 2) await load(1); // leave the page as it was
      const isLink = (u) => /^https?:\/\//.test(u ?? '');
      /** A small copy of a picture on Upwork, cut to fit. It stays in this browser. */
      const shrink = async (src, w, h) => {
        try {
          const at = new URL(src, location.origin);
          if (!src || at.origin !== location.origin) return '';
          const pic = await createImageBitmap(await (await fetch(at, { signal: AbortSignal.timeout(9000) })).blob()), k = Math.max(w / pic.width, h / pic.height), c = document.createElement('canvas');
          Object.assign(c, { width: w, height: h });
          const ink = c.getContext('2d');
          ink.fillStyle = '#fff'; ink.fillRect(0, 0, w, h); ink.imageSmoothingQuality = 'high';
          ink.drawImage(pic, (w - pic.width * k) / 2, (h - pic.height * k) / 2, pic.width * k, pic.height * k);
          return c.toDataURL('image/webp', 0.84);
        } catch { return ''; }
      };
      const covers = await Promise.all([...found.values()].map((x, i) => (i < 30 ? shrink(x.thumbnail || x.thumbnailOriginal, 576, 360) : '')));
      const projects = [...found.values()].map((x, i) => ({
        cover: covers[i],
        title: x.title.trim(), desc: (x.description ?? '').trim(), role: (x.role ?? '').trim(),
        urls: [...new Set([x.projectUrl, ...some(x.attachments).map((f) => (isLink(f.originalAttachment) ? f.originalAttachment : f.type === 'embeddedLink' ? f.link : ''))].filter(isLink))],
        skills: some(x.tags).map((t) => t.ontologySkill?.prefLabel || t.freeText || '').filter(Boolean)
      }));

      // ── Facts
      const year = (d) => String(d ?? '').slice(0, 4), month = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
      const done = state.workHistory?.assignmentsCompleted ?? {}, jobs = some(v.employmentHistory), certs = some(v.certificates).filter((x) => x.certificate?.name);
      const reviews = some(done.pageItems).filter(({ feedback: f }) => f?.comment && f.commentIsPublic !== false).slice(0, 10).map((x) => ({ ...x.feedback, job: x.title ?? '' }));
      const raw = {
        name: p.shortName || p.name, title: p.title, bio: p.description,
        country: [p.location?.city, p.location?.country].filter(Boolean).join(', '),
        hourlyRate: state.isHideHourlyRate ? '' : stats.hourlyRate?.amount ? String(stats.hourlyRate.amount) : '',
        skillsArr: some(p.skills).map((x) => x.prettyName || x.name).filter(Boolean),
        categories: some(v.jobCategories).flatMap((g) => some(g.selectedCategories).map((x) => x.name)).filter(Boolean),
        completedJobs: done.totalItems, avgRating: stats.totalFeedback ? Number(stats.rating).toFixed(1) : '', reviewCount: stats.totalFeedback,
        reviewsText: reviews.map((f) => `${Number(f.score).toFixed(1)}★ — "${f.comment.trim()}"`).join('\n'),
        employmentSummary: jobs.map((x) => `${x.jobTitle} | ${x.companyName} (${month(x.startDate)} - ${month(x.endDate) || 'Present'})\n${x.description ?? ''}`.trim()).join('\n\n'), employmentCount: jobs.length,
        // for the Profile page only
        show: { work: jobs.map((x) => ({ title: x.jobTitle ?? '', at: x.companyName ?? '', when: `${month(x.startDate)} - ${month(x.endDate) || 'Present'}`, about: (x.description ?? '').trim().slice(0, 500) })), reviews: reviews.map((f) => ({ stars: Number(f.score) || 0, text: f.comment.trim().slice(0, 400), job: f.job })) },
        otherExperience: some(v.otherExperiences).map((x) => `${x.subject}\n${x.description ?? ''}`.trim()).join('\n\n'),
        certifications: certs.map((x) => `${x.certificate.name} (${x.certificate.provider ?? 'no provider'})`).join('\n'), certificationCount: certs.length,
        education: some(v.education).map((x) => `${[x.degree, x.areaOfStudy, x.institutionName].filter(Boolean).join(', ')}${x.dateStarted ? ` (${year(x.dateStarted)}-${year(x.dateEnded)})` : ''}`).join(' | '),
        languages: some(v.languages).map((x) => [x.language?.englishName, x.proficiencyLevel?.proficiencyTitle].filter(Boolean).join(': ')).join(', '),
        availability: v.availability?.capacity?.name, idVerified: p.idv?.isVerified === true, hasVideoIntro: !!v.video
      };
      if (raw.hourlyRate) raw.rate = `$${raw.hourlyRate}/hr`;
      // Only what is really there: a blank never replaces what was read from the screen.
      for (const [k, x] of Object.entries(raw)) if (x === '' || x === undefined || x === null || x === false || x === 0 || (Array.isArray(x) && !x.length)) delete raw[k];
      // Shown at the top of the profile; only needed when Upwork hasn't drawn that part yet.
      const jss = p.hideJss ? null : stats.nSS100BwScore, badge = String(stats.topRatedPlusStatus ?? '').startsWith('top_rated') || stats.topRatedStatus === 'top_rated_plus' ? 'Top Rated Plus' : stats.topRatedStatus === 'top_rated' ? 'Top Rated' : '';
      const earned = v.hideEarnings ? 0 : Number(stats.totalEarnings) || 0;
      const spare = { jss: jss > 0 && jss <= 1 ? `${Math.round(jss * 100)}%` : '', tier: badge, jobs: stats.totalJobsWorked ? String(stats.totalJobsWorked) : '', earnings: earned >= 1000 ? `$${Math.floor(earned / 1000)}K+` : '' };
      const photo = p.portrait?.portrait || document.querySelector('meta[property="og:image"]')?.content || '';
      return { raw, spare, projects, total: Math.max(total(), projects.length), photo: isLink(photo) && !/upwork-logo|placeholder/i.test(photo) ? await shrink(photo, 144, 144) || photo : '' };
    } catch { return null; }
  },

  /** An agency: Upwork keeps it all in one place, except the work history. */
  agency: async function () {
    // The initial SSR snapshot on window.__NUXT__ has an EMPTY staffs array
    // for every team — the real member roster only populates on the live
    // window.$nuxt.$store after a client-side fetch post-hydration. The
    // portfolio (projects.edges) turned out to have the same problem: it
    // read fully populated during manual console exploration (which
    // happens several seconds after navigation, across multiple tool
    // round-trips), but came back empty from the real content script,
    // which fires much sooner at document_idle — so the wait condition
    // below now also blocks on portfolio, not just staff.
    let store = null;
    for (let i = 0; i < 15; i++) {
      store = window.$nuxt && window.$nuxt.$store;
      const ap = store && store.state && store.state.agencyProfile;
      const teams = ap && ap.agency && ap.agency.teams;
      const staffsReady = Array.isArray(teams) && teams[0] && teams[0].staffs && (teams[0].staffs.staffs || []).length > 0;
      // totalCount === 0 is a legitimate "this agency has no portfolio
      // items" state, not a not-loaded-yet state — only block on a
      // mismatch between a non-zero totalCount and empty edges.
      const projectsReady = ap && ap.projects && Array.isArray(ap.projects.edges) &&
        (!ap.projects.totalCount || ap.projects.edges.length > 0);
      if (staffsReady && projectsReady) break;
      await new Promise(r => setTimeout(r, 300));
    }
    if (!store) return null;

    const ap = store.state.agencyProfile || {};
    if (ap.projects && ap.projects.totalCount > 0 && (!ap.projects.edges || !ap.projects.edges.length)) {
    }
    const agency = ap.agency || {};

    const allStaff = (agency.teams || []).flatMap(t => (t.staffs && t.staffs.staffs) || []);
    const toMember = s => ({
      name: (s.personalData || {}).name || '',
      jss: (s.personalData || {}).jobSuccessScore ?? null,
      topRatedStatus: (s.personalData || {}).topRatedStatus || null,
      topRatedPlusStatus: (s.personalData || {}).topRatedPlusStatus || null,
      agencyOwner: !!s.agencyOwner,
    });
    // Upwork's own distinction — MANAGER = "Business managers" section,
    // CONTRACTOR = "Agency members" section on the rendered profile page.
    const managers = allStaff.filter(s => s.memberType === 'MANAGER').map(toMember);
    const members  = allStaff.filter(s => s.memberType === 'CONTRACTOR').map(toMember);

    const portfolio = ((ap.projects || {}).edges || []).map(e => e.node).filter(Boolean).map(p => ({
      title: p.title || '',
      description: p.description || '',
      url: p.projectUrl || '',
    }));

    const services = (agency.services || []).map(s => ({
      occupation: s.occupationName || '',
      description: s.description || '',
    }));

    const featuredClients = (agency.featuredClients || []).map(c => ({
      name: c.name || '',
      description: c.description || '',
    }));

    const locations = (ap.locations || []).map(l => ({
      country: l.country || '', state: l.state || '', city: l.city || '',
    }));

    // clientFocus comes back as enum strings like "LARGE_BUSINESS"
    const humanize = s => s.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ');

    // Work history is not in the store: the component that draws that section holds it.
    // Only the first page loaded by default (~10 closed + ~10 active) is
    // captured, same "sample of reviews" tradeoff the freelancer flow
    // already makes — closedTotal/activeTotal carry the true scale even
    // though item-level detail is a sample, not the full history.
    function readWorkHistory() {
      try {
        // Walk through the page's components until the one that holds the lists.
        const app = document.getElementById('__nuxt').__vue_app__, queue = [app._container._vnode];
        let d = null;
        for (let i = 0; i < queue.length && i < 60_000 && !d; i++) {
          const node = queue[i];
          if (!node || typeof node !== 'object') continue;
          const held = node.component && node.component.data && node.component.data.data;
          if (held && held.closed && Array.isArray(held.closed.workHistoryList)) d = held;
          if (node.component) queue.push(node.component.subTree);
          if (Array.isArray(node.children)) queue.push(...node.children);
          if (node.suspense) queue.push(node.suspense.activeBranch);
        }
        if (!d) return { closedTotal: 0, activeTotal: 0, items: [] };
        const closed = (d.closed || {}).workHistoryList || [];
        const active = (d.active || {}).workHistoryList || [];
        const toItem = c => ({
          title: c.title || '',
          status: c.status || '',
          jobType: c.jobType || '',
          startedOn: c.startedOnDateTime || null,
          endedOn: c.endedOnDateTime || null,
          totalCost: c.totalCost ?? null,
          totalHours: c.totalHours ?? null,
          hourlyRate: c.hourlyRate ?? null,
          rating: c.feedback ? c.feedback.score : null,
          review: (c.feedback && c.feedback.commentPublic) ? (c.feedback.comment || '') : '',
        });
        return {
          closedTotal: (d.closed || {}).totalCount || 0,
          activeTotal: (d.active || {}).totalCount || 0,
          items: [...closed, ...active].map(toItem),
        };
      } catch (e) {
        return { closedTotal: 0, activeTotal: 0, items: [] };
      }
    }

    const owner = agency.ownerStaff && agency.ownerStaff.personalData;

    return {
      name: agency.name || '',
      photo: agency.photo || '',
      description: agency.description || '',
      summary: agency.summary || '',
      jobSuccessScore: agency.jobSuccessScore ?? null,
      topRatedStatus: agency.topRatedStatus || null,
      topRatedPlusStatus: agency.topRatedPlusStatus || null,
      vetted: !!agency.vetted,
      minRate: agency.minRate ?? null,
      maxRate: agency.maxRate ?? null,
      minimumProjectSize: agency.minimumProjectSize || null,
      totalJobs: agency.totalJobs || '0',
      totalEarnings: agency.totalEarnings ?? null,
      totalHours: agency.totalHours ?? null,
      memberSinceDateTime: agency.memberSinceDateTime || null,
      numberOfEmployees: agency.numberOfEmployees || null,
      agencyYearFounded: agency.agencyYearFounded || null,
      clientFocus: (agency.clientFocus || []).map(humanize),
      languages: (agency.languages || [])
        .map(l => [(l.language || {}).englishName, (l.proficiencyLevel || {}).proficiencyTitle].filter(Boolean).join(': '))
        .filter(Boolean),
      awards: (agency.awards || []).map(a => ({ name: a.name || '', description: a.description || '' })),
      skills: (agency.skills || []).map(s => s.preferredLabel).filter(Boolean),
      services,
      featuredClients,
      portfolio,
      workHistory: readWorkHistory(),
      owner: owner ? {
        name: owner.name || '',
        jss: owner.jobSuccessScore ?? null,
        topRatedStatus: owner.topRatedStatus || null,
        topRatedPlusStatus: owner.topRatedPlusStatus || null,
      } : null,
      managers,
      members,
      locations,
    };
  
  }
};
