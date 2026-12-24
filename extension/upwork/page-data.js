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
        key:                job.ciphertext || jd.job?.ciphertext || null,
        payMin:             Number(job.extendedBudgetInfo?.hourlyBudgetMin) || null,
        payMax:             Number(job.extendedBudgetInfo?.hourlyBudgetMax) || null,
        budgetNum:          Number(job.budget?.amount) || null,
      };
    } catch(e) { return null; }
  
  },

  /** The photo of the freelancer whose profile is open. */
  photo: function () {
    // 1. Vuex store — profileViewer holds the VIEWED freelancer's data
    try {
      const store = document.getElementById('__nuxt').__vue__.$store;
      const pv = store?.state?.profileViewer;
      const url =
        pv?.profile?.profilePhoto?.publicUrl ||
        pv?.profile?.profilePhoto?.url ||
        pv?.model?.portrait?.publicUrl ||
        pv?.freelancerProfile?.profilePhoto?.publicUrl ||
        pv?.profile?.portrait?.publicUrl;
      if (url && url.startsWith('https://')) return url;
    } catch(e) {}

    // 2. OG image — Upwork sets this to the viewed profile's photo
    try {
      const og = document.querySelector('meta[property="og:image"]');
      if (og?.content?.startsWith('https://') && !/upwork-logo|placeholder/i.test(og.content)) {
        return og.content;
      }
    } catch(e) {}

    // 3. Target the profile content section specifically — skip nav header
    try {
      const sections = [
        document.querySelector('[data-test="portrait"]'),
        document.querySelector('[data-test="pib-portrait"]'),
        document.querySelector('.fe-profile-header'),
        document.querySelector('.pib-top'),
        document.querySelector('main'),
      ].filter(Boolean);
      for (const section of sections) {
        const imgs = section.querySelectorAll('img[src]');
        for (const img of imgs) {
          if (img.src.startsWith('https://') &&
              !/placeholder|default|blank|logo|icon/i.test(img.src) &&
              img.naturalWidth > 40) {
            return img.src;
          }
        }
      }
    } catch(e) {}
    return '';
  
  },

  /** Every published portfolio project. Upwork loads them a few at a time. */
  portfolio: async function () {
    // Dispatch Vuex action to load all published portfolio projects
    // page:1 triggers a fresh full fetch — returns all projects in one call
    try {
      const store = document.getElementById('__nuxt').__vue__.$store;
      await store.dispatch('profileViewer/fetchPortfolioV2Items', { page: 1 });
    } catch(e) {}

    // Also load any additional pages (for profiles with many portfolios)
    const collected = [];
    const seen = new Set();
    let page = 1;
    const limit = 4;
    while (true) {
      try {
        const store = document.getElementById('__nuxt').__vue__.$store;
        const pv2   = store.state.profileViewer.portfolioV2;
        const batch = pv2.publishedCurrentPageProjects || []; // drafts are private, so they are left alone
        let addedNew = false;
        batch.forEach(p => {
          if (p && p.uid && !seen.has(p.uid)) { seen.add(p.uid); collected.push(p); addedNew = true; }
        });
        // If this page returned fewer than the limit, we've reached the end
        if (!addedNew || (pv2.publishedCurrentPageProjects || []).length < limit) break;
        // Load next page
        page++;
        if (page > 20) break; // safety cap
        await store.dispatch('profileViewer/fetchPortfolioV2Items', { page });
        await new Promise(r => setTimeout(r, 300));
      } catch(e) { break; }
    }

    return collected.filter(p => p && p.title).map(p => {
      const urls = [];
      if (p.projectUrl && /^https?:\/\//.test(p.projectUrl)) urls.push(p.projectUrl);
      (p.attachments || []).forEach(a => {
        const u = (a.type === 'embeddedLink' && /^https?:\/\//.test(a.link)) ? a.link : null;
        const o = /^https?:\/\//.test(a.originalAttachment || '') ? a.originalAttachment : null;
        const url = o || u;
        if (url && !urls.includes(url)) urls.push(url);
      });
      const skills = (p.tags || []).map(t => (t.ontologySkill && t.ontologySkill.prefLabel) || t.freeText || '').filter(Boolean);
      return { title: p.title.trim(), desc: (p.description || '').trim(), role: (p.role || '').trim(), urls, skills, _autoRead: true };
    });
  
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

    // Work history is NOT in the Vuex store at all — it's local $data on
    // the Vue component that renders the "Work history" section, found
    // via the heading text since there's no other reliable public hook.
    // Only the first page loaded by default (~10 closed + ~10 active) is
    // captured, same "sample of reviews" tradeoff the freelancer flow
    // already makes — closedTotal/activeTotal carry the true scale even
    // though item-level detail is a sample, not the full history.
    function readWorkHistory() {
      try {
        const headingEl = Array.from(document.querySelectorAll('h1,h2,h3,h4'))
          .find(el => el.children.length === 0 && /^work history$/i.test((el.textContent || '').trim()));
        const section = headingEl && headingEl.closest('.air3-card-section');
        const vm = section && section.__vue__;
        const d = vm && vm.$data && vm.$data.data;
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
