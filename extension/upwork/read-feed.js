// Reads the job cards on the feed or search page that is open, only when the person asks.
// It reads what is already on the page: it never scrolls, turns a page, refreshes or searches.
{
  const CARDS = '[data-test="job-tile"], article[data-test="JobTile"]';
  /** A whole line about the pay, the level or the length. A post can start with the same words. */
  const META = /^(Hourly|Fixed[- ]price)(:\s*\$[\d,.]+K?(\s*[-–]\s*\$[\d,.]+K?)?)?$|^(Entry level|Entry|Intermediate|Expert)$|^Est\. (time|budget):?(\s.{1,50})?$|^(Less than \d+|More than \d+|\d+ to \d+|\d+\+) ?(week|month|hrs)[^.]{0,40}$|^\$[\d,.]+K?$/i;
  const num = (s) => (s ? parseFloat(s.replace(/,/g, '')) : null);

  function card(el) {
    const link = [...el.querySelectorAll('a[href*="/jobs/"]')].find((x) => Snag.jobId(x.getAttribute('href'))), id = link && Snag.jobId(link.getAttribute('href'));
    const title = (el.querySelector('[data-test="job-title"], [data-test~="job-tile-title-link"]') ?? link)?.innerText.replace(/\s+/g, ' ').trim();
    if (!id || !title) return null;
    const skills = [...new Set([...el.querySelectorAll('[data-test="attr-item"], [data-test="token"]')].map((x) => x.innerText.trim()).filter((s) => s && s.length < 60 && !/^\+\d+$/.test(s)))];
    const lines = el.innerText.split('\n').map((s) => s.trim()).filter((s) => s && s !== '•');
    // The post sits between the line with the pay, level and length, and the skills.
    let from = 0;
    lines.forEach((s, i) => { if (s.length < 60 && META.test(s) && (from === 0 || i - from < 4)) from = i + 1; });
    const at = skills.length ? lines.findIndex((s, i) => i > from && s === skills[0]) : -1, to = at > -1 ? at : lines.length;
    const top = lines.slice(0, from).join('\n'), foot = lines.slice(to).join('\n'), about = `${top}\n${foot}`;
    const hourly = /Hourly:?\s*\$([\d,.]+)\s*[-–]\s*\$([\d,.]+)/i.exec(top), fixed = /(?:Fixed[- ]price|Est\. budget):?\s*\$([\d,.]+)/i.exec(top), spent = /\$([\d,.]+)([KM]?)\+?\s+spent/i.exec(about);
    const tier = /^(Entry|Intermediate|Expert)/im.exec(top)?.[1].toLowerCase(), last = foot.split('\n').at(-1) ?? '';
    const place = /Location\n([A-Z][^\n]{1,40})/.exec(about)?.[1] ?? (/^[A-Z][A-Za-z .,'&()-]{2,40}$/.test(last) && !skills.includes(last) && !/verified|spent|applied/i.test(last) ? last : '');
    return {
      id, url: `https://www.upwork.com/jobs/${id}`, title, description: lines.slice(from, to).join('\n').slice(0, 1500), skills, budget: (hourly ?? fixed)?.[0] ?? '', location: Snag.country(place),
      jobStats: {
        ...Snag.read.proposals(`Proposals: ${el.querySelector('[data-test="proposals-tier"]')?.innerText.replace(/Proposals:?/i, '') ?? ''}`), ...Snag.read.age(el.innerText),
        jobType: /^Hourly/im.test(top) ? 'hourly' : /^Fixed[- ]price/im.test(top) ? 'fixed' : null, payMin: num(hourly?.[1]), payMax: num(hourly?.[2]), budgetNum: num(fixed?.[1]),
        contractorTier: { entry: 1, intermediate: 2, expert: 3 }[tier] ?? null, engagementDuration: /Est\. time:?\s*([^,\n]+)/i.exec(top)?.[1].trim() ?? null,
        paymentVerified: /unverified/i.test(about) ? false : /Payment verified/i.test(about) ? true : null, clientRating: num(/Rating is ([\d.]+) out of 5/i.exec(about)?.[1] ?? /^([0-5]\.\d+)$/m.exec(about)?.[1]) || null,
        clientTotalSpent: spent ? `$${spent[1]}${spent[2]}` : null, clientSpentNum: spent ? num(spent[1]) * ({ K: 1e3, M: 1e6 }[spent[2].toUpperCase()] ?? 1) : null, clientLocation: Snag.country(place) || null
      }
    };
  }

  /** Every job on this page, each once. */
  Snag.readFeed = () => [...new Map([...document.querySelectorAll(CARDS)].map(card).filter(Boolean).map((job) => [job.id, job])).values()];
  Snag.isFeed = (path) => /^\/nx\/(s\/)?find-work(\/|$)|^\/nx\/search\/jobs(\/|$)|^\/ab\/find-work(\/|$)/.test(path);
}
