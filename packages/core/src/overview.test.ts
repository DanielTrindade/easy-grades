import { describe, expect, it } from 'vitest';
import { sampleCurriculum as c, sampleTranscript as t } from './__fixtures__/sample';
import { attemptInsights, milestoneInsights } from './insights';
import { forecastGraduation as forecastOf } from './forecast';
import { crTarget, graduationVerdict, termHours } from './overview';

describe('graduationVerdict', () => {
  it('says when the student can graduate, what that takes, and when the pace gets there', () => {
    expect(graduationVerdict(c, t)).toEqual({
      earliestTerm: '2027.1',
      paceTerm: '2028.1',
      idealTerm: '2027.2',
      maxTerm: '2029.2',
      enrolled: 5,
      mandatoryAfter: [
        { code: 'ICC150', name: 'TRABALHO DE CONCLUSÃO DE CURSO', hours: 150 },
        { code: 'ICC418', name: 'PROJETOS PRÁTICOS EM ENGENHARIA DE SOFTWARE', hours: 150 },
      ],
      hoursAfter: { optativa: 0, eletiva: 60, extensao: 140, aacc: 210 },
      enrolledHours: { optativa: 0, eletiva: 0, extensao: 180 },
      plan: [{ term: '2027.1', hours: 500 }],
    });
  });

  it('puts the hours left outside the mandatory path in the next term when the mandatory courses are done', () => {
    const verdict = graduationVerdict(c, t, { ...forecastOf(c, t), terms: [], graduationTerm: '2026.2', unschedulable: [] });
    expect(verdict.earliestTerm).toBe('2027.1');
    expect(verdict.plan).toEqual([{ term: '2027.1', hours: 200 }]);
    expect(verdict.mandatoryAfter).toEqual([]);
  });

  it('does not push graduation for AACC alone, which is not tied to a term', () => {
    const template = t.entries.find((e) => e.status === 'aprovado')!;
    const closed = {
      ...t,
      entries: [
        ...t.entries,
        { ...template, code: 'XEL001', category: 'eletiva' as const, term: '2026.1', hours: 60 },
        { ...template, code: 'XEX001', category: 'extensao' as const, term: '2026.1', hours: 140 },
      ],
    };
    const verdict = graduationVerdict(c, closed, { ...forecastOf(c, closed), terms: [], graduationTerm: '2026.2' });
    expect(verdict.hoursAfter).toMatchObject({ eletiva: 0, extensao: 0, aacc: 210 });
    expect(verdict.earliestTerm).toBe('2026.2');
    expect(verdict.plan).toEqual([]);
  });

  it('cannot place a graduation term while a mandatory course cannot be scheduled, and still names it', () => {
    const verdict = graduationVerdict(c, t, { ...forecastOf(c, t), graduationTerm: null, unschedulable: ['ICC150'] });
    expect(verdict.earliestTerm).toBeNull();
    expect(verdict.mandatoryAfter.map((course) => course.code)).toContain('ICC150');
  });

  it('counts an enrolled extension course out of the extension still to do', () => {
    const noExtension = { ...t, entries: t.entries.filter((e) => e.category !== 'extensao') };
    expect(graduationVerdict(c, noExtension).hoursAfter.extensao).toBe(320);
  });
});

describe('termHours', () => {
  it('sums approved, failed and enrolled hours per term, oldest first', () => {
    const terms = termHours(t);
    expect(terms[0]).toEqual({ term: '2024.1', approved: 690, failed: 0, enrolled: 0 });
    expect(terms.find((x) => x.term === '2024.2')).toEqual({ term: '2024.2', approved: 540, failed: 60, enrolled: 0 });
    expect(terms.at(-1)).toEqual({ term: '2026.2', approved: 0, failed: 0, enrolled: 420 });
  });
});

describe('crTarget', () => {
  it('gives the average the remaining courses need for a target CR', () => {
    expect(crTarget(t, 540, 8)).toEqual({ needed: 9.1, reachable: true });
    expect(crTarget(t, 540, 7.5)).toEqual({ needed: 6.5, reachable: true });
  });

  it('says when a target is out of reach, and when any grade already gets there', () => {
    expect(crTarget(t, 540, 8.5)).toEqual({ needed: null, reachable: false });
    expect(crTarget(t, 540, 5)).toEqual({ needed: 0, reachable: true });
    expect(crTarget(t, 0, 8)).toEqual({ needed: null, reachable: false });
  });
});

describe('fixes from the overview critique', () => {
  it('reaches the next milestone at the end of this term when the enrolled hours cover it', () => {
    expect(milestoneInsights(c, t)).toEqual({ target: 75, hoursLeft: 330, term: '2026.2' });
  });

  it('counts attempts only until the first approval, so a code approved many times is not a retake', () => {
    expect(attemptInsights(t).find((a) => a.code === 'DO060')).toBeUndefined();
  });
});
