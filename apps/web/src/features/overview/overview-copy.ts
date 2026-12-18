import { formatTerm, termIndex, type GraduationVerdict, type PerformanceInsights, type StreakInsights } from '@easy-grades/core';
import { formatCr, formatHours, listNames, pluralize, toTitleCase } from '@/lib/format';

const MAX_NAMED_COURSES = 3;

export function verdictTitle(verdict: GraduationVerdict, currentTerm: string | null): string {
  const { earliestTerm, mandatoryAfter, hoursAfter, enrolled } = verdict;
  const nothingAfter = mandatoryAfter.length === 0 && Object.values(hoursAfter).every((hours) => hours === 0);
  if (nothingAfter && enrolled === 0) return 'Você já cumpriu tudo o que o curso pede.';
  if (earliestTerm === null) return 'Ainda não dá para prever a formatura.';
  if (verdict.maxTerm !== null && termIndex(earliestTerm) > termIndex(verdict.maxTerm)) {
    return `Mesmo no caminho mais curto, a formatura passa do prazo máximo (${formatTerm(verdict.maxTerm)}).`;
  }
  if (nothingAfter && earliestTerm === currentTerm) return `Você se forma em ${formatTerm(earliestTerm)}, se aprovar este semestre.`;
  return `Dá para se formar em ${formatTerm(earliestTerm)}.`;
}

export function verdictNeed(verdict: GraduationVerdict): string | null {
  const { mandatoryAfter, hoursAfter, enrolled } = verdict;
  const items: string[] = [];
  if (mandatoryAfter.length > MAX_NAMED_COURSES) items.push(pluralize(mandatoryAfter.length, 'obrigatória', 'obrigatórias'));
  else items.push(...mandatoryAfter.map((course) => toTitleCase(course.name)));
  if (hoursAfter.optativa > 0) items.push(`${formatHours(hoursAfter.optativa)} de optativas`);
  if (hoursAfter.eletiva > 0) items.push(`${formatHours(hoursAfter.eletiva)} de eletivas`);
  if (hoursAfter.extensao > 0) items.push(`${formatHours(hoursAfter.extensao)} de extensão`);
  if (hoursAfter.aacc > 0) items.push(`${formatHours(hoursAfter.aacc)} de atividades complementares`);
  if (items.length === 0) return null;
  const lead = enrolled > 0 ? `Além das ${pluralize(enrolled, 'disciplina', 'disciplinas')} deste semestre, faltam` : 'Faltam';
  return `${lead} ${listNames(items)}.`;
}

export interface PaceLine {
  text: string;
  tone: 'ok' | 'warning' | 'danger';
}

export function paceLine({ paceTerm, idealTerm, maxTerm }: GraduationVerdict): PaceLine | null {
  if (paceTerm === null) return null;
  const pace = formatTerm(paceTerm);
  const lead = `No seu ritmo de hoje, a formatura fica para ${pace}`;
  if (maxTerm !== null && termIndex(paceTerm) > termIndex(maxTerm)) {
    return { text: `${lead}, depois do prazo máximo (${formatTerm(maxTerm)}).`, tone: 'danger' };
  }
  const max = maxTerm === null ? '' : ` O prazo máximo é ${formatTerm(maxTerm)}.`;
  if (idealTerm === null) return { text: `${lead}.${max}`, tone: 'ok' };
  const late = termIndex(paceTerm) - termIndex(idealTerm);
  if (late > 0) return { text: `${lead}, ${late === 1 ? 'um período' : `${late} períodos`} depois do ideal.${max}`, tone: 'warning' };
  if (late === 0) return { text: `${lead}, no prazo ideal.${max}`, tone: 'ok' };
  return { text: `${lead}, antes do ideal.${max}`, tone: 'ok' };
}

export function crTargets(cr: number): number[] {
  const base = Math.min(10, Math.max(5.5, Math.ceil((cr + 1e-9) * 2) / 2));
  return [base - 0.5, base, base + 0.5].filter((target) => target >= 5 && target <= 10);
}

export function failureLine(performance: PerformanceInsights, streak: StreakInsights): string {
  if (performance.failures === 0) return 'Nenhuma reprovação até aqui.';
  const last = streak.lastFailureTerm ? `, a última em ${formatTerm(streak.lastFailureTerm)}` : '';
  const since = streak.terms > 0 ? ` Desde então, ${pluralize(streak.terms, 'período', 'períodos')} sem reprovar.` : '';
  const open = performance.unresolvedFailures;
  const redo =
    open.length === 0
      ? ''
      : ` Ainda por refazer: ${listNames(open.map((failure) => toTitleCase(failure.name)))}${
          performance.retakingNow.length > 0 ? `, ${performance.retakingNow.length === open.length ? 'já em curso' : `${performance.retakingNow.length} já em curso`}` : ''
        }.`;
  const lastTerm = performance.lastTerm && streak.terms > 0 ? ` No último período, o CR foi ${formatCr(performance.lastTerm.termCr)}.` : '';
  return `${pluralize(performance.failures, 'reprovação', 'reprovações')}${last}.${since}${lastTerm}${redo}`;
}
