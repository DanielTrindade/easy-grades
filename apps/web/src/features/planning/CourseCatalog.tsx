import { Check, CornerDownRight, Lock, Plus, Search } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ChipGroup } from '@/components/ChipGroup';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { formatHours, pluralize, toTitleCase } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  CATALOG_FILTERS,
  filterCatalog,
  formatMissing,
  type CatalogFilter,
  type CatalogItem,
} from './planning-catalog';

const CATEGORY_NAMES = { obrigatoria: 'Obrigatória', eletiva: 'Eletiva', extensao: 'Extensão' } as const;

interface CourseCatalogProps {
  term: string | null;
  items: readonly CatalogItem[];
  /** Codes suggested for next term ("Sugeridas"). */
  suggested: ReadonlySet<string>;
  /** Codes already chosen for next term. */
  selected: ReadonlySet<string>;
  countInProgress: boolean;
  onCountInProgressChange: (value: boolean) => void;
  onToggle: (item: CatalogItem) => void;
}

function CatalogRow({ item, added, onToggle }: { item: CatalogItem; added: boolean; onToggle: () => void }) {
  const blocked = item.missing.length > 0;
  const name = toTitleCase(item.name);
  return (
    <ListGroupRow className="items-start gap-3 py-4">
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="text-callout leading-snug font-semibold text-pretty wrap-anywhere">{name}</p>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-footnote text-ink-muted tabular-nums">
          <span className="code-label">{item.code}</span>
          <span>
            {pluralize(item.credits, 'crédito', 'créditos')} · {formatHours(item.hours)}
          </span>
          <span>
            {CATEGORY_NAMES[item.category]}
            {item.idealPeriod !== null && <>, período ideal {item.idealPeriod}</>}
          </span>
        </p>
        <p
          className="flex items-center gap-1 text-footnote text-ink-muted data-[unlocks=true]:font-medium data-[unlocks=true]:text-pen-ink"
          data-unlocks={item.unlocks > 0}
        >
          {item.unlocks > 0 && <CornerDownRight aria-hidden className="size-3.5 shrink-0" />}
          {item.reason}
        </p>
        {blocked && (
          <p className="flex items-start gap-1.5 text-sm text-ink">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
            <span>Falta: {formatMissing(item.missing)}</span>
          </p>
        )}
      </div>
      <Button
        type="button"
        variant={added ? 'ghost' : 'outline'}
        aria-pressed={added}
        aria-label={added ? `Remover ${name} do semestre` : `Adicionar ${name} ao semestre`}
        className={cn(
          'size-11 shrink-0 px-0 sm:w-32 sm:px-2 md:h-9 md:pointer-coarse:h-11',
          added &&
            'bg-pen-tint text-pen-ink hover:bg-pen-tint/80 hover:text-pen-ink dark:hover:bg-pen-tint/80',
        )}
        disabled={blocked && !added}
        onClick={onToggle}
      >
        <span aria-hidden className="relative grid size-4 shrink-0 place-items-center">
          <Plus
            className={cn(
              'col-start-1 row-start-1 transition-[opacity,scale] duration-150 ease-snap motion-reduce:transition-none',
              added ? 'scale-90 opacity-0' : 'opacity-100',
            )}
          />
          <Check
            className={cn(
              'col-start-1 row-start-1 transition-[opacity,scale] duration-150 ease-snap motion-reduce:transition-none',
              added ? 'opacity-100' : 'scale-90 opacity-0',
            )}
          />
        </span>
        <span className="max-sm:sr-only">{added ? 'No semestre' : 'Adicionar'}</span>
      </Button>
    </ListGroupRow>
  );
}

export function CourseCatalog({
  term,
  items,
  suggested,
  selected,
  countInProgress,
  onCountInProgressChange,
  onToggle,
}: CourseCatalogProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<CatalogFilter>('sugeridas');
  const [query, setQuery] = useState('');
  const visible = useMemo(
    () => filterCatalog(items, { filter, query, suggested, selected }),
    [items, filter, query, suggested, selected],
  );
  // Each chip shows how many courses it holds, ignoring the search, so the counts describe the whole catalog.
  const counts = useMemo(
    () =>
      new Map(
        CATALOG_FILTERS.map((f) => [
          f.value,
          filterCatalog(items, { filter: f.value, query: '', suggested, selected }).length,
        ]),
      ),
    [items, suggested, selected],
  );

  return (
    <section aria-label="Próximo semestre" className="grid min-w-0 content-start gap-4">
      <div className="grid gap-1">
        <h2 className="flex flex-wrap items-baseline gap-x-3 text-title2">
          Próximo semestre
          {term && <span className="text-headline text-ink-muted tabular-nums">{term}</span>}
        </h2>
        <p className="text-subhead text-pretty text-ink-muted">
          Escolha as disciplinas e ajuste as notas em “Meu semestre”.
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="busca-disciplinas" className="sr-only">
          Buscar por código ou nome
        </Label>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            ref={searchRef}
            id="busca-disciplinas"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por código ou nome"
            className="h-11 border-transparent bg-surface pl-10 caret-pen dark:bg-surface"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <Switch
            id="contar-em-curso"
            checked={countInProgress}
            onCheckedChange={onCountInProgressChange}
            className="max-md:after:-inset-y-3.5"
          />
          <Label htmlFor="contar-em-curso" className="min-h-9 font-normal text-ink max-md:min-h-11">
            Supor aprovação no que está em curso
          </Label>
        </div>
      </div>

      <ChipGroup<CatalogFilter>
        label="Filtrar disciplinas"
        items={CATALOG_FILTERS.map((f) => {
          const count = counts.get(f.value) ?? 0;
          return {
            value: f.value,
            // The visible label and count are hidden from the name; the screen-reader text reads "Eletivas, 97" once.
            content: (
              <>
                <span aria-hidden>{f.label}</span>
                <span aria-hidden className="tabular-nums opacity-70">
                  {count}
                </span>
                <span className="sr-only">
                  {f.label}, {count}
                </span>
              </>
            ),
          };
        })}
        value={filter}
        onValueChange={setFilter}
      />

      {visible.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-group bg-surface px-5 py-7 text-center">
          <p role="status" className="text-callout font-semibold">
            {query.trim() ? 'Nenhum resultado neste filtro' : 'Nenhuma disciplina neste filtro'}
          </p>
          {query.trim() ? (
            <Button
              type="button"
              variant="secondary"
              className="h-11"
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              Limpar busca
            </Button>
          ) : (
            <p className="text-subhead text-ink-muted">
              {items.length
                ? 'Escolha outro filtro para ver mais disciplinas.'
                : 'Não há disciplinas pendentes no catálogo.'}
            </p>
          )}
        </div>
      ) : (
        <ListGroup>
          {visible.map((item) => (
            <CatalogRow
              key={item.code}
              item={item}
              added={selected.has(item.code)}
              onToggle={() => onToggle(item)}
            />
          ))}
        </ListGroup>
      )}
    </section>
  );
}
