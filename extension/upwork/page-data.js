// The person's own profile, read inside Upwork's page when they press Save or Sync, because the
// screen cuts texts and links short. Only what the open page has loaded: nothing is fetched. Each function is sent to the
// page by background.js, so it can't use anything outside itself.
Snag.pageData = {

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

      // ── Projects: the ones on the portfolio page that is open now. Drafts are private, so they are left alone.
      const found = new Map(), shelf = viewer()?.portfolioV2 ?? {};
      for (const x of [...some(shelf.publishedCurrentPageProjects), ...some(v.portfolios).filter((x) => x.published === true)]) if (x.uid && x.title && !found.has(x.uid)) found.set(x.uid, x);
      const total = shelf.publishedTotalProjects || stats.totalPortfolioItems || 0;
      const isLink = (u) => /^https?:\/\//.test(u ?? '');
      /** A small copy of a picture the browser already has, cut to fit. It stays in this browser. */
      const shrink = async (src, w, h) => {
        try {
          const at = new URL(src, location.origin);
          if (!src || at.origin !== location.origin) return '';
          const drawn = [...document.images].find((i) => i.complete && i.naturalWidth && new URL(i.currentSrc || i.src, location.origin).pathname === at.pathname);
          const pic = await createImageBitmap(drawn ?? await (await fetch(at, { cache: 'only-if-cached', mode: 'same-origin' })).blob()), k = Math.max(w / pic.width, h / pic.height), c = document.createElement('canvas');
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
      const day = (d) => (/^\d{4}-\d\d-\d\d/.test(d ?? '') ? String(d).slice(0, 10) : ''), running = state.workHistory?.assignmentsInProgress ?? {};
      /** One contract, as clients see it in the work history. What was paid stays out when they hide their earnings. */
      const contract = (x) => ({
        title: x.title ?? '', from: day(x.startedOn), to: day(x.endedOn), type: x.type ?? '', hours: Math.round(Number(x.totalHours) || 0), stars: Number(x.feedback?.score) || null, words: (x.feedback?.commentIsPublic !== false && x.feedback?.comment?.trim().length) || 0,
        paid: v.hideEarnings ? null : Number(x.totalCharges?.amount ?? NaN) >= 0 ? Math.round(Number(x.totalCharges.amount)) : null, rate: Number(x.hourlyRate?.amount) || null,
        skills: some(x.observedHardSkills?.hardSkills).map((s) => s.ontologyMetadata?.ontologyLabel).filter(Boolean).slice(0, 12)
      });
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
        availability: v.availability?.capacity?.name, idVerified: p.idv?.isVerified === true, hasVideoIntro: !!v.video,
        // For the profile audit: how long they are here, and what clients really hired them for.
        memberSince: day(stats.memberSince), lastWorked: day(stats.lastWorkedOn), portfolioTotal: total, hireAgain: stats.hireAgainPercentage ?? '',
        contracts: [...some(done.pageItems ?? done.items).map(contract), ...some(running.pageItems ?? running.items).map((x) => ({ ...contract(x), open: true }))].slice(0, 40),
        openContracts: running.totalItems ?? running.total ?? some(running.pageItems ?? running.items).length
      };
      if (raw.hourlyRate) raw.rate = `$${raw.hourlyRate}/hr`;
      // Only what is really there: a blank never replaces what was read from the screen.
      for (const [k, x] of Object.entries(raw)) if (x === '' || x === undefined || x === null || x === false || x === 0 || (Array.isArray(x) && !x.length)) delete raw[k];
      // Shown at the top of the profile; only needed when Upwork hasn't drawn that part yet.
      const jss = p.hideJss ? null : stats.nSS100BwScore, badge = String(stats.topRatedPlusStatus ?? '').startsWith('top_rated') || stats.topRatedStatus === 'top_rated_plus' ? 'Top Rated Plus' : stats.topRatedStatus === 'top_rated' ? 'Top Rated' : '';
      const earned = v.hideEarnings ? 0 : Number(stats.totalEarnings) || 0;
      const spare = { jss: jss > 0 && jss <= 1 ? `${Math.round(jss * 100)}%` : '', tier: badge, jobs: stats.totalJobsWorked ? String(stats.totalJobsWorked) : '', earnings: earned >= 1000 ? `$${Math.floor(earned / 1000)}K+` : '' };
      const photo = p.portrait?.portrait || document.querySelector('meta[property="og:image"]')?.content || '';
      return { raw, spare, projects, total: Math.max(total, projects.length), photo: isLink(photo) && !/upwork-logo|placeholder/i.test(photo) ? await shrink(photo, 144, 144) || photo : '' };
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
