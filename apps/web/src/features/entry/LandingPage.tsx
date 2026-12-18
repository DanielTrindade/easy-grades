import { ArrowRight, FileText } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button } from '@/components/ui/button';
import { PRIVACY_HASH } from '@/lib/use-hash-view';

const views = [
  { value: 'course', content: 'Curso' },
  { value: 'term', content: 'Semestre' },
  { value: 'plan', content: 'Planejar' },
] as const;

const subjects = [
  { name: 'Banco de Dados', grade: '8,5', absences: 2 },
  { name: 'Redes de Computadores', grade: '7,0', absences: 4 },
  { name: 'Engenharia de Software', grade: '9,0', absences: 0 },
  { name: 'Sistemas Operacionais', grade: '8,0', absences: 2 },
];

function CoursePreview({ planned }: { planned: boolean }) {
  const completed = planned ? 28 : 24;
  return (
    <>
      <div>
        <h2 className="font-heading text-[clamp(1.6rem,3vw,2.75rem)] leading-[1.12] font-semibold tracking-[-0.035em] text-balance">
          {planned
            ? 'Se passar nas quatro, faltam 12 disciplinas.'
            : 'Você já concluiu 24 das 40 disciplinas.'}
        </h2>
        <p className="mt-3 max-w-[40ch] text-ink-muted">
          {planned
            ? 'Com quatro por semestre, você pode terminar as disciplinas em mais três semestres.'
            : 'Neste semestre, você está cursando mais quatro. Depois delas, ainda faltam 12.'}
        </p>
      </div>
      <div aria-hidden="true" className="grid grid-cols-10 gap-[clamp(4px,0.6vw,9px)]">
        {Array.from({ length: 40 }, (_, index) => (
          <span
            key={index}
            className={`aspect-square rounded-[24%] transition-colors duration-200 motion-reduce:transition-none ${
              index < completed ? 'bg-pen' : index < 28 ? 'border-2 border-pen' : 'bg-ink/10'
            }`}
          />
        ))}
      </div>
    </>
  );
}

function TermPreview() {
  return (
    <>
      <div>
        <h2 className="font-heading text-[clamp(1.6rem,3vw,2.75rem)] leading-[1.12] font-semibold tracking-[-0.035em] text-balance">
          Como estão as quatro disciplinas em curso?
        </h2>
        <p className="mt-3 max-w-[40ch] text-ink-muted">
          Ao atualizar pelo e-Campus, você vê as notas e faltas que os professores lançaram.
        </p>
      </div>
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="text-ink-muted">
          <tr>
            <th>Disciplina</th>
            <th className="pl-2 text-right whitespace-nowrap">Nota 1</th>
            <th className="pl-3 text-right">Faltas</th>
          </tr>
        </thead>
        <tbody>
          {subjects.map(({ name, grade, absences }) => (
            <tr key={name} className="border-t border-ink/10">
              <td className="py-2 pr-2">{name}</td>
              <td className="text-right font-semibold text-pen-ink">{grade}</td>
              <td className="pl-3 text-right">{absences}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Preview() {
  const [view, setView] = useState<(typeof views)[number]['value']>('course');
  return (
    <section
      id="exemplo"
      aria-label="Exemplo de acompanhamento"
      className="mx-auto w-full max-w-5xl rounded-[2rem] bg-surface p-5 sm:p-9 lg:px-14 lg:py-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-muted">Engenharia de Software · Exemplo</p>
        <SegmentedControl
          label="Explorar exemplo"
          items={views}
          value={view}
          onValueChange={setView}
          className="w-full sm:w-[19rem] [&_button]:min-h-11 [&_button]:px-1"
        />
      </div>
      <div
        aria-live="polite"
        className="mt-6 grid items-center gap-6 md:min-h-48 md:grid-cols-2 md:gap-14 lg:gap-24"
      >
        {view === 'term' ? <TermPreview /> : <CoursePreview planned={view === 'plan'} />}
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-[5vw]">
      <header className="flex items-center justify-between py-4 sm:py-6">
        <BrandMark size={32} />
        <nav className="flex items-center gap-6 text-sm font-medium">
          <a className="hidden min-h-11 items-center hover:underline sm:flex" href="#exemplo">
            Ver exemplo
          </a>
          <Button asChild className="h-11 rounded-xl px-5">
            <a href="#/entrar">
              Entrar <ArrowRight aria-hidden />
            </a>
          </Button>
        </nav>
      </header>
      <main>
        <div className="mx-auto py-[clamp(2.5rem,6svh,5rem)] text-center">
          <h1 className="font-heading text-[clamp(1.75rem,8.8vw,5rem)] leading-[1.06] font-[560] tracking-[-0.055em]">
            Seu curso na UFAM,
            <br />
            <span className="text-pen-ink">semestre a semestre.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-[46ch] text-base leading-relaxed text-balance text-ink-muted sm:text-xl">
            Confira notas e faltas, acompanhe seu CR e veja o que falta para se formar.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
            <Button asChild variant="accent" className="h-12 px-6 text-base">
              <a href="#/entrar">Entrar com o e-Campus</a>
            </Button>
            <Button asChild variant="ghost" className="h-12 px-5 text-base">
              <a href="#/historico">
                <FileText aria-hidden /> Usar histórico em PDF
              </a>
            </Button>
          </div>
        </div>
        <Preview />
      </main>
      <footer className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 py-8 text-sm text-ink-muted">
        <p>Com o PDF, você acompanha o curso sem senha. Para ver as notas e faltas atuais, use o e-Campus.</p>
        <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={PRIVACY_HASH}>
          Privacidade
        </a>
      </footer>
    </div>
  );
}
