import type { Change } from '@easy-grades/core';
import { markUnseen, reconcilePlanned } from '@/features/semester/semester-storage';
import { withTitledChanges } from '@/features/semester/titled-names';
import { formatShortDate, toTitleCase } from '@/lib/format';
import { saveDataset, type Dataset } from '@/lib/storage';
import { mergeRefresh } from './merge-refresh';
import type { SyncOutcome } from './use-ecampus-sync';

export interface LastSync {
  since: string;
  changes: Change[];
}

export interface AppliedRefresh {
  dataset: Dataset;
  lastSync: LastSync;
  notices: string[];
}

export async function applyRefresh(before: Dataset, { result, profileCourse }: SyncOutcome): Promise<AppliedRefresh | null> {
  const merged = mergeRefresh(before.data, result);
  if (!merged) return null;
  const { data, semesterKept } = merged;
  const changes = withTitledChanges(merged.changes);
  const dataset = await saveDataset(data, { source: 'ecampus', profileCourse, previous: before });
  await markUnseen(changes.map((change) => change.courseCode));
  const retired = new Set(data.semester ? await reconcilePlanned(data.semester) : []);

  const since = formatShortDate(before.savedAt);
  const notices: string[] = [];
  if (semesterKept) notices.push(`Não deu para ler as notas e faltas agora. As de ${since} continuam aqui.`);
  else if (changes.length === 0) notices.push(`Tudo em dia desde ${since}.`);
  const names = data.semester?.courses.filter((course) => retired.has(course.code)).map((course) => toTitleCase(course.name)) ?? [];
  if (names.length > 0) notices.push(`O e-Campus cadastrou novas avaliações em ${names.join(', ')}; suas previsões foram removidas.`);

  return { dataset, lastSync: { since: before.savedAt, changes }, notices };
}
