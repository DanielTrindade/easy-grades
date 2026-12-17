import type { Change, Semester } from '@easy-grades/core';
import { toTitleCase } from '@/lib/format';

// The e-Campus prints course names in capitals; the app shows them in title case everywhere.
export const withTitledNames = (semester: Semester): Semester => ({
  ...semester,
  courses: semester.courses.map((course) => ({ ...course, name: toTitleCase(course.name) })),
});

export const withTitledChanges = (changes: readonly Change[]): Change[] =>
  changes.map((change) => ({ ...change, courseName: toTitleCase(change.courseName) }));
