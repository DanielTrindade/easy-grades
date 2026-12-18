import { CalendarDays } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { EcampusCourse, EcampusVersion } from '@/lib/api';
import { CoursePicker } from './CoursePicker';
import type { CourseVersions } from './use-course-versions';

interface CurriculumPickerProps {
  courses: EcampusCourse[];
  course: EcampusCourse | null;
  onCourse: (course: EcampusCourse) => void;
  courseVersions: CourseVersions;
  loading: boolean;
}

/** The course and the version of its matrix, both published by the e-Campus. */
export function CurriculumPicker({
  courses,
  course,
  onCourse,
  courseVersions,
  loading,
}: CurriculumPickerProps) {
  const { versions, version, setVersion, loading: versionsLoading, retry } = courseVersions;
  const canChoose = versions.length > 1 && version !== null;
  const row = (
    <>
      <CalendarDays aria-hidden className="size-5 shrink-0 text-pen-ink" />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-footnote text-ink-muted">Versão do currículo</span>
        <span aria-live="polite" className="text-callout font-medium tabular-nums">
          {canChoose ? (
            <SelectValue />
          ) : versionsLoading ? (
            'Carregando versões…'
          ) : retry ? (
            'Tentar novamente'
          ) : version ? (
            versionName(version)
          ) : (
            'Nenhuma versão disponível'
          )}
        </span>
      </span>
    </>
  );

  return (
    <div className="grid min-w-0 gap-px overflow-hidden rounded-group bg-hairline">
      <CoursePicker courses={courses} selected={course} onSelect={onCourse} loading={loading} />
      {course &&
        (canChoose ? (
          <Select
            value={String(version.id)}
            onValueChange={(value) => setVersion(versions.find((item) => item.id === Number(value)) ?? null)}
          >
            <SelectTrigger
              aria-label="Versão do currículo"
              className="w-full min-w-0 gap-3 rounded-none rounded-b-group border-0 bg-surface px-4 py-3 text-left font-normal whitespace-normal hover:bg-muted focus-visible:ring-0 focus-visible:inset-ring-2 focus-visible:inset-ring-pen data-[size=default]:h-auto dark:bg-surface dark:hover:bg-muted"
            >
              {row}
            </SelectTrigger>
            <SelectContent
              position="popper"
              align="start"
              sideOffset={4}
              collisionPadding={12}
              className="w-(--radix-select-trigger-width) max-w-(--radix-select-content-available-width) rounded-group bg-surface text-ink shadow-lg ring-hairline transition-none duration-150 ease-snap motion-reduce:animate-none"
            >
              <SelectGroup>
                {versions.map((item) => (
                  <SelectItem
                    key={item.id}
                    value={String(item.id)}
                    className="min-h-11 cursor-pointer rounded-xl pl-3 tabular-nums focus:bg-canvas data-[state=checked]:bg-pen-tint data-[state=checked]:text-pen-ink"
                  >
                    {versionName(item)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : retry ? (
          <button
            type="button"
            onClick={retry}
            className="flex min-h-11 items-center gap-3 rounded-b-group bg-surface px-4 py-3 text-left text-pen-ink outline-none hover:bg-muted focus-visible:inset-ring-2 focus-visible:inset-ring-pen"
          >
            {row}
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-3 bg-surface px-4 py-3">{row}</div>
        ))}
    </div>
  );
}

function versionName(item: EcampusVersion) {
  return item.situation ? `${item.version} · ${item.situation}` : item.version;
}
