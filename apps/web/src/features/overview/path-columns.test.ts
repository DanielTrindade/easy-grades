import { graduationVerdict, termHours } from '@easy-grades/core';
import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import { describe, expect, it } from 'vitest';
import { buildColumns } from './path-columns';

const verdict = graduationVerdict(sampleCurriculum, sampleTranscript);
const input = { terms: termHours(sampleTranscript), verdict, admissionTerm: '2024.1', currentTerm: '2026.2', avgHoursPerTerm: 414 };

describe('buildColumns', () => {
  it('lays out one column per term, from admission to the pace term', () => {
    const columns = buildColumns(input);
    expect(columns.map((c) => `${c.period}:${c.kind}`)).toEqual(['1:done', '2:done', '3:done', '4:done', '5:done', '6:now', '7:plan', '8:empty', '9:pace']);
    expect(columns[1]).toMatchObject({ term: '2024.2', hours: 540, failed: 60 });
    expect(columns[6]).toMatchObject({ term: '2027.1', hours: 500 });
  });

  it('spreads a plan over several terms instead of piling it into one', () => {
    const plan = [
      { term: '2027.1', hours: 240 },
      { term: '2027.2', hours: 300 },
    ];
    const columns = buildColumns({ ...input, verdict: { ...verdict, plan, earliestTerm: '2027.2' } });
    expect(columns.filter((c) => c.kind === 'plan').map((c) => [c.term, c.hours])).toEqual([
      ['2027.1', 240],
      ['2027.2', 300],
    ]);
  });

  it('draws a closed latest term as done, not as in progress', () => {
    const closed = termHours({ ...sampleTranscript, entries: sampleTranscript.entries.filter((e) => e.status !== 'matriculado') });
    const columns = buildColumns({ ...input, terms: closed, currentTerm: '2026.1' });
    expect(columns.find((c) => c.term === '2026.1')?.kind).toBe('done');
  });

  it('stops two terms past the maximum', () => {
    const columns = buildColumns({ ...input, verdict: { ...verdict, paceTerm: '2033.1' } });
    expect(columns.at(-1)?.term).toBe('2030.2');
  });
});
