import { PERIOD_CODES, SemesterSchema, type Evaluation, type Semester, type SemesterCourse } from '@easy-grades/core';
import { parse, type HTMLElement } from 'node-html-parser';

/** The grades page moved away from the structure documented in docs/research/2026-12-16-ecampus-paginas-autenticadas.md. */
export class SemesterLayoutError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'SemesterLayoutError';
  }
}

const EVALUATION_SLOTS = 10;
const GRADE_COLUMNS = [
  'CÓD.',
  ...Array.from({ length: EVALUATION_SLOTS }, (_, i) => [`P${i + 1}`, `E${i + 1}`]).flat(),
  'ME',
  'PF',
  'MF',
  'FT',
  'ST',
  'EF',
];
const NAME_COLUMNS = ['CÓDIGO', 'DISCIPLINA', 'TURMA'];
const COLUMN = { mee: 21, pf: 22, mf: 23, absences: 24, status: 25, posted: 26 } as const;

const cellText = (cell: HTMLElement | undefined): string => (cell?.text ?? '').trim();

function headerTexts(table: HTMLElement): string[] {
  return table.querySelectorAll('thead th').map((th) => cellText(th));
}

function bodyRows(table: HTMLElement): HTMLElement[][] {
  return table.querySelectorAll('tbody tr').map((row) => row.querySelectorAll('td'));
}

function parseGrade(text: string): number | null {
  if (text === '') return null;
  const value = Number(text.replace(',', '.'));
  if (!Number.isFinite(value) || value < 0 || value > 10) throw new SemesterLayoutError('unreadable grade');
  return value;
}

function parseWeight(text: string): number {
  const match = /^(\d+(?:[.,]\d+)?)\s*x$/i.exec(text);
  const value = match ? Number(match[1]!.replace(',', '.')) : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) throw new SemesterLayoutError('unreadable weight');
  return value;
}

function parseAbsences(text: string): number | null {
  if (text === '') return null;
  if (!/^\d{1,3}$/.test(text)) throw new SemesterLayoutError('unreadable absences');
  return Number(text);
}

function parseEvaluations(cells: HTMLElement[]): Evaluation[] {
  const evaluations: Evaluation[] = [];
  for (let index = 1; index <= EVALUATION_SLOTS; index++) {
    const weight = cellText(cells[2 * index - 1]);
    const grade = cellText(cells[2 * index]);
    if (weight === '' && grade === '') continue;
    if (weight === '') throw new SemesterLayoutError('grade without a weight');
    evaluations.push({ index, weight: parseWeight(weight), grade: parseGrade(grade) });
  }
  return evaluations;
}

function headerValue(root: HTMLElement, label: string): string | null {
  for (const table of root.querySelectorAll('table.tabelas')) {
    if (table.classList.contains('grid-notas')) continue;
    const cells = table.querySelectorAll('td');
    const at = cells.findIndex((cell) => cellText(cell) === label);
    if (at >= 0) return cellText(cells[at + 1]);
  }
  return null;
}

function programme(root: HTMLElement): { courseCode: string; courseName: string } | null {
  const match = /^([A-Z0-9]{2,8})\s*-\s*(.+)$/.exec(headerValue(root, 'Curso:') ?? '');
  return match ? { courseCode: match[1]!, courseName: match[2]!.trim() } : null;
}

/** Reads the fragment `POST /notasEFrequencia/getNotas` returns. Only the programme is read from its header. */
export function parseSemesterHtml(html: string, context: { year: number; periodCode: string }): Semester {
  const root = parse(html);
  const period = PERIOD_CODES[context.periodCode];
  if (!period) throw new SemesterLayoutError('unknown term code');
  const header = programme(root);
  if (!header) throw new SemesterLayoutError('missing programme header');

  const [grades, names] = root.querySelectorAll('table.grid-notas');
  // Between terms the e-Campus prints the header and no tables.
  if (!grades && !names) return SemesterSchema.parse({ year: context.year, period, courseCode: header.courseCode, courses: [] });
  if (!grades || !names) throw new SemesterLayoutError('one of the two tables is missing');
  if (headerTexts(grades).join('|') !== GRADE_COLUMNS.join('|')) throw new SemesterLayoutError('grade columns changed');
  if (headerTexts(names).join('|') !== NAME_COLUMNS.join('|')) throw new SemesterLayoutError('name columns changed');

  const gradeRows = bodyRows(grades);
  const nameRows = bodyRows(names);
  if (gradeRows.length !== nameRows.length) throw new SemesterLayoutError('tables do not pair up');

  const courses: SemesterCourse[] = gradeRows.map((cells, row) => {
    const [code, name, classGroup] = nameRows[row]!.map((cell) => cellText(cell));
    if (cells.length !== GRADE_COLUMNS.length || cellText(cells[0]) !== code) throw new SemesterLayoutError('tables do not pair up');
    return {
      code: code!,
      name: name ?? '',
      classGroup: classGroup ?? '',
      evaluations: parseEvaluations(cells),
      mee: parseGrade(cellText(cells[COLUMN.mee])),
      pf: parseGrade(cellText(cells[COLUMN.pf])),
      mf: parseGrade(cellText(cells[COLUMN.mf])),
      absences: parseAbsences(cellText(cells[COLUMN.absences])),
      status: cellText(cells[COLUMN.status]) || null,
      posted: cells[COLUMN.posted]!.querySelector('img[alt="Notas Efetivadas"]') !== null,
    };
  });

  const parsed = SemesterSchema.safeParse({ year: context.year, period, courseCode: header.courseCode, courses });
  if (!parsed.success) throw new SemesterLayoutError('values outside the expected ranges');
  return parsed.data;
}

/** The programme a profile belongs to, for the profile choice; the matrícula next to it is never read. */
export function parseProfileCourse(html: string): { courseCode: string; courseName: string } | null {
  return programme(parse(html));
}
