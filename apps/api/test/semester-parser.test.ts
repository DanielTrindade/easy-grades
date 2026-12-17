import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SemesterSchema } from '@easy-grades/core';
import { SemesterLayoutError, parseProfileCourse, parseSemesterHtml } from '../src/parsers/semester';

const GET_NOTAS = readFileSync(new URL('./fixtures/ecampus/getNotas.html', import.meta.url), 'utf8');
const context = { year: 2025, periodCode: '202' };

function firstRowWith(html: string, from: string, to: string): string {
  const start = html.indexOf('<td>FAK101</td>');
  const end = html.indexOf('</tr>', start);
  return html.slice(0, start) + html.slice(start, end).replace(from, to) + html.slice(end);
}

describe('parseSemesterHtml', () => {
  const semester = parseSemesterHtml(GET_NOTAS, context);

  it('reads the term and the programme from the context and the header', () => {
    expect(semester.year).toBe(2025);
    expect(semester.period).toBe('2');
    expect(semester.courseCode).toBe('XX01');
    expect(semester.courses.map((course) => course.code)).toEqual(['FAK101', 'FAK102', 'FAK103', 'FAK104', 'FAK105', 'FAK106']);
  });

  it('pairs the grades table with the names table by row', () => {
    expect(semester.courses[0]).toEqual({
      code: 'FAK101',
      name: 'Disciplina Fictícia 1',
      classGroup: 'XX02',
      evaluations: [
        { index: 1, weight: 1, grade: 8 },
        { index: 2, weight: 1, grade: 9 },
        { index: 3, weight: 1, grade: 8.5 },
      ],
      mee: 8.5,
      pf: 8.5,
      mf: 8.5,
      absences: 2,
      status: 'AP',
      posted: true,
    });
  });

  it('keeps a registered evaluation without a grade and a course still open', () => {
    const open = semester.courses[2]!;
    expect(open.evaluations[2]).toEqual({ index: 3, weight: 2, grade: null });
    expect([open.mee, open.pf, open.mf, open.status]).toEqual([null, null, null, null]);
    expect(open.posted).toBe(false);
  });

  it('reads failures and courses with nothing posted yet', () => {
    expect(semester.courses[4]!.status).toBe('RN');
    expect(semester.courses[5]).toMatchObject({ evaluations: [], absences: null, posted: false });
  });

  it('passes the whitelist and drops the header PII', () => {
    expect(SemesterSchema.parse(semester)).toEqual(semester);
    const json = JSON.stringify(semester);
    expect(json).not.toContain('00000000');
    expect(json).not.toContain('Matrícula');
  });

  it('accepts decimal weights, upper-case marks, comma decimals and blank cells [RF-3]', () => {
    let html = firstRowWith(GET_NOTAS, '1x', '1,5x');
    html = firstRowWith(html, '<td>9.00</td>', '<td>10,00</td>');
    expect(parseSemesterHtml(html, context).courses[0]!.evaluations.slice(0, 2)).toEqual([
      { index: 1, weight: 1.5, grade: 8 },
      { index: 2, weight: 1, grade: 10 },
    ]);
    const upper = firstRowWith(GET_NOTAS, '1x', '2X');
    expect(parseSemesterHtml(upper, context).courses[0]!.evaluations[0]!.weight).toBe(2);
    const nbsp = GET_NOTAS.replaceAll('<td> </td>', '<td>&nbsp;</td>');
    expect(parseSemesterHtml(nbsp, context)).toEqual(semester);
  });

  it('refuses values it cannot read without guessing [RF-3]', () => {
    expect(() => parseSemesterHtml(firstRowWith(GET_NOTAS, '1x', 'abc'), context)).toThrow(SemesterLayoutError);
    expect(() => parseSemesterHtml(firstRowWith(GET_NOTAS, '<td>8.00</td>', '<td>80</td>'), context)).toThrow(SemesterLayoutError);
  });

  it('refuses a grades table whose columns changed', () => {
    expect(() => parseSemesterHtml(GET_NOTAS.replace('<th>PF</th>', '<th>NF</th>'), context)).toThrow(SemesterLayoutError);
  });

  it('refuses tables whose rows no longer pair up', () => {
    const missingName = GET_NOTAS.replace(/<tr><td style="text-align:center; width:7%">FAK106<\/td>.*?<\/tr>/s, '');
    expect(() => parseSemesterHtml(missingName, context)).toThrow(SemesterLayoutError);
  });

  it('returns no courses when the term has no enrolment', () => {
    const header = GET_NOTAS.slice(0, GET_NOTAS.indexOf('<br>'));
    expect(parseSemesterHtml(`${header}</div>`, context).courses).toEqual([]);
  });

  it('refuses a page without the term header or with an unknown term code', () => {
    expect(() => parseSemesterHtml('<html><body><p>Erro</p></body></html>', context)).toThrow(SemesterLayoutError);
    expect(() => parseSemesterHtml(GET_NOTAS, { year: 2025, periodCode: '999' })).toThrow(SemesterLayoutError);
  });
});

describe('parseProfileCourse', () => {
  it('reads only the programme code and name from the header', () => {
    expect(parseProfileCourse(GET_NOTAS)).toEqual({ courseCode: 'XX01', courseName: 'Curso Fictício (Integral)' });
  });

  it('returns null without the header', () => {
    expect(parseProfileCourse('<html><body></body></html>')).toBeNull();
  });
});
