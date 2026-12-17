import { diffSync, isPaired, type Change, type SyncResult } from '@easy-grades/core';
import type { DatasetData } from '@/lib/storage';

/** The data a refresh leaves on the device, or null when there is no matrix to pair the new transcript with. */
export function mergeRefresh(before: DatasetData, result: SyncResult): { data: DatasetData; changes: Change[] } | null {
  // A refresh keeps the matrix already paired when the e-Campus no longer publishes it.
  const curriculum = result.curriculum ?? (isPaired(before.curriculum, result.transcript) ? before.curriculum : null);
  if (!curriculum) return null;
  const data: DatasetData = { curriculum, transcript: result.transcript, semester: result.semester };
  return { data, changes: diffSync(before, data) };
}
