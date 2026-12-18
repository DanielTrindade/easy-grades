import { formatTerm, type TermCr } from '@easy-grades/core';

export function crDomain(values: (number | null)[]): [number, number] {
  const present = values.filter((v): v is number => v !== null);
  const min = present.length ? Math.min(...present) : 0;
  return [Math.max(0, Math.floor(min) - 1), 10];
}

export function crTicks([min, max]: [number, number]): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

export function projectionData(history: TermCr[], projected: number | null, projectedTerm: string | null) {
  const rows: { term: string; cumulativeCr: number | null; projected: number | null }[] = history.map((h) => ({
    term: formatTerm(h.term),
    cumulativeCr: h.cumulativeCr,
    projected: null,
  }));
  const last = rows.at(-1);
  if (last && projected !== null && projectedTerm) {
    last.projected = last.cumulativeCr; // the dashed line starts where the real one ends
    rows.push({ term: formatTerm(projectedTerm), cumulativeCr: null, projected });
  }
  return rows;
}
