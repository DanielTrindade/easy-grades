import { ERROR_MESSAGES } from '@easy-grades/core';
import { useEffect, useState } from 'react';
import { ApiError, fetchCourseVersions, type EcampusCourse, type EcampusVersion } from '@/lib/api';

interface CourseVersions {
  versions: EcampusVersion[];
  loading: boolean;
  version: EcampusVersion | null;
  setVersion: (version: EcampusVersion | null) => void;
  error: string | null;
}

/** The versions of the course the student picked, with the newest one already chosen. */
export function useCourseVersions(course: EcampusCourse | null): CourseVersions {
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [versions, setVersions] = useState<EcampusVersion[]>([]);
  const [version, setVersion] = useState<EcampusVersion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!course) {
      setLoadedId(null);
      setVersions([]);
      setVersion(null);
      return;
    }
    let cancelled = false;
    setLoadedId(null);
    setError(null);
    setVersion(null);
    fetchCourseVersions(course.id)
      .then((list) => {
        if (cancelled) return;
        setLoadedId(course.id);
        setVersions(list);
        setVersion(list[0] ?? null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadedId(course.id);
        setVersions([]);
        setError(err instanceof ApiError ? err.message : ERROR_MESSAGES.INTERNAL);
      });
    return () => {
      cancelled = true;
    };
  }, [course]);

  const loading = !!course && loadedId !== course.id;
  return loading
    ? { versions: [], version: null, setVersion, loading, error: null }
    : { versions, version, setVersion, loading, error };
}
