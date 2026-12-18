import { graduationVerdict, type GraduationVerdict } from '@easy-grades/core';
import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import { describe, expect, it } from 'vitest';
import { crTargets, failureLine, paceLine, verdictNeed, verdictTitle } from './overview-copy';
import { performanceInsights, streakInsights } from '@easy-grades/core';

const verdict = graduationVerdict(sampleCurriculum, sampleTranscript);
const none = { optativa: 0, eletiva: 0, extensao: 0, aacc: 0 };

describe('verdictTitle', () => {
  it('names the earliest term, or what is left when this term closes the course', () => {
    expect(verdictTitle(verdict, '2026.2')).toBe('Dá para se formar em 2027/1.');
    const lastTerm: GraduationVerdict = { ...verdict, earliestTerm: '2026.2', mandatoryAfter: [], hoursAfter: none };
    expect(verdictTitle(lastTerm, '2026.2')).toBe('Você se forma em 2026/2, se aprovar este semestre.');
    expect(verdictTitle({ ...lastTerm, enrolled: 0 }, '2026.2')).toBe('Você já cumpriu tudo o que o curso pede.');
    expect(verdictTitle({ ...verdict, earliestTerm: null }, null)).toBe('Ainda não dá para prever a formatura.');
    expect(verdictTitle({ ...verdict, earliestTerm: '2030.1' }, '2026.2')).toBe('Mesmo no caminho mais curto, a formatura passa do prazo máximo (2029/2).');
  });
});

describe('verdictNeed', () => {
  it('lists what has to happen, naming the courses and the hours', () => {
    expect(verdictNeed(verdict)).toBe(
      'Além das 5 disciplinas deste semestre, faltam Trabalho de Conclusão de Curso, Projetos Práticos em Engenharia de Software, 60 h de eletivas, 140 h de extensão e 210 h de atividades complementares.',
    );
    expect(verdictNeed({ ...verdict, enrolled: 0, mandatoryAfter: verdict.mandatoryAfter.slice(0, 1), hoursAfter: { ...none, aacc: 30 } })).toBe(
      'Faltam Trabalho de Conclusão de Curso e 30 h de atividades complementares.',
    );
    expect(verdictNeed({ ...verdict, mandatoryAfter: [...verdict.mandatoryAfter, ...verdict.mandatoryAfter], hoursAfter: none })).toBe(
      'Além das 5 disciplinas deste semestre, faltam 4 obrigatórias.',
    );
    expect(verdictNeed({ ...verdict, mandatoryAfter: [], hoursAfter: none })).toBeNull();
  });
});

describe('paceLine', () => {
  it('places the pace against the ideal and the maximum, and flags it when late', () => {
    expect(paceLine(verdict)).toEqual({
      text: 'No seu ritmo de hoje, a formatura fica para 2028/1, um período depois do ideal. O prazo máximo é 2029/2.',
      tone: 'warning',
    });
    expect(paceLine({ ...verdict, paceTerm: '2027.2' })?.tone).toBe('ok');
    expect(paceLine({ ...verdict, paceTerm: '2027.1' })?.text).toMatch(/2027\/1, antes do ideal/);
    expect(paceLine({ ...verdict, paceTerm: '2030.2' })).toEqual({
      text: 'No seu ritmo de hoje, a formatura fica para 2030/2, depois do prazo máximo (2029/2).',
      tone: 'danger',
    });
    expect(paceLine({ ...verdict, paceTerm: null })).toBeNull();
  });
});

describe('crTargets', () => {
  it('offers the next half point up and one either side, inside 5 and 10', () => {
    expect(crTargets(7.757)).toEqual([7.5, 8, 8.5]);
    expect(crTargets(8)).toEqual([8, 8.5, 9]);
    expect(crTargets(9.9)).toEqual([9.5, 10]);
    expect(crTargets(4)).toEqual([5, 5.5, 6]);
  });
});

describe('failureLine', () => {
  it('tells failures as recovery: when the last one was and the clean terms since', () => {
    const line = failureLine(performanceInsights(sampleCurriculum, sampleTranscript), streakInsights(sampleTranscript));
    expect(line).toMatch(/^2 reprovações, a última em 2025\/2\. Desde então, 1 período sem reprovar\. No último período, o CR foi 8,130\./);
  });
});
