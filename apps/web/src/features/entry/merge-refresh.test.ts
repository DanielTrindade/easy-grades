import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { SyncResult } from '@easy-grades/core';
import { describe, expect, it } from 'vitest';
import type { DatasetData } from '@/lib/storage';
import { mergeRefresh } from './merge-refresh';

const before: DatasetData = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null };
const result: SyncResult = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null };

describe('mergeRefresh', () => {
  it('takes the new data and lists what changed', () => {
    const entries = sampleTranscript.entries.map((entry, index) => (index === 0 ? { ...entry, status: 'reprovado_nota' as const } : entry));
    const merged = mergeRefresh(before, { ...result, transcript: { ...sampleTranscript, entries } });
    expect(merged?.data.transcript.entries[0]!.status).toBe('reprovado_nota');
    expect(merged?.changes).toEqual([expect.objectContaining({ kind: 'transcript', status: 'reprovado_nota' })]);
  });

  it('keeps the matrix already paired when the e-Campus no longer publishes it', () => {
    const merged = mergeRefresh(before, { ...result, curriculum: null, curriculumError: 'CURRICULUM_NOT_FOUND' });
    expect(merged?.data.curriculum).toBe(sampleCurriculum);
    expect(merged?.changes).toEqual([]);
  });

  it('keeps the saved term when the grades page could not be read', () => {
    const semester = { year: 2026, period: '2' as const, courseCode: sampleTranscript.courseCode, courses: [] };
    const merged = mergeRefresh({ ...before, semester }, { ...result, semester: null, semesterError: 'ECAMPUS_CHANGED' });
    expect(merged?.data.semester).toBe(semester);
    expect(merged?.semesterKept).toBe(true);
    expect(mergeRefresh({ ...before, semester }, result)?.data.semester).toBeNull();
  });

  it('gives up when the new transcript belongs to another programme and has no matrix', () => {
    const other = { ...sampleTranscript, courseCode: 'FA01' };
    expect(mergeRefresh(before, { ...result, curriculum: null, transcript: other })).toBeNull();
  });
});
