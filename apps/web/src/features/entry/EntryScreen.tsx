import type { ParseResponse, SyncResult } from '@easy-grades/core';
import { CalendarDays, FileText, Gauge, LayoutDashboard } from 'lucide-react';
import { useRef, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { Card } from '@/components/Card';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';
import { UploadScreen } from '@/features/upload/UploadScreen';
import { useOnline } from '@/lib/use-online';
import { CurriculumFallback } from './CurriculumFallback';
import { EcampusLoginForm, type LoginInput } from './EcampusLoginForm';
import { ProfileChoice } from './ProfileChoice';
import { SyncProgress } from './SyncProgress';
import { syncError, useEcampusSync } from './use-ecampus-sync';

export interface ReadyMeta {
  profileCourse: string | null;
  ephemeral: boolean;
}

interface EntryScreenProps {
  onReady: (result: SyncResult, meta: ReadyMeta) => void | Promise<void>;
  onPdf: (data: ParseResponse) => Promise<void>;
  onCancel?: () => void;
}

const FEATURES = [
  { icon: Gauge, title: 'Faltas e notas do semestre', detail: 'quanto ainda pode faltar e quanto precisa tirar' },
  { icon: LayoutDashboard, title: 'Progresso, CR e formatura', detail: 'a partir do histórico e da matriz publicada' },
  { icon: CalendarDays, title: 'Planejar o próximo semestre', detail: 'o que destrava o quê, e o CR projetado' },
];

export function EntryScreen({ onReady, onPdf, onCancel }: EntryScreenProps) {
  const [mode, setMode] = useState<'ecampus' | 'pdf'>('ecampus');
  const ephemeral = useRef(false);
  const [lastCpf, setLastCpf] = useState('');
  const online = useOnline();
  const { state, start, choose, cancel } = useEcampusSync(null, {
    onDone: (result, profileCourse) => {
      if (result.curriculum) void onReady(result, { profileCourse, ephemeral: ephemeral.current });
    },
  });

  if (mode === 'pdf') return <UploadScreen onParsed={onPdf} onCancel={onCancel} onEcampus={() => setMode('ecampus')} />;

  function handleLogin(input: LoginInput) {
    ephemeral.current = input.ephemeral;
    setLastCpf(input.cpf);
    start({ cpf: input.cpf, senha: input.senha });
  }

  let panel;
  if (state.kind === 'syncing') {
    panel = <SyncProgress stage={state.stage} onCancel={cancel} />;
  } else if (state.kind === 'choose') {
    panel = <ProfileChoice options={state.options} onChoose={choose} onCancel={cancel} />;
  } else if (state.kind === 'done' && !state.result.curriculum) {
    const { result, profileCourse } = state;
    panel = (
      <CurriculumFallback
        transcript={result.transcript}
        onCancel={cancel}
        onPaired={(curriculum) =>
          void onReady({ ...result, curriculum, curriculumError: undefined }, { profileCourse, ephemeral: ephemeral.current })
        }
      />
    );
  } else {
    panel = (
      <>
        <Card className="p-5">
          <EcampusLoginForm
            variant="entry"
            busy={state.kind === 'done'}
            online={online}
            error={syncError(state)}
            defaultCpf={lastCpf}
            onSubmit={handleLogin}
          />
        </Card>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="ghost" size="lg" className="h-11" onClick={() => setMode('pdf')}>
            <FileText aria-hidden data-icon="inline-start" className="size-5" />
            Prefiro enviar o PDF do histórico
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" size="lg" className="h-11" onClick={onCancel}>
              Voltar ao painel
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl content-center gap-10 px-4 py-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <section className="grid-paper">
        <BrandMark size={56} className="flex-col items-start gap-3" />
        <h1 className="mt-6 max-w-[18ch] text-large-title">Veja onde você está no curso e o que cabe no próximo semestre.</h1>
        <p className="mt-4 max-w-[60ch] text-ink-muted">
          Entre com o seu login do e-Campus. O app traz o histórico e as notas e faltas do semestre, e guarda tudo só neste
          aparelho.
        </p>
        <ListGroup className="mt-8 hidden max-w-[34rem] lg:block">
          {FEATURES.map(({ icon: Icon, title, detail }) => (
            <ListGroupRow key={title}>
              <Icon aria-hidden className="size-5 shrink-0 text-pen-ink" />
              <span className="grid">
                <span className="text-subhead font-semibold">{title}</span>
                <span className="text-footnote text-ink-muted">{detail}</span>
              </span>
            </ListGroupRow>
          ))}
        </ListGroup>
      </section>
      <div className="grid content-start gap-4">{panel}</div>
    </main>
  );
}
