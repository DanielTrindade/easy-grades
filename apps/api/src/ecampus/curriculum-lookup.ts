import type { CurriculumService } from './curriculum-service';

/** The e-Campus ids of the matrix a transcript names, or null when the course or the version is not published. */
export async function findCurriculumIds(
  service: CurriculumService,
  courseCode: string,
  version: string,
): Promise<{ courseId: number; versionId: number } | null> {
  try {
    const course = (await service.listCourses()).find((candidate) => candidate.code === courseCode);
    if (!course) return null;
    const match = (await service.listVersions(course.id)).find((candidate) => candidate.version === version);
    return match ? { courseId: course.id, versionId: match.id } : null;
  } catch {
    // The public lists being down only costs the student the automatic pairing; they can still pick the course.
    return null;
  }
}
