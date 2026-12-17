// Owner-run check of the signed-in e-Campus flow against the real site. Credentials come from the owner's own
// shell (ECAMPUS_CPF, ECAMPUS_SENHA) and are never printed; the output is the shape of what came back, never
// grades, names or the matrícula.
import { normalizeCpf } from '@easy-grades/core';
import { createEcampusSession } from '../src/ecampus/session';
import { parseTranscriptDocument } from '../src/parsers/documents';
import { parseProfileCourse, parseSemesterHtml } from '../src/parsers/semester';

const cpf = normalizeCpf(process.env.ECAMPUS_CPF ?? '');
const senha = process.env.ECAMPUS_SENHA ?? '';
if (!cpf || !senha) {
  console.error('Defina ECAMPUS_CPF e ECAMPUS_SENHA no seu terminal para rodar o smoke.');
  process.exit(2);
}

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 60_000);
const session = createEcampusSession({ signal: controller.signal });
const report: Record<string, unknown> = {};
let failed = false;

try {
  await session.login(cpf, senha);
  report.login = 'ok';
  await session.activateStudentModule();
  report.module = 'ok';

  const profiles = await session.listProfiles();
  report.profiles = { total: profiles.length, active: profiles.filter((profile) => profile.active).length };

  const first = await session.fetchSemesterHtml();
  report.programme = parseProfileCourse(first.html)?.courseCode ?? null;
  report.term = { year: first.year, periodCode: first.periodCode };

  const other = profiles.find((profile) => !profile.active) ?? profiles[1];
  if (other) {
    await session.selectProfile(other.value);
    const switched = await session.fetchSemesterHtml();
    report.setPerfilChangesProgramme = parseProfileCourse(switched.html)?.courseCode !== report.programme;
    const back = profiles.find((profile) => profile.active) ?? profiles[0]!;
    await session.selectProfile(back.value);
  }

  const semester = parseSemesterHtml(first.html, first);
  report.semester = {
    courses: semester.courses.length,
    posted: semester.courses.filter((course) => course.posted).length,
    withEvaluations: semester.courses.filter((course) => course.evaluations.length > 0).length,
    registeredWithoutGrade: semester.courses.flatMap((course) => course.evaluations).filter((e) => e.grade === null).length,
    withAbsences: semester.courses.filter((course) => course.absences !== null).length,
    statuses: [...new Set(semester.courses.map((course) => course.status))],
  };

  const pdf = await session.fetchTranscriptPdf();
  const transcript = await parseTranscriptDocument(pdf);
  report.transcript = { bytes: pdf.byteLength, courseCode: transcript.courseCode, entries: transcript.entries.length };
} catch (error) {
  failed = true;
  report.error = error instanceof Error ? error.name : 'unknown';
} finally {
  await session.logout();
  clearTimeout(timer);
  report.logout = 'done';
}

console.log(JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);
