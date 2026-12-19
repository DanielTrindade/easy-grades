import { describe, expect, it } from 'vitest';
import {
  EnrollmentOfferSchema,
  EnrollmentSolicitationSchema,
  findOfferedClass,
  moveEnrollmentClass,
  offeredDisciplinesForPlan,
  removeEnrollmentClasses,
  toggleEnrollmentClass,
} from './enrollment';

const offer = EnrollmentOfferSchema.parse({
  courseCode: 'IE17',
  period: '2026/2',
  disciplines: [
    {
      code: 'ICC312',
      name: 'Programação para Web',
      classes: [
        { id: '9001', classGroup: '01', vacancies: 40, requests: 12 },
        { id: '9002', classGroup: '02', vacancies: 0, requests: 55 },
      ],
    },
    {
      code: 'ICC431',
      name: 'Banco de Dados',
      classes: [{ id: '9010', classGroup: '01', vacancies: null, requests: null }],
    },
  ],
});

describe('enrollment schemas', () => {
  it('accepts an offer with the optional vacancy counters left blank', () => {
    expect(offer.disciplines[0]!.classes[0]).toEqual({
      id: '9001',
      classGroup: '01',
      vacancies: 40,
      requests: 12,
    });
    expect(offer.disciplines[1]!.classes[0]!.vacancies).toBeNull();
  });

  it('refuses classes without a usable identifier or negative counters', () => {
    const base = {
      code: 'ICC312',
      name: 'Programação para Web',
      classes: [{ id: '9001', classGroup: '01', vacancies: 1, requests: 0 }],
    };
    expect(EnrollmentOfferSchema.safeParse({ courseCode: 'IE17', period: '2026/2', disciplines: [{ ...base, classes: [{ ...base.classes[0]!, id: 'x y' }] }] }).success).toBe(false);
    expect(EnrollmentOfferSchema.safeParse({ courseCode: 'IE17', period: '2026/2', disciplines: [{ ...base, classes: [{ ...base.classes[0]!, vacancies: -1 }] }] }).success).toBe(false);
  });

  it('requires a non-empty list of distinct classes and a validation code', () => {
    expect(EnrollmentSolicitationSchema.parse({ classes: ['9001', '9002'], validationCode: ' ab12 ' })).toEqual({
      classes: ['9001', '9002'],
      validationCode: 'ab12',
    });
    expect(EnrollmentSolicitationSchema.safeParse({ classes: [], validationCode: 'ab12' }).success).toBe(false);
    expect(EnrollmentSolicitationSchema.safeParse({ classes: ['9001', '9001'], validationCode: 'ab12' }).success).toBe(false);
    expect(EnrollmentSolicitationSchema.safeParse({ classes: ['9001'], validationCode: '   ' }).success).toBe(false);
  });
});

describe('enrollment selection', () => {
  it('adds in choice order and removes without mutating the previous list', () => {
    const first = toggleEnrollmentClass(['9001'], '9010');
    expect(first).toEqual(['9001', '9010']);
    const removed = toggleEnrollmentClass(first, '9001');
    expect(removed).toEqual(['9010']);
    expect(first).toEqual(['9001', '9010']);
  });

  it('moves a class one position and keeps the edges still', () => {
    const selected = ['9001', '9002', '9010'];
    expect(moveEnrollmentClass(selected, '9002', 'up')).toEqual(['9002', '9001', '9010']);
    expect(moveEnrollmentClass(selected, '9002', 'down')).toEqual(['9001', '9010', '9002']);
    expect(moveEnrollmentClass(selected, '9001', 'up')).toEqual(selected);
    expect(moveEnrollmentClass(selected, '9010', 'down')).toEqual(selected);
    expect(moveEnrollmentClass(selected, 'missing', 'up')).toEqual(selected);
    expect(selected).toEqual(['9001', '9002', '9010']);
  });

  it('removes every requested class', () => {
    expect(removeEnrollmentClasses(['9001', '9002', '9010'], ['9002', 'missing'])).toEqual(['9001', '9010']);
  });

  it('finds an offered class and the disciplines that match the plan', () => {
    expect(findOfferedClass(offer, '9002')).toEqual({
      discipline: offer.disciplines[0],
      enrollmentClass: offer.disciplines[0]!.classes[1],
    });
    expect(findOfferedClass(offer, 'missing')).toBeNull();
    expect(offeredDisciplinesForPlan(offer, ['ICC431']).map((discipline) => discipline.code)).toEqual(['ICC431']);
    expect(offeredDisciplinesForPlan(offer, ['ICC999'])).toEqual([]);
  });
});
