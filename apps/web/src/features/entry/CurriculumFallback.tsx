import { ERROR_MESSAGES, isPaired, type Curriculum, type Transcript } from '@easy-grades/core';
import { CircleX } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError, fetchCurriculum, type EcampusCourse } from '@/lib/api';
import { CurriculumPicker } from '@/features/upload/CurriculumPicker';
import { useCourseVersions } from '@/features/upload/use-course-versions';
import { useCourses } from '@/features/upload/use-courses';

interface CurriculumFallbackProps {
  transcript: Transcript;
  onPaired: (curriculum: Curriculum) => void;
  onCancel: () => void;
}

export function CurriculumFallback({ transcript, onPaired, onCancel }: CurriculumFallbackProps) {
  const { courses, loading, error: coursesError } = useCourses();
  const [course, setCourse] = useState<EcampusCourse | null>(null);
  const { versions, version, setVersion, loading: versionsLoading, error: versionsError } = useCourseVersions(course);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleContinue() {
    if (!course || !version) return;
    setBusy(true);
    setError(null);
    try {
      const curriculum = await fetchCurriculum(course.id, version.id);
      if (isPaired(curriculum, transcript)) {
        onPaired(curriculum);
        return;
      }
      setError(ERROR_MESSAGES.CURRICULUM_MISMATCH);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : ERROR_MESSAGES.INTERNAL);
    }
    setBusy(false);
  }

  const problem = error ?? coursesError ?? versionsError;

  return (
    <section aria-labelledby="fallback-title" className="grid min-w-0 gap-4">
      <div className="grid gap-2">
        <h2 id="fallback-title" className="heading-ink text-title2">
          Escolha o seu curso
        </h2>
        <p className="text-subhead text-ink-muted">
          O histórico chegou, mas a matriz do seu curso não veio do e-Campus. Escolha o curso e a versão para montar o
          painel.
        </p>
      </div>
      <CurriculumPicker
        courses={courses}
        course={course}
        onCourse={setCourse}
        versions={versions}
        version={version}
        onVersion={setVersion}
        versionsLoading={versionsLoading}
        loading={loading}
      />
      {problem && (
        <p role="alert" className="flex gap-2.5 rounded-group bg-danger/10 p-4 text-subhead text-danger">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{problem}</span>
        </p>
      )}
      <Button type="button" variant="accent" size="lg" className="h-12 w-full" disabled={!course || !version || busy} onClick={handleContinue}>
        <span className="text-headline">Continuar</span>
      </Button>
      <Button type="button" variant="ghost" size="lg" className="h-11 justify-self-center" onClick={onCancel}>
        Cancelar
      </Button>
    </section>
  );
}
