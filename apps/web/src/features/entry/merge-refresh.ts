import { diffSync, isPaired, type Change, type SyncResult } from '@easy-grades/core';
import type { DatasetData } from '@/lib/storage';

export interface MergedRefresh {
  data: DatasetData;
  changes: Change[];
  /** The grades page could not be read, so the term shown is the one saved before. */
  semesterKept: boolean;
}

export function mergeRefresh(before: DatasetData, result: SyncResult): MergedRefresh | null {
  // A refresh keeps the matrix already paired when the e-Campus no longer publishes it.
  const curriculum = result.curriculum ?? (isPaired(before.curriculum, result.transcript) ? before.curriculum : null);
  if (!curriculum) return null;
  const semesterKept = result.semester === null && result.semesterError !== undefined && before.semester !== null;
  const semester = semesterKept ? before.semester : result.semester;
  const data: DatasetData = { curriculum, transcript: result.transcript, semester };
  return { data, changes: diffSync(before, data), semesterKept };
}
