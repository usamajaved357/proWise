// How well a job fits: the filters and the score. All worked out here, free and at once.
// `values` are the numbers a filter looks at; null means Upwork didn't show it, and
// a filter never fails a job for something nobody can see.
{
  const money = (v) => (v >= 1000 ? `$${+(v / 1000).toFixed(v < 10_000 ? 1 : 0)}K` : `$${v}`);
  const hours = (v) => (v < 1 ? `${Math.max(1, Math.round(v * 60))} min` : v < 48 ? `${Math.round(v)} hour${Math.round(v) === 1 ? '' : 's'}` : `${Math.round(v / 24)} days`);
  const same = (v) => String(v), pct = (v) => `${v}%`;

  /** key, name, limit is a "max" or a "min", from, to, step, how the limit reads, how a job's value reads */
  Snag.FILTERS = [
    ['score', 'Match', 'min', 0, 90, 5, (v) => (v ? pct(v) : 'any'), pct],
    ['prop', 'Proposals', 'max', 5, 60, 5, (v) => (v >= 60 ? 'any' : same(v)), (v, j) => j.label || same(v)],
    ['hire', 'Hire rate', 'min', 0, 100, 5, pct, pct],
    ['age', 'Job age', 'max', 1, 169, 1, (v) => (v > 168 ? 'any' : hours(v)), hours],
    ['rate', 'Client rating', 'min', 1, 5, 0.1, (v) => (+v).toFixed(1), (v) => (+v).toFixed(1)],
    ['int', 'Interviewing', 'max', 0, 15, 1, same, same],
    ['spent', 'Client spent', 'min', 0, 50_000, 500, (v) => (v ? money(v) : 'any'), money],
    ['inv', 'Invites sent', 'max', 0, 30, 1, same, same],
    ['skill', 'Skill match', 'min', 0, 100, 5, pct, pct],
    ['wage', 'Hourly pay', 'min', 5, 200, 5, (v) => (v ? `$${v}/hr` : 'any'), (v) => `$${v}/hr`], // against the person's range, see Snag.range
    ['fixed', 'Fixed price', 'min', 0, 5000, 50, (v) => (v ? money(v) : 'any'), money],
    ['con', 'Connects needed', 'max', 2, 40, 1, same, same]
  ];
  /** Yes or no: key, name, what to say when it fails */
  Snag.CHECKS = [['pay', 'Payment verified', 'Not verified'], ['past', 'Has hired before', 'Never hired'], ['open', 'Nobody hired yet', 'Already hired'], ['place', 'Open to your country', 'Limited to other places'], ['tier', 'Requirements met', 'Asks for more']];
  /** Kinds of job: key, name, what there is (saved as, short, in full). Switched-off ones are kept in `prefs.not`. */
  Snag.CHOICES = [
    ['type', 'Job type', [['hourly', 'Hourly'], ['fixed', 'Fixed price']]],
    ['level', 'Level', [['1', 'Entry'], ['2', 'Intermediate'], ['3', 'Expert']]],
    ['span', 'Length', [['0', '< 1 mo', 'Under 1 month'], ['1', '1-3 mo', '1 to 3 months'], ['3', '3-6 mo', '3 to 6 months'], ['6', '6+ mo', 'More than 6 months']]]
  ];
  Snag.PRESETS = {
    Conservative: { score: 70, prop: 20, hire: 60, age: 24, rate: 4.5, int: 3, spent: 5000, inv: 5, skill: 50, fixed: 300, con: 16 },
    Balanced: { score: 50, prop: 50, hire: 30, age: 48, rate: 4, int: 6, spent: 500, inv: 10, skill: 30, fixed: 50, con: 25 },
    Aggressive: { score: 20, prop: 60, hire: 0, age: 169, rate: 3, int: 15, spent: 0, inv: 30, skill: 10, fixed: 0, con: 40 }
  };
  Snag.PARTS = [['skills', 'Skills'], ['budget', 'Budget'], ['client', 'Client'], ['comp', 'Competition'], ['time', 'Timing']];

  const number = (v) => { const m = /(\d[\d,]*(?:\.\d+)?)\s*([km])?/i.exec(String(v ?? '')); return m ? parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[m[2]?.toLowerCase()] ?? 1) : null; };
  const norm = (s) => ` ${s.toLowerCase().replace(/[-_/]/g, ' ').replace(/[^a-z0-9+#.\s]/g, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()} `;
  /** Whole words, so "Java" is not "JavaScript"; "React" does count for "React Native". */
  const has = (list, skill) => list.some((mine) => norm(mine).includes(norm(skill)) || norm(skill).includes(norm(mine)));
  const clamp = (v, low = 3, high = 98) => Math.max(low, Math.min(high, Math.round(v)));

  const rateOf = (raw = {}) => number(raw.hourlyRate ?? raw.rate) ?? (raw.minRate ? (number(raw.minRate) + (number(raw.maxRate) ?? number(raw.minRate))) / 2 : null);
  Snag.rateOf = rateOf;
  /**
   * What somebody charges an hour, from their lowest to their highest: it depends on the task. They set it
   * in Alerts, for each profile. Until then it is worked out from the rate on their profile. Null when there is none.
   */
  Snag.range = (profile = Snag.profile(), prefs = Snag.data.prefs) => {
    const set = prefs.range?.[profile?.id]; if (set) return set;
    const raw = profile?.raw ?? {}, rate = rateOf(raw), five = (n, round) => Math.max(5, Math.min(200, round(n / 5) * 5)); if (!rate) return null;
    const low = number(raw.minRate), high = number(raw.maxRate), old = prefs.preset === 'Custom' && prefs.lim.wage; // until 2.3 there was only a lowest pay
    const from = low && high && low < high ? five(low, Math.floor) : old && old < rate ? five(old, Math.round) : five(rate * 0.7, Math.floor);
    return [from, Math.max(from + 5, low && high && low < high ? five(high, Math.ceil) : five(rate * 1.5, Math.ceil))];
  };
  /** Every limit a slider holds. The lowest pay is the start of the person's range. */
  Snag.limits = (prefs) => ({ ...prefs.lim, wage: Snag.range(Snag.profile(), prefs)?.[0] ?? 0 });
  const span = ([from, to]) => `$${from} to $${to}${to >= 200 ? '+' : ''}`;
  Snag.span = span;

  /** What the filters and the score look at, taken from the job and the saved profile. */
  Snag.values = (job, profile) => {
    const s = job.jobStats ?? {}, raw = profile?.raw ?? {}, mine = [...(raw.skillsArr ?? raw.skills ?? []), raw.title ?? raw.summary ?? ''].filter(Boolean), rate = rateOf(raw);
    // Clients often tag a job badly, so a skill of yours that the title names counts too.
    const listed = job.skills ?? [], named = [...(raw.skillsArr ?? raw.skills ?? [])].filter((k) => norm(job.title ?? '').includes(norm(k)) && !has(listed, k));
    const wanted = [...listed, ...named], got = mine.length ? wanted.filter((k) => has(mine, k)) : [], avg = number(typeof s.clientAvgRate === 'object' ? s.clientAvgRate?.amount : s.clientAvgRate), hourly = s.jobType === 'hourly' || (!s.jobType && !!s.payMax), top = s.payMax || avg;
    // Skills are compared by stack: what isn't on the profile but belongs to the same stack is fine.
    const stacks = Snag.stacks([...mine, ...(profile?.fields ?? []), ...(profile?.pieces ?? []).flatMap((x) => x.skills ?? [])]), rest = wanted.filter((k) => !got.includes(k)), kind = new Map(rest.map((k) => [k, mine.length ? Snag.stackOf(k, stacks, wanted) : null])), near = rest.filter((k) => kind.get(k) === 'same'), other = rest.filter((k) => kind.get(k) === 'other');
    const counted = got.length + near.length + other.length + (rest.length - near.length - other.length) / 2; // a word we don't know counts half
    const places = [...(s.reqCountries ?? []), ...(s.reqRegions ?? [])].map((p) => String(p?.name ?? p)), country = raw.country?.split(',').pop().trim() || raw.locations?.[0]?.country || '';
    const missing = [
      s.reqTalentType === 'Agency' && profile?.type !== 'agency' && 'an agency', s.reqTalentType === 'Independent' && profile?.type === 'agency' && 'a freelancer, not an agency',
      s.reqJSS && number(raw.jss ?? raw.jobSuccessScore) !== null && number(raw.jss ?? raw.jobSuccessScore) < s.reqJSS && `${s.reqJSS}% job success`,
      s.reqRisingTalent && !(raw.tier || raw.topRatedStatus) && 'the Rising Talent badge',
      s.reqMinEarnings && number(raw.earnings ?? raw.totalEarnings) !== null && number(raw.earnings ?? raw.totalEarnings) < s.reqMinEarnings && `${money(s.reqMinEarnings)} earned`
    ].filter(Boolean);
    const lasts = String(s.engagementDuration ?? '');
    return {
      type: s.jobType ?? (s.payMax ? 'hourly' : s.budgetNum ? 'fixed' : null), level: s.contractorTier ? String(s.contractorTier) : null, from: Snag.country(s.clientLocation || job.location) || null,
      span: /less than (1|a) (week|month)/i.test(lasts) ? '0' : /1 to 3/.test(lasts) ? '1' : /3 to 6/.test(lasts) ? '3' : /more than 6/i.test(lasts) ? '6' : null,
      fresh: !!s.newClient, label: s.proposalRangeLabel, prop: s.proposalCount ?? null, hire: s.clientHireRate ?? null, age: s.timePostedMinutes === null || s.timePostedMinutes === undefined ? null : s.timePostedMinutes / 60, rate: s.clientRating || null,
      int: s.interviewingCount ?? null, spent: s.clientTotalSpent ? s.clientSpentNum : null, inv: s.invitesSent ?? null, skill: wanted.length && mine.length ? Math.round(((got.length + near.length * 0.9) / counted) * 100) : null,
      wage: hourly ? s.payMax || null : null, fixed: hourly ? null : s.budgetNum || null, con: s.requiredConnects ?? null,
      past: s.clientTotalHires > 0 || s.clientSpentNum > 0 || s.clientHireRate > 0 ? true : s.newClient || s.clientTotalHires === 0 ? false : null, pay: s.paymentVerified ?? null, open: s.hiredCount === null || s.hiredCount === undefined ? null : s.hiredCount < Math.max(1, s.numberOfPositions ?? 1),
      place: !s.hasLocationFilter ? true : !places.length || !country ? null : places.some((p) => p.toLowerCase().includes(country.toLowerCase())), tier: !missing.length,
      // for the words, not for the filters
      missing, places, wanted, got, near, other, mine: mine.length > 0, hourly, my: rate, low: s.payMin || null, top, avg, hires: s.clientTotalHires ?? null,
      // how many people they still need, when they need more than one, and the hours since the client last looked
      seats: s.numberOfPositions > 1 ? s.numberOfPositions : null, left: s.numberOfPositions > 1 ? Math.max(0, s.numberOfPositions - (s.hiredCount ?? 0)) : null, seen: s.clientViewedMinutes === null || s.clientViewedMinutes === undefined ? null : s.clientViewedMinutes / 60
    };
  };

  const fails = (f, v, lim) => v[f[0]] !== null && v[f[0]] !== undefined && (f[2] === 'max' ? !(lim[f[0]] >= f[4]) && v[f[0]] > lim[f[0]] : v[f[0]] < lim[f[0]]);
  Snag.passes = (f, v, prefs) => !fails(f, v, Snag.limits(prefs));
  const said = (words, text) => words.filter((w) => text.toLowerCase().includes(w.toLowerCase()));

  // The same country, however Upwork, Chrome or a person writes it.
  const ALIAS = { 'u.s.': 'united states', usa: 'united states', us: 'united states', 'united states of america': 'united states', uk: 'united kingdom', england: 'united kingdom', 'great britain': 'united kingdom', uae: 'united arab emirates', turkiye: 'turkey', 'czech republic': 'czechia', macau: 'macao', 'russian federation': 'russia', 'viet nam': 'vietnam', burma: 'myanmar', macedonia: 'north macedonia', swaziland: 'eswatini', palestine: 'palestinian territories', 'palestinian territory': 'palestinian territories', holland: 'netherlands', 'ivory coast': "cote d'ivoire", 'democratic republic of the congo': 'congo - kinshasa', 'republic of the congo': 'congo - brazzaville', congo: 'congo - brazzaville', 'cabo verde': 'cape verde' };
  const THREE = 'ABWAW AFGAF AGOAO AIAAI ALAAX ALBAL ANDAD AREAE ARGAR ARMAM ASMAS ATGAG AUSAU AUTAT AZEAZ BDIBI BELBE BENBJ BESBQ BFABF BGDBD BGRBG BHRBH BHSBS BIHBA BLRBY BLZBZ BMUBM BOLBO BRABR BRBBB BRNBN BTNBT BWABW CAFCF CANCA CHECH CHLCL CHNCN CIVCI CMRCM CODCD COGCG COKCK COLCO COMKM CPVCV CRICR CUBCU CUWCW CYMKY CYPCY CZECZ DEUDE DJIDJ DMADM DNKDK DOMDO DZADZ ECUEC EGYEG ERIER ESPES ESTEE ETHET FINFI FJIFJ FLKFK FRAFR FROFO FSMFM GABGA GBRGB GEOGE GGYGG GHAGH GIBGI GINGN GLPGP GMBGM GNBGW GNQGQ GRCGR GRDGD GRLGL GTMGT GUFGF GUMGU GUYGY HKGHK HNDHN HRVHR HTIHT HUNHU IDNID IMNIM INDIN IRLIE IRNIR IRQIQ ISLIS ISRIL ITAIT JAMJM JEYJE JORJO JPNJP KAZKZ KENKE KGZKG KHMKH KIRKI KNAKN KORKR KWTKW LAOLA LBNLB LBRLR LBYLY LCALC LIELI LKALK LSOLS LTULT LUXLU LVALV MACMO MARMA MCOMC MDAMD MDGMG MDVMV MEXMX MHLMH MKDMK MLIML MLTMT MMRMM MNEME MNGMN MNPMP MOZMZ MRTMR MTQMQ MUSMU MWIMW MYSMY MYTYT NAMNA NCLNC NERNE NGANG NICNI NLDNL NORNO NPLNP NRUNR NZLNZ OMNOM PAKPK PANPA PERPE PHLPH PLWPW PNGPG POLPL PRIPR PRKKP PRTPT PRYPY PSEPS PYFPF QATQA REURE ROURO RUSRU RWARW SAUSA SDNSD SENSN SGPSG SLBSB SLESL SLVSV SMRSM SOMSO SRBRS SSDSS STPST SURSR SVKSK SVNSI SWESE SWZSZ SXMSX SYCSC SYRSY TCATC TCDTD TGOTG THATH TJKTJ TKMTM TLSTL TONTO TTOTT TUNTN TURTR TUVTV TWNTW TZATZ UGAUG UKRUA URYUY USAUS UZBUZ VATVA VCTVC VENVE VGBVG VIRVI VNMVN VUTVU WSMWS XKXXK YEMYE ZAFZA ZMBZM ZWEZW';
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  /** Upwork sometimes writes a country as three letters: ARE is the United Arab Emirates. */
  Snag.country = (s) => { const t = String(s ?? '').trim(), at = /^[A-Z]{3}$/.test(t) ? ` ${THREE}`.indexOf(` ${t}`) : -1; return at < 0 ? t : names.of(THREE.slice(at + 3, at + 5)).replace(/ SAR China$| \(.*\)$/, ''); };
  const land = Snag.land = (s) => { const t = String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'").replace(/&/g, 'and').replace(/^saint /, 'st. ').replace(/ \(.*\)$/, '').trim(); return ALIAS[t] ?? t; };

  /** The same number the panel shows. `audit` is the AI's view of this job, if there is one. */
  Snag.scoreOf = (v, prefs, audit) => Snag.score(Snag.parts(v, audit?.profileFit), prefs.imp, audit?.verdict);
  /** Everything about this job that is not what the person wants: [what, the job's value, the limit, whether it is only a slider]. */
  Snag.misses = (v, text, prefs, lim = Snag.limits(prefs)) => [
    ...Snag.FILTERS.filter((f) => !prefs.off[f[0]] && fails(f, v, lim)).map((f) => [f[1], f[7](v[f[0]], v), `${f[2]} ${f[6](lim[f[0]])}`, true]),
    ...Snag.CHOICES.filter(([k]) => v[k] && prefs.not[k]?.includes(v[k])).map(([k, name, all]) => [name, all.filter((x) => x[0] === v[k]).map((x) => x[2] ?? x[1])[0] ?? '', '', false]),
    ...Snag.CHECKS.filter((c) => !prefs.off[c[0]] && v[c[0]] === false).map((c) => [c[1], c[0] === 'tier' ? `Asks for ${v.missing.join(' and ')}` : c[2], '', false]),
    ...prefs.away.filter((c) => v.from && land(c) === land(v.from)).map((c) => ['Client is in', c, '', false]),
    ...said(prefs.bad, text).map((w) => ['The post says', `"${w}"`, '', false])
  ];
  /** Whether the job passes. A few sliders may miss when the person allows it; the rest never. */
  Snag.judge = (v, text, prefs) => { const m = Snag.misses(v, text, prefs); return { m, ok: m.length <= prefs.slack && m.every((x) => x[3]) }; };
  Snag.wanted = (text, prefs) => said(prefs.want, text);
  /** A slider set to "any" stops nothing, so it counts as switched off. */
  Snag.filterOn = (f, prefs) => !prefs.off[f[0]] && (f[0] === 'wage' || !f[6] || f[6](prefs.lim[f[0]]) !== 'any');
  Snag.filterCount = (prefs) => [...Snag.FILTERS, ...Snag.CHECKS].filter((f) => Snag.filterOn(f, prefs)).length + Snag.CHOICES.filter(([k]) => prefs.not[k]?.length).length + (prefs.away.length ? 1 : 0);

  const FIT = { Poor: 12, Moderate: 45, Good: 66, Strong: 84, Excellent: 96 };
  /** The five parts: [out of 100, one word, why]. `fit` is the AI's view of the skills, once there is an audit. */
  Snag.parts = (v, fit) => {
    const part = (score, word, why) => [clamp(score), word, why], list = (a) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.join(', '));
    const { near = [], other = [] } = v, not = (a) => `${list(a)} ${a.length === 1 ? 'is' : 'are'}`;
    const skills = v.skill === null && !fit ? part(50, 'Unknown', v.mine ? 'The post lists no skills. An audit reads the description.' : 'Save your profile to compare skills.')
      : (() => { const n = fit ? (FIT[fit] * 2 + (v.skill ?? FIT[fit])) / 3 : 14 + v.skill * 0.84; return part(n, n >= 80 ? 'Strong' : n >= 45 ? 'Partial' : 'Weak', v.wanted.length ? `${v.got.length} of the ${v.wanted.length} skills they ask for are on your profile.${near.length ? ` ${not(near)} part of the same skill set.` : ''}${other.length ? ` ${not(other)} from a different skill set.` : ''}` : `The AI rates your profile for this job as ${fit.toLowerCase()}.`); })();
    const budget = (() => {
      const mine = Snag.range();
      if (v.hourly) {
        if (!mine || !v.top) return part(55, 'Not shown', mine ? "The client doesn't show an hourly range." : 'Your profile has no rate to compare.');
        const [from, to] = mine, pays = v.low && v.low !== v.top ? `$${v.low} to $${v.top}` : `about $${Math.round(v.top)}`, yours = `You charge ${span(mine)}, depending on the task.`;
        if (v.top < from) return part(66 - (from / v.top - 1) * 150, from > v.top * 1.25 ? 'Too low' : 'Low', `They pay ${pays}. ${yours}`);
        if ((v.low || v.top) > to) return part(98, 'Above your range', `They pay ${pays}. ${yours}`);
        return part(84 + 12 * Math.min(1, (v.top - from) / (to - from)), 'In your range', `They pay ${pays}. ${yours}`);
      }
      if (!v.fixed) return part(55, 'Not shown', "The client doesn't show a budget.");
      if (!mine) return part(55, `$${v.fixed.toLocaleString('en-US')}`, 'Your profile has no rate to compare.');
      const [few, many] = [v.fixed / mine[1], v.fixed / mine[0]].map(Math.round), h = v.fixed / ((mine[0] + mine[1]) / 2);
      return part(h < 4 ? 10 : h < 10 ? 35 : h < 25 ? 62 : 85, h < 4 ? 'Too low' : h < 10 ? 'Low' : h < 25 ? 'Fair' : 'Good', `$${v.fixed.toLocaleString('en-US')} is about ${many < 2 ? 'one hour' : few === many ? `${many} hours` : `${Math.max(1, few)} to ${many} hours`} at what you charge.`);
    })();
    const client = (() => {
      let n = 48; const why = [];
      if (v.pay === true) n += 10; if (v.pay === false) { n -= 25; why.push('payment is not verified'); }
      if (v.hire !== null) { n += (v.hire - 45) * 0.4; why.push(`${v.hire}% hire rate`); }
      if (v.rate !== null) { n += (v.rate - 4.2) * 18; why.push(`${v.rate.toFixed(1)} rating`); }
      if (v.spent !== null) { n += v.spent >= 50_000 ? 16 : v.spent >= 10_000 ? 11 : v.spent >= 1000 ? 5 : -5; why.unshift(`${money(v.spent)} spent`); }
      const text = why.join(', ');
      if (!text && v.pay === null) return part(50, 'Unknown', "Upwork doesn't show the client's history here.");
      return part(n, n >= 80 ? 'Reliable' : n >= 60 ? 'Good' : n >= 40 ? 'Mixed' : 'Risky', text ? `${text[0].toUpperCase()}${text.slice(1)}.` : 'A new client: nothing to go on yet.');
    })();
    const comp = v.prop === null && v.int === null ? part(50, 'Unknown', "Upwork doesn't show the proposals here.")
      // More places to fill make a crowd easier to beat. A client who stopped looking makes any crowd harder.
      : (() => { const n = 100 - ((v.prop ?? 10) * 1.6 + (v.int ?? 0) * 5) / Math.sqrt(Math.max(1, v.left ?? 1)) - (v.seen > 168 ? 25 : v.seen > 72 ? 12 : 0); return part(n, n >= 78 ? 'Low' : n >= 50 ? 'Moderate' : n >= 25 ? 'High' : 'Very high', `${v.prop === null ? '' : `${v.label || v.prop} proposals`}${v.prop !== null && v.int !== null ? ' and ' : ''}${v.int === null ? '' : `${v.int} interview${v.int === 1 ? '' : 's'}`} so far${v.left > 1 ? `, for ${v.left} places` : ''}.${v.seen === null || v.seen === undefined ? '' : ` The client last looked ${v.seen < 1 ? 'less than an hour' : hours(v.seen)} ago.`}`); })();
    const time = v.age === null ? part(55, 'Unknown', "Upwork doesn't show when it was posted.") : part(v.age <= 1 ? 98 : v.age <= 6 ? 90 : v.age <= 24 ? 72 : v.age <= 72 ? 45 : 18, v.age <= 6 ? 'Early' : v.age <= 24 ? 'Today' : v.age <= 72 ? 'Late' : 'Old', `Posted ${hours(v.age)} ago.`);
    return { skills, budget, client, comp, time };
  };

  /**
   * Whether there is still a chance, in a few words, from what the page says about the crowd and the client:
   * { k, title, why }, or null when Upwork shows none of it. What isn't shown is left out, never guessed.
   */
  Snag.chance = (v) => {
    if (v.prop === null && v.int === null) return null;
    const many = v.int / Math.max(1, v.left ?? 1), some = v.int > 0, busy = v.prop >= 50 && !/\d\s*(to|-)\s*\d/.test(v.label ?? ''), full = v.prop > 20; // "20 to 50" counts as 50 elsewhere, but it is no "50+"
    const [k, title] = v.open === false ? ['bad', 'Already filled'] : v.seen > 168 ? ['bad', 'The client may be gone'] : many >= 5 ? ['bad', 'Probably choosing already'] : v.seen > 72 ? ['warn', 'The client has gone quiet']
      : busy ? ['warn', some ? 'Crowded, and interviews have started' : v.int === 0 ? 'Crowded, but still open' : 'Crowded'] : full ? ['warn', some ? 'Filling up, and interviews have started' : 'Filling up'] : some ? ['warn', 'Interviews have started'] : ['ok', v.prop !== null && v.prop <= 10 ? 'Wide open' : 'Still open'];
    const when = v.age === null || v.age === undefined ? '' : v.age <= 72 ? ` in ${v.age < 1 ? 'the first hour' : hours(v.age)}` : `, posted ${hours(v.age)} ago`;
    const why = [v.prop === null ? '' : `${v.label || v.prop} proposals${when}`, v.int === null ? '' : some ? `${v.int} in interviews` : 'nobody in interviews yet', v.left > 1 ? (v.left < v.seats ? `${v.left} of ${v.seats} places left` : `${v.left} places to fill`) : v.seats && v.left === 1 ? `1 of ${v.seats} places left` : '', v.seen === null || v.seen === undefined ? '' : `the client looked ${v.seen < 1 ? 'less than an hour' : hours(v.seen)} ago`].filter(Boolean).join(', ');
    return { k, title, why: `${why[0].toUpperCase()}${why.slice(1)}.`.replace(/(\d\+?) /g, '$1\u00a0') }; // a number stays with its word
  };

  const WEIGHT = { Low: 0.5, Normal: 1, High: 2 }, BAND = { 'Apply.': [70, 98], 'Apply carefully.': [45, 69], 'Skip this.': [3, 44] };
  const mean = (parts, imp) => { let t = 0, w = 0; for (const [k] of Snag.PARTS) { const i = WEIGHT[imp[k]] ?? 1; t += parts[k][0] * i; w += i; } return t / w; };
  /** The match, 0 to 100. After an audit it starts inside the AI's verdict, and what matters to you moves it from there. */
  Snag.score = (parts, imp, verdict) => {
    const [low, high] = BAND[verdict] ?? [3, 98], plain = mean(parts, {});
    return clamp(mean(parts, imp) + (Math.max(low, Math.min(high, plain)) - plain));
  };
  const PLAIN = {
    'Payment verified': () => 'Payment not verified', 'Nobody hired yet': () => 'Already hired', 'Has hired before': () => 'Client never hired', 'Open to your country': (y) => y[1],
    Proposals: (y) => `${y[1]} proposals`, 'Hire rate': (y) => `${y[1]} hire rate`, 'Job age': (y) => `Posted ${y[1]} ago`, 'Client rating': (y) => `${y[1]} client rating`, Interviewing: (y) => `${y[1]} interviewing`,
    'Invites sent': (y) => `${y[1]} invites sent`, 'Hourly pay': (y) => `Pays only ${y[1]}`, 'Fixed price': (y) => `Only ${y[1]} budget`, 'Connects needed': (y) => `Needs ${y[1]} Connects`
  };
  /** One thing a job misses, the way a person would say it. */
  Snag.plain = (y) => PLAIN[y[0]]?.(y) ?? `${y[0]} ${y[1]}`;
  Snag.why = (x) => `Outside your filters: ${x.m.slice(0, 2).map(Snag.plain).join(', ')}${x.m.length > 2 ? ` and ${x.m.length - 2} more` : ''}`;
  const RANGE = { apply: [70, 98], maybe: [45, 69], skip: [5, 44] }, KNOWN = { strong: 94, good: 80, partial: 48, weak: 14 };
  /** What speaks for a job, in words: only what the numbers really show. */
  const strengths = (v, p) => [v.prop !== null && v.prop <= 10 && 'few proposals so far', v.age !== null && v.age <= 6 && 'posted recently', v.top && Snag.range() && v.top >= Snag.range()[0] && ((v.low || v.top) > Snag.range()[1] ? 'it pays above your range' : 'the pay is in your range'), v.rate >= 4.5 && 'a well rated client', v.skill >= 70 && 'your skills match'].filter(Boolean);
  /**
   * The AI's view of the work together with the numbers it doesn't see: proposals, age, pay and client.
   * A small doubt doesn't hold back a job with good chances, and a good fit with poor chances is no clear yes.
   */
  Snag.weigh = (ai, v, prefs) => {
    const parts = Snag.parts(v), { fit, concern } = ai;
    if (fit) parts.skills = [Math.round((KNOWN[fit] * 2 + (v.skill === null ? KNOWN[fit] : parts.skills[0])) / 3), ...parts.skills.slice(1)];
    // When any number of proposals is fine with the person, a busy job is no reason to doubt it. It still ranks lower.
    const busy = !prefs.off.prop && prefs.lim.prop < 60, seen = ['skills', 'budget', 'client', 'time', ...(busy ? ['comp'] : [])].map((k) => parts[k][0]);
    const chance = seen.reduce((a, b) => a + b, 0) / seen.length, low = Math.min(parts.budget[0], parts.client[0], busy ? parts.comp[0] : 100);
    const covers = v.skill >= 80 && v.wanted.length > 1; // every skill they ask for is in the person's stacks
    const smallDoubt = fit ? (/strong|good/.test(fit) || (fit === 'partial' && covers)) && concern !== 'serious' : v.skill >= 70; // answers from before 2.3 have no fit
    let said = ai.verdict;
    if (said === 'maybe' && smallDoubt && v.pay !== false && chance >= 74 && low >= 50) said = 'apply';
    else if (said === 'apply' && chance < 58) said = 'maybe';
    const [from, to] = RANGE[said], at = Math.max(0, Math.min(1, (mean(parts, prefs.imp) - 35) / 60));
    return { said, raised: said === 'apply' && ai.verdict === 'maybe', lowered: said === 'maybe' && ai.verdict === 'apply', strengths: strengths(v, parts), score: Math.round(from + (to - from) * at) };
  };
  /**
   * A job from the feed: the AI's view and the numbers together, then the person's filters. One slider too many turns
   * "apply" into "maybe". More than that, or anything that is a plain no, means "skip".
   */
  Snag.pick = (x, prefs, profile) => {
    const v = Snag.values(x.job, profile), { said, score, ...how } = Snag.weigh(x.ai, v, prefs), values = { ...v, skill: null, score };
    // The AI has read the post, so skill tags and the match number add nothing here: the feed hides half of what that number needs.
    let { m } = Snag.judge({ ...values, score: null }, `${x.job.title} ${x.job.description}`, prefs);
    const no = (y) => !y[3] || (y[0] === 'Hourly pay' && v.top * 2 < Snag.range()[0]), over = m.length - prefs.slack; // less than half of the lowest they charge is no near miss
    m = [...m.filter(no), ...m.filter((y) => !no(y))];
    const call = m.some(no) ? 'skip' : over <= 0 ? said : over === 1 && (said === 'apply' || how.lowered) ? 'maybe' : 'skip'; // low chances and a filter often count the same thing: once is enough
    return { ...x, ...how, values, m, said, ok: call === said, call };
  };
  /** Best first: what to apply to, then the maybes, then the rest. */
  const ORDER = { apply: 0, maybe: 1, skip: 2 };
  Snag.bestFirst = (x, y) => ORDER[x.call] - ORDER[y.call] || y.values.score - x.values.score || y.at - x.at;
  /** Whether the filters changed what the AI said. */
  Snag.byFilter = (x) => !x.ok;
  Snag.hours = hours; Snag.money = money;
  Snag.level = (n) => (n >= 70 ? 'ok' : n >= 45 ? 'warn' : 'bad');
  Snag.call = (n) => (n >= 70 ? { k: 'ok', do: 'Apply', fit: 'Strong fit.', match: 'Strong match', worth: 'Worth a connect' } : n >= 45 ? { k: 'warn', do: 'Apply carefully', fit: 'Worth a shot.', match: 'Possible match', worth: 'Check the warnings first' } : { k: 'bad', do: 'Skip', fit: 'Save the connect.', match: 'Weak match', worth: 'Save your connects' });
}
