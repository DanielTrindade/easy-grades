import type { Evaluation, SemesterCourse } from '@easy-grades/core';
import { describe, expect, it } from 'vitest';
import { attendanceSummary, countedNoteText, courseOutlook, gradeSummary, riskRank, semesterSummary } from './projection-copy';

const graded = (index: number, weight: number, grade: number): Evaluation => ({ index, weight, grade });
const pending = (index: number, weight: number): Evaluation => ({ index, weight, grade: null });

function course(evaluations: Evaluation[], overrides: Partial<SemesterCourse> = {}): SemesterCourse {
  return { code: 'ICC312', name: 'Sistemas Distribuídos', classGroup: 'T02', evaluations, mee: null, pf: null, mf: null, absences: null, status: null, posted: false, ...overrides };
}

describe('attendanceSummary', () => {
  it('says how many classes can still be missed', () => {
    expect(attendanceSummary(12, 60)).toEqual({ text: 'resta 1 aula', tone: 'warning', used: 6, total: 7, limit: 15 });
    expect(attendanceSummary(6, 60)).toEqual({ text: 'restam 4 aulas', tone: 'ok', used: 3, total: 7, limit: 15 });
    expect(attendanceSummary(15, 60)).toMatchObject({ text: 'não pode faltar mais', tone: 'warning' });
    expect(attendanceSummary(16, 60)).toMatchObject({ text: 'passou do limite', tone: 'danger' });
  });

  it('shows only the count without a course load, and says when nothing is posted [RF-5]', () => {
    expect(attendanceSummary(4, null)).toEqual({ text: '4 faltas', tone: 'ok', used: null, total: null, limit: null });
    expect(attendanceSummary(null, 60)).toEqual({ text: 'sem faltas lançadas', tone: 'ok', used: null, total: null, limit: 15 });
  });
});

describe('gradeSummary', () => {
  it('names the grade needed in the one pending evaluation', () => {
    expect(gradeSummary(course([graded(1, 1, 6.5), graded(2, 1, 7), pending(3, 2)]))).toEqual({
      mean: '6,8',
      text: 'precisa 9,3 na P3',
      tone: 'warning',
    });
  });

  it('speaks of the evaluations left when there are several', () => {
    expect(gradeSummary(course([graded(1, 1, 7.5), pending(2, 1), pending(3, 1)])).text).toBe('precisa 8,3 nas que faltam');
  });

  it('covers the final, the lost cases and the settled ones', () => {
    expect(gradeSummary(course([graded(1, 1, 4), graded(2, 1, 6)]))).toEqual({ mean: '5,0', text: 'final: precisa 5,0', tone: 'pen' });
    expect(gradeSummary(course([graded(1, 2, 3), graded(2, 1, 4), pending(3, 2)]))).toMatchObject({ text: 'vai para a final', tone: 'pen' });
    expect(gradeSummary(course([graded(1, 1, 2), graded(2, 1, 2)]))).toMatchObject({ text: 'não dá mais', tone: 'danger' });
    expect(gradeSummary(course([graded(1, 1, 9)]))).toMatchObject({ text: 'aprovado direto', tone: 'ok' });
    expect(gradeSummary(course([]))).toEqual({ mean: null, text: 'aguardando notas', tone: 'ok' });
    expect(gradeSummary(course([graded(1, 1, 9)], { posted: true }))).toEqual({ mean: '9,0', text: 'lançada no histórico', tone: 'ok' });
  });

  it('says any final grade passes when the mean already guarantees it', () => {
    expect(gradeSummary(course([graded(1, 1, 7.5), graded(2, 1, 7.9)])).text).toBe('final: passa com qualquer nota');
  });

  it('shows the result of a final already taken instead of the grade still needed', () => {
    const taken = course([graded(1, 3, 6.5), graded(2, 3, 6), graded(3, 4, 9.78)], { pf: 5, mf: 6.77 });
    expect(gradeSummary(taken)).toEqual({ mean: '6,77', text: 'aprovado na final', tone: 'ok' });
    expect(gradeSummary(course([graded(1, 1, 4), graded(2, 1, 6)], { pf: 2, mf: 4 }))).toMatchObject({ text: 'reprovado na final', tone: 'danger' });
  });

  it('stops warning about the classes left once the final is graded, but keeps the absence limit', () => {
    const taken = course([graded(1, 1, 4), graded(2, 1, 6)], { pf: 6, mf: 5.33, absences: 12 });
    expect(courseOutlook(taken, 60).presence).toMatchObject({ text: 'resta 1 aula', tone: 'ok' });
    expect(courseOutlook({ ...taken, absences: 16 }, 60)).toMatchObject({ overLimit: true, grade: { text: 'reprova por falta' } });
  });

  it('fails on attendance past the absence limit, whatever the grade', () => {
    expect(gradeSummary(course([graded(1, 1, 9)]), [], true)).toMatchObject({ text: 'reprova por falta', tone: 'danger' });
    expect(gradeSummary(course([graded(1, 1, 9)], { posted: true }), [], true).text).toBe('lançada no histórico');
  });

  it('counts planned evaluations as pending', () => {
    expect(gradeSummary(course([graded(1, 1, 6.5), graded(2, 1, 7), pending(3, 2)]), [{ weight: 1 }]).text).toBe('precisa 8,9 nas que faltam');
  });
});

describe('semesterSummary', () => {
  it('says how the open courses are going, in one line', () => {
    const courses = [
      course([graded(1, 1, 9), graded(2, 1, 8.6)]),
      course([graded(1, 1, 6.5), graded(2, 1, 7), pending(3, 2)]),
      course([graded(1, 1, 4), graded(2, 1, 6)]),
      course([]),
      course([graded(1, 1, 9)], { posted: true }),
    ];
    expect(semesterSummary(courses, () => 60)).toEqual({ text: 'Semestre: 2 de 4 encaminhadas, 1 na final, 1 sem notas', tone: 'pen' });
    expect(semesterSummary([course([graded(1, 1, 9)], { absences: 16 })], () => 60)).toEqual({ text: 'Semestre: 0 de 1 encaminhadas, 1 em risco', tone: 'danger' });
    expect(semesterSummary([course([graded(1, 1, 9)])], () => 60)).toEqual({ text: 'Semestre: 1 de 1 encaminhadas', tone: 'ok' });
    expect(semesterSummary([], () => 60)).toBeNull();
  });
});

describe('countedNoteText', () => {
  it('lists the counted courses the way a sentence would', () => {
    expect(countedNoteText(['Redes'])).toMatch(/^Redes já entra como aprovada/);
    expect(countedNoteText(['Redes', 'Compiladores', 'Banco de Dados'])).toMatch(/^Redes, Compiladores e Banco de Dados já entram como aprovadas/);
  });
});

describe('riskRank', () => {
  it('ranks lost above attention above the rest', () => {
    expect(riskRank('danger')).toBeGreaterThan(riskRank('warning'));
    expect(riskRank('warning')).toBeGreaterThan(riskRank('pen'));
    expect(riskRank('pen')).toBe(riskRank('ok'));
  });
});
