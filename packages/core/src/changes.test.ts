import { describe, expect, it } from 'vitest';
import type { Curriculum, Transcript, TranscriptEntry } from './schemas';
import type { Evaluation, Semester, SemesterCourse } from './semester-schemas';
import { sampleCurriculum, sampleTranscript } from './__fixtures__/sample';
import { changeText, diffSync, nowItems, type Change } from './changes';

const SD = 'ICC312';
const EST = 'ICC208';
const BD = 'ICC245';
const ER = 'ICC301';

function curriculumWith(hours: Record<string, number>): Curriculum {
  const template = sampleCurriculum.courses[0]!;
  return {
    ...sampleCurriculum,
    courses: Object.entries(hours).map(([code, total]) => ({ ...template, code, hours: { ...template.hours, total } })),
  };
}

const curriculum = curriculumWith({ [SD]: 60, [EST]: 60, [BD]: 60, [ER]: 90 });

const graded = (index: number, weight: number, grade: number): Evaluation => ({ index, weight, grade });
const pending = (index: number, weight: number): Evaluation => ({ index, weight, grade: null });

function course(code: string, name: string, overrides: Partial<SemesterCourse> = {}): SemesterCourse {
  return {
    code,
    name,
    classGroup: 'T01',
    evaluations: [],
    mee: null,
    pf: null,
    mf: null,
    absences: null,
    status: null,
    posted: false,
    ...overrides,
  };
}

function semester(courses: SemesterCourse[], overrides: Partial<Semester> = {}): Semester {
  return { year: 2026, period: '2', courseCode: 'IE17', courses, ...overrides };
}

function transcriptWith(entries: TranscriptEntry[]): Transcript {
  return { ...sampleTranscript, entries };
}

const sdAtRisk = course(SD, 'Sistemas Distribuídos', {
  absences: 12,
  evaluations: [graded(1, 1, 6.5), graded(2, 1, 7), pending(3, 2)],
});

describe('diffSync', () => {
  const before = semester([
    course(EST, 'Estatística Aplicada', { absences: 6, evaluations: [graded(1, 1, 4), pending(2, 1)] }),
    course(SD, 'Sistemas Distribuídos', { absences: 10, evaluations: [graded(1, 1, 6.5)] }),
  ]);

  it('reports nothing without a previous sync', () => {
    expect(diffSync(null, { semester: before, transcript: sampleTranscript })).toEqual([]);
  });

  it('reports nothing when nothing changed', () => {
    const snapshot = { semester: before, transcript: sampleTranscript };
    expect(diffSync(snapshot, snapshot)).toEqual([]);
  });

  it('reports a posted grade, a new evaluation and new absences', () => {
    const after = semester([
      course(EST, 'Estatística Aplicada', { absences: 6, evaluations: [graded(1, 1, 4), graded(2, 1, 6)] }),
      course(SD, 'Sistemas Distribuídos', { absences: 12, evaluations: [graded(1, 1, 6.5), pending(2, 2)] }),
    ]);
    expect(diffSync({ semester: before, transcript: sampleTranscript }, { semester: after, transcript: sampleTranscript })).toEqual<Change[]>([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'grade', label: 'P2', from: null, to: 6 },
      { courseCode: SD, courseName: 'Sistemas Distribuídos', kind: 'evaluationAdded', label: 'P2', weight: 2 },
      { courseCode: SD, courseName: 'Sistemas Distribuídos', kind: 'absences', from: 10, to: 12 },
    ]);
  });

  it('reports a final exam grade but not the exercise mean copied for an exempt student', () => {
    const prev = semester([course(EST, 'Estatística Aplicada', { mee: 5 })]);
    const taken = semester([course(EST, 'Estatística Aplicada', { mee: 5, pf: 7, mf: 5.66 })]);
    const takenSameAsMean = semester([course(EST, 'Estatística Aplicada', { mee: 6, pf: 6, mf: 6 })]);
    const copied = semester([course(EST, 'Estatística Aplicada', { mee: 8.5, pf: 8.5, mf: 8.5 })]);
    const snapshot = (s: Semester) => ({ semester: s, transcript: sampleTranscript });
    expect(diffSync(snapshot(prev), snapshot(taken))).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'final', to: 7 },
    ]);
    expect(diffSync(snapshot(prev), snapshot(takenSameAsMean))).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'final', to: 6 },
    ]);
    expect(diffSync(snapshot(prev), snapshot(copied))).toEqual([]);
  });

  it('reports corrected grades and absences posted for the first time', () => {
    const prev = semester([course(EST, 'Estatística Aplicada', { evaluations: [graded(1, 1, 6)] })]);
    const next = semester([course(EST, 'Estatística Aplicada', { absences: 6, evaluations: [graded(1, 1, 7)] })]);
    const stillZero = semester([course(EST, 'Estatística Aplicada', { absences: 0, evaluations: [graded(1, 1, 6)] })]);
    const snapshot = (s: Semester) => ({ semester: s, transcript: sampleTranscript });
    expect(diffSync(snapshot(prev), snapshot(next))).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'grade', label: 'P1', from: 6, to: 7 },
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'absences', from: null, to: 6 },
    ]);
    expect(diffSync(snapshot(prev), snapshot(stillZero))).toEqual([]);
  });

  it('reports what a course added mid-term already has', () => {
    const prev = semester([]);
    const next = semester([course(BD, 'Banco de Dados II', { absences: 2, evaluations: [graded(1, 1, 7)] })]);
    expect(diffSync({ semester: prev, transcript: sampleTranscript }, { semester: next, transcript: sampleTranscript })).toEqual([
      { courseCode: BD, courseName: 'Banco de Dados II', kind: 'grade', label: 'P1', from: null, to: 7 },
      { courseCode: BD, courseName: 'Banco de Dados II', kind: 'absences', from: null, to: 2 },
    ]);
  });

  it('reports a course posted to the transcript', () => {
    const prev = semester([course(EST, 'Estatística Aplicada')]);
    const next = semester([course(EST, 'Estatística Aplicada', { posted: true })]);
    expect(diffSync({ semester: prev, transcript: sampleTranscript }, { semester: next, transcript: sampleTranscript })).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'posted' },
    ]);
  });

  it('does not compare different terms', () => {
    const next = semester([course(EST, 'Estatística Aplicada', { absences: 20 })], { year: 2027, period: '1' });
    expect(diffSync({ semester: before, transcript: sampleTranscript }, { semester: next, transcript: sampleTranscript })).toEqual([]);
  });

  it('reports transcript status changes but not new enrolments', () => {
    const template = sampleTranscript.entries[0]!;
    const enrolled = { ...template, code: EST, name: 'Estatística Aplicada', term: '2026/2', status: 'matriculado' as const, grade: null };
    const prev = transcriptWith([enrolled]);
    const passed = transcriptWith([{ ...enrolled, status: 'aprovado', grade: 7 }]);
    const newlyEnrolled = transcriptWith([enrolled, { ...enrolled, code: BD, name: 'Banco de Dados II' }]);
    expect(diffSync({ semester: null, transcript: prev }, { semester: null, transcript: passed })).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', kind: 'transcript', status: 'aprovado' },
    ]);
    expect(diffSync({ semester: null, transcript: prev }, { semester: null, transcript: newlyEnrolled })).toEqual([]);
  });
});

