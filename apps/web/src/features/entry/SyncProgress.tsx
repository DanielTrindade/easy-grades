import type { SyncStage } from '@easy-grades/core';
import { CircleCheck, Circle, LoaderCircle } from 'lucide-react';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';

const STEPS: { stage: 'login' | SyncStage; label: string }[] = [
  { stage: 'login', label: 'Entrar no e-Campus' },
  { stage: 'historico', label: 'Baixar o histórico' },
  { stage: 'notas', label: 'Ler notas e faltas do semestre' },
  { stage: 'montando', label: 'Montar o seu painel' },
];

interface SyncProgressProps {
  stage: 'login' | SyncStage;
  onCancel: () => void;
}

export function SyncProgress({ stage, onCancel }: SyncProgressProps) {
  const current = STEPS.findIndex((step) => step.stage === stage);
  return (
    <section aria-labelledby="sync-title" aria-live="polite" className="grid gap-4">
      <div className="grid gap-2">
        <h2 id="sync-title" className="heading-ink text-title2">
          Buscando seus dados no e-Campus
        </h2>
        <p className="text-subhead text-ink-muted">
          Leva uns 10 segundos. Ao terminar, o app sai do e-Campus e esquece a sua senha.
        </p>
      </div>
      <ListGroup>
        {STEPS.map((step, index) => {
          const state = index < current ? 'done' : index === current ? 'running' : 'waiting';
          return (
            <ListGroupRow key={step.stage} data-state={state} aria-current={state === 'running' ? 'step' : undefined}>
              {state === 'done' && <CircleCheck aria-hidden className="size-5 shrink-0 text-pen-ink" />}
              {state === 'running' && <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-pen-ink motion-reduce:animate-none" />}
              {state === 'waiting' && <Circle aria-hidden className="size-5 shrink-0 text-ink-muted" />}
              <span className={state === 'waiting' ? 'text-ink-muted' : undefined}>{step.label}</span>
            </ListGroupRow>
          );
        })}
      </ListGroup>
      <Button type="button" variant="ghost" size="lg" className="h-11 justify-self-center" onClick={onCancel}>
        Cancelar
      </Button>
    </section>
  );
}
