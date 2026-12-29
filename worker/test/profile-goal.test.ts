// An audit for work someone wants next. What it says about proof must follow from the profile, not from the wish.
import { describe, expect, it } from 'vitest';
import { readApplicant, type Applicant } from '../src/ai/input';
import { problems, WEIGHTS, type ProfileAudit } from '../src/ai/profile-audit';
import { measure } from '../src/ai/profile-facts';
import { goalText, judgeGoal, lists, names, readGoal, type GoalDraft } from '../src/ai/profile-goal';

const TODAY = '2026-12-29';
const job = (title: string, from: string, to: string, skills: string[]) => ({ title, from, to, paid: 300, skills, stars: to ? 5 : null, words: 60, ...(to ? {} : { open: true }) });
const ios = [1, 2, 3, 4, 5, 6].map((n) => job(`iPhone fix ${n}`, `2026-0${n}-01`, `2026-0${n}-20`, ['Swift', 'iOS']));
const person = (over: object = {}): Applicant => readApplicant({ type: 'freelancer', profile: { name: 'Sam Lee', title: 'iOS Developer', bio: 'I build iPhone apps in Swift. '.repeat(15), hourlyRate: '25', skillsArr: 'Swift,SwiftUI,iOS,UIKit,Xcode,Firebase,Git,Figma,Node.js,Jira'.split(','), completedJobs: 6, jobs: '6', jss: '100%', tier: 'Top Rated', employmentCount: 1,
  contracts: [...ios, job('App with a React admin panel', '2026-08-01', '', ['Flutter', 'Node.js'])], portfolios: [{ title: 'ShopDesk', desc: 'Admin dashboard in React with a REST API in Node.js', skills: ['React'] }, { title: 'FitPulse', desc: 'iPhone app', skills: ['Swift'] }], ...over } }, [])!;
const goal = readGoal({ role: 'Full Stack Developer', jobs: 20, words: [{ word: 'React', n: 17 }, { word: 'Node.js', n: 16 }, { word: 'RESTful APIs', n: 9 }, { word: 'AWS', n: 8 }, { word: 'Docker', n: 6 }], uses: ['docker'] })!;
const draft = (over: Partial<GoalDraft> = {}): GoalDraft => ({ jobs: [], projects: [{ n: 1, fit: 'full' }], proves: [], helps: [], missing: [], bridge: { job: 'an app that needs a backend', why: 'Your app reviews help' }, ...over });
const judge = (who = person(), d = draft(), g = goal) => { const m = measure(who, TODAY), out = judgeGoal(g, d, who, m); return { ...out, says: (id: string) => (out.points[id] ?? []).map((p) => p.text).join(' ') }; };

describe('an audit for a goal', () => {
  it('reads only a real goal, and never more jobs than were checked', () => {
    expect(readGoal(null)).toBeNull();
    expect(readGoal({ role: '  ' })).toBeNull();
    expect(readGoal({ role: 'Writer', jobs: 5, words: [{ word: 'SEO', n: 99 }, { word: '' }, 'x', { word: 'Blogs' }] })).toEqual({ role: 'Writer', way: 'add', jobs: 5, uses: [], words: [{ word: 'SEO', n: 5 }, { word: 'Blogs', n: null }] });
  });

  it('knows the same word in another spelling, and not a longer name', () => {
    expect(names('REST API in Node', 'RESTful APIs')).toBe(true);
    expect(names('NodeJS and Next.js', 'Node.js') && names('NextJS', 'Next.js')).toBe(true);
    expect(names('React Native apps', 'React')).toBe(false);
    expect(names('React-Native and React', 'React')).toBe(true);
    expect(names('A web admin panel for shops', 'Admin dashboards')).toBe(true);
    expect(names('Front-end and back end', 'Frontend')).toBe(true);
    expect(names('JavaScript', 'Java')).toBe(false);
    expect(names('anything', ' ')).toBe(false);
  });

  it('scores the record for the new work by the jobs that show it, not by all of them', () => {
    const none = judge(), one = judge(person(), draft({ jobs: [{ n: 1, fit: 'full' }] })), part = judge(person(), draft({ jobs: [{ n: 1, fit: 'partly' }, { n: 1, fit: 'partly' }] }));
    expect(none.record).toEqual({ now: 3, one: 5, two: 6.5 });
    expect(none.says('history')).toContain('none of the 6 finished jobs');
    expect(one.record!.now).toBe(5);
    expect(part.record!.now).toBe(4); // the same job twice counts once
    expect(none.caps.positioning).toBe(6);
  });

  it('counts running work as a good sign, and ignores numbers that are no job', () => {
    const open = judge(person(), draft({ jobs: [{ n: 7, fit: 'full' }, { n: 99, fit: 'full' }, { n: 0, fit: 'full' }] }));
    expect(open.record!.now).toBe(3.5);
    expect(open.says('history')).toContain('You are doing it right now: App with a React admin panel.');
  });

  it('never holds missing jobs against a newcomer', () => {
    const { record, scores, caps } = judge(person({ contracts: [], completedJobs: 0, jobs: '0', jss: '', tier: '' }));
    expect(record).toBeNull();
    expect(scores.history).toBeNull();
    expect(caps.positioning).toBeUndefined();
  });

  it('says which words the profile shows, and which it does not', () => {
    const { says, caps, bare } = judge();
    expect(says('title')).toBe('Of the 20 jobs like this you checked, 17 ask for React and 16 for Node.js. Your title names none of the words these clients use.');
    expect(caps.title).toBe(5);
    expect(says('skills')).toContain('React and RESTful APIs show elsewhere on your profile, but not in your skills.');
    expect(says('skills')).toContain('Nothing on your profile shows AWS (8).'); // they said they use Docker
    expect(bare.map((w) => w.word)).toEqual(['AWS']);
    expect(judge(person({ title: 'Full Stack Developer' })).caps.title).toBeUndefined();
    expect(goalText(goal, person(), measure(person(), TODAY))).toMatch(/SHOWN NOWHERE[^\n]*: AWS\n[^\n]*THEY SAY THEY USE THEM[^\n]*: Docker/);
  });

  it('never lets a missing word into a text to paste', () => {
    const who = person(), audit = { overallScore: 0, status: '', headline: '', topWins: [], topFixes: [], rateInsight: '', sections: Object.keys(WEIGHTS.freelancer).map((id) => ({ id, label: id, score: 7, verdict: '', short: '', now: null, finding: 'Fine.', fix: id === 'title' ? '"Full Stack Developer | React, AWS"' : id === 'bio' ? 'AWS is asked for often. Learn it first.' : null })) } as ProfileAudit;
    expect(problems(audit, who, measure(who, TODAY), JSON.stringify(who.raw), ['AWS']).map((p) => p.id)).toEqual(['title']);
  });

  it('lists only proof that is on the profile, and counts missing words itself', () => {
    const who = person(), out = lists(goal, draft({ proves: [{ name: 'ShopDesk', why: 'React and Node.js.' }, { name: 'Moonbase', why: 'Invented' }], helps: [{ name: 'Your open contract "App with a React admin panel"', why: 'No review yet' }], missing: [{ name: 'A reviewed web job', why: 'All are iPhone apps' }] }), who, measure(who, TODAY), JSON.stringify(who.raw), () => true);
    expect(out.proves).toEqual([{ name: 'ShopDesk', why: 'React and Node.js' }]);
    expect(out.helps).toHaveLength(1);
    expect(out.missing).toEqual([{ name: 'A reviewed web job', why: 'All are iPhone apps' }, { name: 'AWS', why: 'Asked for in 8 of 20 jobs' }]);
  });
});
