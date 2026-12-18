import { Check, ChevronDown, GraduationCap, Search, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { EcampusCourse } from '@/lib/api';
import { pluralize } from '@/lib/format';

interface CoursePickerProps {
  courses: EcampusCourse[];
  selected: EcampusCourse | null;
  onSelect: (course: EcampusCourse) => void;
  loading?: boolean;
}

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function CourseSearch({ courses, selected, onSelect }: CoursePickerProps) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    const needle = normalize(query.trim());
    if (!needle) return selected ? [selected, ...courses.filter((c) => c.id !== selected.id)] : courses;
    return courses.filter(
      (course) => normalize(course.code).includes(needle) || normalize(course.name).includes(needle),
    );
  }, [courses, query, selected]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => panel.current?.style.setProperty('--visible-height', `${viewport.height}px`);
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);

  function updateQuery(value: string) {
    setQuery(value);
    setActive(-1);
    if (list.current) list.current.scrollTop = 0;
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const course = matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
      if (course) onSelect(course);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!matches.length) return;
    const next =
      event.key === 'ArrowDown' ? Math.min(active + 1, matches.length - 1) : Math.max(active - 1, 0);
    setActive(next);
    list.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
  }

  return (
    <Dialog.Content
      ref={panel}
      aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        input.current?.focus({ preventScroll: true });
      }}
      className="fixed inset-x-3 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto flex max-h-[calc(var(--visible-height,100dvh)-max(1rem,env(safe-area-inset-top))-1rem)] max-w-lg flex-col overflow-hidden rounded-card bg-surface text-ink shadow-xl outline-none sm:top-[min(12dvh,4rem)] sm:max-h-[calc(var(--visible-height,100dvh)-min(12dvh,4rem)-1rem)] motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in motion-safe:data-[state=open]:zoom-in-95 motion-safe:duration-150"
    >
      <div className="shrink-0 px-4 pt-2 pb-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Dialog.Title className="text-title3">Escolha seu curso</Dialog.Title>
          <Dialog.Close asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fechar"
              className="-mr-2 size-11 text-ink-muted"
            >
              <X aria-hidden className="size-5" />
            </Button>
          </Dialog.Close>
        </div>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            ref={input}
            role="combobox"
            aria-label="Buscar curso"
            aria-expanded="true"
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Buscar por código ou nome"
            className="h-11 border-transparent bg-canvas px-10 caret-pen md:text-base dark:bg-canvas"
            value={query}
            onKeyDown={handleKey}
            onChange={(event) => updateQuery(event.target.value)}
          />
          {query && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Limpar busca"
              className="absolute top-0 right-0 size-11 text-ink-muted"
              onClick={() => {
                updateQuery('');
                input.current?.focus();
              }}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <p aria-live="polite" className="shrink-0 px-5 pb-2 text-footnote text-ink-muted tabular-nums">
        {matches.length
          ? pluralize(matches.length, 'curso', 'cursos')
          : 'Nenhum curso encontrado. Confira o nome ou o código.'}
      </p>
      <ul
        id={id}
        ref={list}
        role="listbox"
        aria-label="Cursos"
        className="min-h-0 max-h-80 overflow-y-auto overscroll-contain border-t border-hairline p-2 empty:hidden"
      >
        {matches.map((course, index) => (
          <li
            id={`${id}-${index}`}
            key={course.id}
            role="option"
            aria-selected={selected?.id === course.id}
            data-active={index === active || undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(course)}
            className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors duration-100 select-none hover:bg-canvas active:bg-pen-tint aria-selected:text-pen-ink data-active:bg-pen-tint"
          >
            <span className="grid min-w-0 gap-0.5">
              <span className="text-subhead font-medium text-pretty wrap-anywhere">{course.name}</span>
              <span className="code-label text-footnote text-ink-muted">{course.code}</span>
            </span>
            {selected?.id === course.id && <Check aria-hidden className="size-5 shrink-0" />}
          </li>
        ))}
      </ul>
    </Dialog.Content>
  );
}

export function CoursePicker({ courses, selected, onSelect, loading = false }: CoursePickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          disabled={loading || !courses.length}
          className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-t-group only:rounded-group bg-surface px-4 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:inset-ring-2 focus-visible:inset-ring-pen active:bg-pen-tint"
        >
          <GraduationCap aria-hidden className="size-5 shrink-0 text-pen-ink" />
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-footnote text-ink-muted">
              Seu curso{selected && <span className="code-label"> · {selected.code}</span>}
            </span>
            <span className="text-callout font-medium wrap-anywhere">
              {loading
                ? 'Carregando cursos…'
                : (selected?.name ?? (courses.length ? 'Escolher curso' : 'Cursos indisponíveis'))}
            </span>
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-muted" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150" />
        <CourseSearch
          courses={courses}
          selected={selected}
          onSelect={(course) => {
            onSelect(course);
            setOpen(false);
          }}
        />
      </Dialog.Portal>
    </Dialog.Root>
  );
}
