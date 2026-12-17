import type { Semester } from '@easy-grades/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPersistence } from '@/lib/storage';
import {
  clearSemesterStorage,
  clearUnseen,
  loadCounted,
  loadTermPlanned,
  loadUnseen,
  reconcilePlanned,
  saveCounted,
  savePlanned,
  saveUnseen,
  termKey,
} from './semester-storage';

function semester(evaluationsOfFak103: number): Semester {
  return {
    year: 2026,
    period: '2',
    courseCode: 'XX01',
    courses: [
      {
        code: 'FAK103',
        name: 'Disciplina Fictícia 3',
        classGroup: 'XX01',
        evaluations: Array.from({ length: evaluationsOfFak103 }, (_, i) => ({ index: i + 1, weight: 1, grade: 7 })),
        mee: null,
        pf: null,
        mf: null,
        absences: 2,
        status: null,
        posted: false,
      },
    ],
  };
}

describe('semester storage', () => {
  beforeEach(async () => {
    setPersistence(true);
    await clearSemesterStorage();
  });
  afterEach(() => setPersistence(true));

  it('keeps planned evaluations per term and course', async () => {
    const term = termKey(semester(2));
    expect(term).toBe('2026/2');
    await savePlanned(term, semester(2).courses[0]!, [{ weight: 2 }]);
    expect((await loadTermPlanned(term)).FAK103).toEqual([{ weight: 2 }]);
    expect((await loadTermPlanned('2027/1')).FAK103).toBeUndefined();
  });

  it('drops planned evaluations once the e-Campus registers a new one', async () => {
    await savePlanned('2026/2', semester(2).courses[0]!, [{ weight: 2 }]);
    expect(await reconcilePlanned(semester(2))).toEqual([]);
    expect(await reconcilePlanned(semester(3))).toEqual(['FAK103']);
    expect((await loadTermPlanned('2026/2')).FAK103).toBeUndefined();
  });

  it('drops planned evaluations once the final is graded', async () => {
    await savePlanned('2026/2', semester(2).courses[0]!, [{ weight: 2 }]);
    const graded = semester(2);
    graded.courses[0] = { ...graded.courses[0]!, pf: 6 };
    expect(await reconcilePlanned(graded)).toEqual(['FAK103']);
  });

  it('keeps the courses counted as approved for the current term only', async () => {
    await saveCounted('2026/2', ['FAK103']);
    expect(await loadCounted('2026/2')).toEqual(['FAK103']);
    await saveCounted('2027/1', ['FAK105']);
    expect(await loadCounted('2026/2')).toEqual([]);
    await clearSemesterStorage();
    expect(await loadCounted('2027/1')).toEqual([]);
  });

  it('remembers which courses have unseen news', async () => {
    await saveUnseen(['FAK103', 'FAK105']);
    expect(await loadUnseen()).toEqual(['FAK103', 'FAK105']);
    await clearUnseen();
    expect(await loadUnseen()).toEqual([]);
  });

  it('writes nothing while persistence is off', async () => {
    setPersistence(false);
    await savePlanned('2026/2', semester(2).courses[0]!, [{ weight: 2 }]);
    await saveUnseen(['FAK103']);
    expect(await loadTermPlanned('2026/2')).toEqual({ FAK103: [{ weight: 2 }] });
    expect(await loadUnseen()).toEqual(['FAK103']);
    setPersistence(true);
    expect(await loadTermPlanned('2026/2')).toEqual({});
    expect(await loadUnseen()).toEqual([]);
  });
});
