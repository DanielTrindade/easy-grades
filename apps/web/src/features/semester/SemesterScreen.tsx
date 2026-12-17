import { courseHours, nowItems, type Change, type Curriculum, type PlannedEvaluation, type Semester, type SemesterCourse } from '@easy-grades/core';
import { Gauge } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/Card';
import { ListGroup } from '@/components/ListGroup';
import { pluralize } from '@/lib/format';
import { CourseDetailSheet } from './CourseDetailSheet';
import { CourseRow } from './CourseRow';
import { NowCard } from './NowCard';
import { courseOutlook, riskRank } from './projection-copy';
import { withTitledNames } from './titled-names';
import type { CountedApprovals } from './use-counted-approvals';
import { clearUnseen, loadTermPlanned, loadUnseen, savePlanned, termKey } from './semester-storage';

const PERIOD_LABELS: Record<Semester['period'], string> = {
  '1': '1',
  '2': '2',
  ferias1: 'férias 1',
  ferias2: 'férias 2',
  especial: 'especial',
};

interface SemesterScreenProps {
  semester: Semester | null;
  curriculum: Curriculum;
  changes: readonly Change[];
  /** The data came from the e-Campus, so a missing term is the e-Campus's answer, not a missing sign-in. */
  signedIn?: boolean;
  counting: Counting;
}

export type Counting = Pick<CountedApprovals, 'counted' | 'applied' | 'setCounted'>;

export function SemesterScreen({ semester, curriculum, changes, signedIn = false, counting }: SemesterScreenProps) {
  if (!semester) {
    return (
      <Card className="grid justify-items-start gap-2 p-5">
        <Gauge aria-hidden className="size-6 text-pen-ink" />
        <p className="text-body">
          {signedIn
            ? 'O e-Campus não trouxe notas e faltas de um período em curso. Use Atualizar para tentar de novo.'
            : 'Entre com o e-Campus para ver notas e faltas do semestre.'}
        </p>
      </Card>
    );
  }
  if (semester.courses.length === 0) {
    return (
      <Card className="p-5">
        <p className="text-body">Nenhuma disciplina neste período.</p>
      </Card>
    );
  }
  return <SemesterBoard rawSemester={semester} curriculum={curriculum} changes={changes} counting={counting} />;
}

interface SemesterBoardProps {
  rawSemester: Semester;
  curriculum: Curriculum;
  changes: readonly Change[];
  counting: Counting;
}

function SemesterBoard({ rawSemester, curriculum, changes, counting }: SemesterBoardProps) {
  const semester = useMemo(() => withTitledNames(rawSemester), [rawSemester]);
  const term = termKey(semester);
  const [planned, setPlanned] = useState<Record<string, PlannedEvaluation[]>>({});
  const [unseen, setUnseen] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    void loadTermPlanned(term).then((stored) => {
      if (active) setPlanned(stored);
    });
    return () => {
      active = false;
    };
  }, [term]);

  // The marks show on this visit only: once the student has seen them, the next visit starts clean.
  useEffect(() => {
    let active = true;
    void loadUnseen().then(async (codes) => {
      if (!active || codes.length === 0) return;
      setUnseen(new Set(codes));
      await clearUnseen();
    });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    const described = semester.courses.map((course) => {
      const hours = courseHours(curriculum, course.code);
      const { presence, grade } = courseOutlook(course, hours, planned[course.code] ?? []);
      return { course, hours, presence, grade, rank: Math.max(riskRank(presence.tone), riskRank(grade.tone)) };
    });
    return {
      open: described.filter((row) => !row.course.posted).sort((a, b) => b.rank - a.rank),
      closed: described.filter((row) => row.course.posted),
    };
  }, [semester, curriculum, planned]);

  const now = useMemo(() => nowItems(semester, curriculum, changes), [semester, curriculum, changes]);
  const selectedRow = [...rows.open, ...rows.closed].find((row) => row.course.code === selected);

  function openCourse(code: string, opener: HTMLElement) {
    openerRef.current = opener;
    setSelected(code);
    setSheetOpen(true);
  }

  function changePlanned(course: SemesterCourse, items: PlannedEvaluation[]) {
    setPlanned((current) => ({ ...current, [course.code]: items }));
    void savePlanned(term, course, items);
  }

  const termLabel = `${semester.year}/${PERIOD_LABELS[semester.period]}`;
  const renderRow = (row: (typeof rows.open)[number]) => (
    <CourseRow
      key={row.course.code}
      course={row.course}
      presence={row.presence}
      grade={row.grade}
      unseen={unseen.has(row.course.code)}
      counted={counting.applied.has(row.course.code)}
      onOpen={(opener) => openCourse(row.course.code, opener)}
    />
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <NowCard items={now} />
      {rows.open.length > 0 && (
        <ListGroup heading="Em curso" meta={`${termLabel} · ${pluralize(rows.open.length, 'disciplina', 'disciplinas')}`}>
          {rows.open.map(renderRow)}
        </ListGroup>
      )}
      {rows.closed.length > 0 && (
        <ListGroup heading="Encerradas" meta="já no histórico">
          {rows.closed.map(renderRow)}
        </ListGroup>
      )}
      {selectedRow && (
        <CourseDetailSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          course={selectedRow.course}
          hours={selectedRow.hours}
          planned={planned[selectedRow.course.code] ?? []}
          onPlannedChange={changePlanned}
          counting={{
            counted: counting.counted.has(selectedRow.course.code),
            applied: counting.applied.has(selectedRow.course.code),
            onCount: (on) => counting.setCounted(selectedRow.course.code, on),
          }}
          returnFocusRef={openerRef}
        />
      )}
    </div>
  );
}