describe('nowItems', () => {
  it('reports a final already taken: nothing to do when it passed, lost when it did not', () => {
    const passed = course(EST, 'Estatística Aplicada', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)], pf: 5, mf: 5 });
    const failed = course(EST, 'Estatística Aplicada', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)], pf: 2, mf: 4 });
    expect(nowItems(semester([passed]), null, [])).toEqual([]);
    const lastClass = { ...passed, absences: 13 };
    expect(nowItems(semester([lastClass]), curriculum, [])).toEqual([]);
    expect(nowItems(semester([failed]), null, [])).toEqual([
      { courseCode: EST, courseName: 'Estatística Aplicada', tone: 'danger', text: 'Estatística Aplicada: ficou com média final 4,00, abaixo de 5.' },
    ]);
  });

  it('joins the attendance and grade risks of one course in a single sentence', () => {
    expect(nowItems(semester([sdAtRisk]), curriculum, [])).toEqual([
      { courseCode: SD, courseName: 'Sistemas Distribuídos', tone: 'warning', text: 'Sistemas Distribuídos: só pode faltar mais 1 aula e precisa de 9,3 na P3.' },
    ]);
  });

  it('turns changes into news after the risks', () => {
    const changes: Change[] = [{ courseCode: EST, courseName: 'Estatística Aplicada', kind: 'grade', label: 'P2', from: null, to: 6 }];
    const items = nowItems(semester([course(EST, 'Estatística Aplicada', { absences: 6 }), sdAtRisk]), curriculum, changes);
    expect(items.map((item) => item.text)).toEqual([
      'Sistemas Distribuídos: só pode faltar mais 1 aula e precisa de 9,3 na P3.',
      'Estatística Aplicada: saiu a P2 (6,0).',
    ]);
    expect(items[1]!.tone).toBe('news');
  });

  it('puts lost courses first', () => {
    const items = nowItems(
      semester([
        sdAtRisk,
        course(BD, 'Banco de Dados II', { absences: 16 }),
        course(ER, 'Engenharia de Requisitos', { evaluations: [graded(1, 1, 2), graded(2, 1, 2)] }),
      ]),
      curriculum,
      [],
    );
    expect(items).toEqual([
      { courseCode: BD, courseName: 'Banco de Dados II', tone: 'danger', text: 'Banco de Dados II: passou do limite de faltas.' },
      { courseCode: ER, courseName: 'Engenharia de Requisitos', tone: 'danger', text: 'Engenharia de Requisitos: não dá mais para aprovar, nem com 10 na final.' },
      { courseCode: SD, courseName: 'Sistemas Distribuídos', tone: 'warning', text: 'Sistemas Distribuídos: só pode faltar mais 1 aula e precisa de 9,3 na P3.' },
    ]);
  });

  it('describes hard finals, several pending evaluations and no classes left', () => {
    const items = nowItems(
      semester([
        course(EST, 'Estatística Aplicada', { evaluations: [graded(1, 1, 3), graded(2, 1, 4)] }),
        course(BD, 'Banco de Dados II', { evaluations: [graded(1, 1, 7.5), pending(2, 1), pending(3, 1)] }),
        course(SD, 'Sistemas Distribuídos', { absences: 15 }),
      ]),
      curriculum,
      [],
    );
    expect(items.map((item) => item.text)).toEqual([
      'Estatística Aplicada: vai para a final e precisa de 8,0 nela.',
      'Banco de Dados II: precisa de 8,3 nas avaliações que faltam para passar direto.',
      'Sistemas Distribuídos: não pode faltar mais nenhuma aula.',
    ]);
  });

  it('warns when the direct pass is out of reach but the final is not', () => {
    expect(
      nowItems(semester([course(ER, 'Engenharia de Requisitos', { evaluations: [graded(1, 2, 3), graded(2, 1, 4), pending(3, 2)] })]), curriculum, []),
    ).toEqual([{ courseCode: ER, courseName: 'Engenharia de Requisitos', tone: 'warning', text: 'Engenharia de Requisitos: passar direto não dá mais; vai para a final.' }]);
  });

  it('keeps at most three items', () => {
    const many = [SD, EST, BD, ER].map((code, i) => course(code, `Disciplina ${i + 1}`, { absences: 20 }));
    const changes: Change[] = [{ courseCode: SD, courseName: 'Disciplina 1', kind: 'posted' }];
    expect(nowItems(semester(many), curriculum, changes)).toHaveLength(3);
  });

  it('ignores posted courses and attendance without a known course load', () => {
    const items = nowItems(
      semester([
        course(SD, 'Sistemas Distribuídos', { absences: 20, posted: true }),
        course('XYZ999', 'Optativa de outro currículo', { absences: 40 }),
      ]),
      curriculum,
      [],
    );
    expect(items).toEqual([]);
    expect(nowItems(semester([sdAtRisk]), null, [])).toEqual([
      { courseCode: SD, courseName: 'Sistemas Distribuídos', tone: 'warning', text: 'Sistemas Distribuídos: precisa de 9,3 na P3 para passar direto.' },
    ]);
  });
});

