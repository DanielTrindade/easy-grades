import { Plus, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AACC_MAX_ITEMS,
  AACC_TYPE_LABELS,
  AACC_TYPES,
  AaccInputSchema,
  type AaccActivity,
  type AaccInput,
  type AaccType,
} from '@/lib/aacc-storage';
import { formatHours } from '@/lib/format';

interface AaccCardProps {
  /** Hours already on the official transcript in the AACC category. */
  officialHours: number;
  requiredHours: number;
  /** Registered hours that count toward the progress, capped at what the category requires. */
  countedHours: number;
  activities: AaccActivity[];
  loading: boolean;
  onAdd: (input: AaccInput) => void;
  onRemove: (id: string) => void;
  embedded?: boolean;
}

// In a sheet the title already names it, so the card and its heading go.
function AaccFrame({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  if (embedded) return <div className="grid min-w-0 gap-5">{children}</div>;
  return (
    <section aria-labelledby="atividades-complementares" className="grid min-w-0 scroll-mt-20 gap-2 rounded-card bg-surface p-5 md:scroll-mt-24">
      <h2 id="atividades-complementares" className="text-title3">
        Atividades complementares
      </h2>
      <div className="grid min-w-0 gap-6">{children}</div>
    </section>
  );
}

type FieldErrors = Partial<Record<'description' | 'hours', string>>;

/** Complementary activities the student has done but the coordination has not posted yet. */
export function AaccCard({
  officialHours,
  requiredHours,
  countedHours,
  activities,
  loading,
  onAdd,
  onRemove,
  embedded = false,
}: AaccCardProps) {
  const [description, setDescription] = useState('');
  const [hours, setHours] = useState('');
  const [type, setType] = useState<AaccType>('ensino');
  const [errors, setErrors] = useState<FieldErrors>({});
  const descriptionId = useId();
  const hoursId = useId();
  const typeId = useId();
  const descriptionRef = useRef<HTMLInputElement>(null);
  const hoursRef = useRef<HTMLInputElement>(null);

  const registeredHours = activities.reduce((sum, activity) => sum + activity.hours, 0);
  const full = activities.length >= AACC_MAX_ITEMS;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = AaccInputSchema.safeParse({ description, hours: Number(hours), type });
    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if ((field === 'description' || field === 'hours') && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      (next.description ? descriptionRef : hoursRef).current?.focus();
      return;
    }
    onAdd(result.data);
    setDescription('');
    setHours('');
    setErrors({});
  }

  return (
    <AaccFrame embedded={embedded}>
      <p className="text-sm leading-relaxed text-ink-muted">
        Registre o que você já fez e ainda não aparece no histórico. Os registros ficam só neste navegador.
      </p>

      <div className="grid gap-2 text-sm">
        <dl className="grid grid-cols-[1.25fr_1fr] gap-3 rounded-group bg-ink/5 p-4 tabular-nums">
          <div>
            <dt className="text-ink-muted">No histórico</dt>
            <dd aria-label="Carga horária oficial" className="mt-1 font-medium">
              <span className="text-title3 font-semibold">{formatHours(officialHours)}</span>{' '}
              <span className="inline-block text-ink-muted">de {formatHours(requiredHours)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Pendentes</dt>
            <dd aria-live="polite" aria-label="Carga horária pendente" className="mt-1 text-title3 font-semibold text-pen-ink">
              {formatHours(registeredHours)}
            </dd>
          </div>
        </dl>
        {countedHours < registeredHours && (
          <p className="text-muted-foreground">
            {`Só ${formatHours(countedHours)} entram no progresso, até o total exigido na categoria.`}
          </p>
        )}
      </div>

      {officialHours > 0 && activities.length > 0 && (
        <p role="status" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {`O histórico já tem ${formatHours(officialHours)} lançadas. Confira se alguma atividade registrada aqui já foi lançada e remova-a para não contar duas vezes.`}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-4">
        <div className="col-span-2 grid gap-2">
          <Label htmlFor={descriptionId}>Descrição</Label>
          <Input
            id={descriptionId}
            ref={descriptionRef}
            placeholder="Ex. Monitoria de Cálculo"
            className="h-12 rounded-xl px-3.5 md:text-base"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              if (errors.description) setErrors({ hours: errors.hours });
            }}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? `${descriptionId}-erro` : undefined}
          />
          {errors.description && (
            <p id={`${descriptionId}-erro`} role="alert" className="text-sm text-danger">
              {errors.description}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor={hoursId}>Horas</Label>
          <Input
            id={hoursId}
            ref={hoursRef}
            placeholder="Ex. 30"
            className="h-12 rounded-xl px-3.5 tabular-nums [appearance:textfield] md:text-base [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            step={1}
            value={hours}
            onChange={(event) => {
              setHours(event.target.value);
              if (errors.hours) setErrors({ description: errors.description });
            }}
            aria-invalid={errors.hours ? true : undefined}
            aria-describedby={errors.hours ? `${hoursId}-erro` : undefined}
          />
          {errors.hours && (
            <p id={`${hoursId}-erro`} role="alert" className="text-sm text-danger">
              {errors.hours}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor={typeId}>Tipo</Label>
          <Select value={type} onValueChange={(value) => setType(value as AaccType)}>
            <SelectTrigger id={typeId} className="w-full rounded-xl px-3.5 text-base data-[size=default]:h-12">
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              collisionPadding={12}
              className="min-w-(--radix-select-trigger-width) rounded-group p-1"
            >
              {AACC_TYPES.map((option) => (
                <SelectItem key={option} value={option} className="min-h-11 rounded-xl pl-3 text-base">
                  {AACC_TYPE_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="col-span-2 mt-1">
          <Button type="submit" variant="accent" disabled={loading || full} className="h-12 w-full rounded-xl text-base">
            <Plus aria-hidden className="size-5" />
            Registrar atividade
          </Button>
          {full && (
            <p className="mt-2 text-sm text-muted-foreground">
              {`Você já registrou ${AACC_MAX_ITEMS} atividades. Remova alguma para registrar outra.`}
            </p>
          )}
        </div>
      </form>

      {activities.length === 0 ? (
        <p className="text-center text-sm text-ink-muted">Nenhuma atividade registrada ainda.</p>
      ) : (
        <ul aria-label="Atividades pendentes" className="min-w-0 divide-y divide-border">
          {activities.map((activity) => (
            <li key={activity.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="break-words font-medium">{activity.description}</p>
                <p className="text-sm text-muted-foreground">{AACC_TYPE_LABELS[activity.type]}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-medium tabular-nums">{formatHours(activity.hours)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-ink-muted hover:bg-danger/10 hover:text-danger"
                  aria-label={`Remover ${activity.description}`}
                  onClick={() => onRemove(activity.id)}
                >
                  <Trash2 aria-hidden className="size-[18px]" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AaccFrame>
  );
}