describe('changeText', () => {
  const subject = { courseCode: EST, courseName: 'Estatística Aplicada' };

  it('writes one sentence per kind of change', () => {
    expect(changeText({ ...subject, kind: 'evaluationAdded', label: 'P4', weight: 2 })).toBe('Estatística Aplicada: nova avaliação P4 (peso 2).');
    expect(changeText({ ...subject, kind: 'evaluationAdded', label: 'P4', weight: 1.5 })).toBe('Estatística Aplicada: nova avaliação P4 (peso 1,5).');
    expect(changeText({ ...subject, kind: 'grade', label: 'P2', from: null, to: 6 })).toBe('Estatística Aplicada: saiu a P2 (6,0).');
    expect(changeText({ ...subject, kind: 'grade', label: 'P1', from: 6, to: 7 })).toBe('Estatística Aplicada: a P1 mudou de 6,0 para 7,0.');
    expect(changeText({ ...subject, kind: 'absences', from: 10, to: 12 })).toBe('Estatística Aplicada: faltas foram de 10 para 12.');
    expect(changeText({ ...subject, kind: 'absences', from: null, to: 6 })).toBe('Estatística Aplicada: 6 faltas lançadas.');
    expect(changeText({ ...subject, kind: 'final', to: 7 })).toBe('Estatística Aplicada: saiu a prova final (7,0).');
    expect(changeText({ ...subject, kind: 'posted' })).toBe('Estatística Aplicada: lançada no histórico.');
    expect(changeText({ ...subject, kind: 'transcript', status: 'reprovado_freq' })).toBe(
      'Estatística Aplicada: entrou no histórico como reprovado por falta.',
    );
  });
});
