import type { ProfileOption } from '@easy-grades/core';
import { useState, type FormEvent } from 'react';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';

interface ProfileChoiceProps {
  options: ProfileOption[];
  onChoose: (courseCode: string) => void;
  onCancel: () => void;
}

export function ProfileChoice({ options, onChoose, onCancel }: ProfileChoiceProps) {
  const [chosen, setChosen] = useState(options[0]?.courseCode ?? '');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (chosen) onChoose(chosen);
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <fieldset className="grid gap-4">
        <legend className="grid gap-2">
          <span className="heading-ink block text-title2">Qual curso você quer acompanhar?</span>
          <span className="block text-subhead text-ink-muted">
            O seu CPF tem mais de um vínculo ativo. O app lembra a escolha nas próximas atualizações.
          </span>
        </legend>
        <ListGroup>
          {options.map((option) => (
            <ListGroupRow key={option.courseCode} className="p-0 pr-0">
              <label className="flex min-h-14 flex-1 cursor-pointer items-center gap-3 py-2.5 pr-4">
                <input
                  type="radio"
                  name="perfil"
                  value={option.courseCode}
                  checked={chosen === option.courseCode}
                  onChange={() => setChosen(option.courseCode)}
                  className="size-5 shrink-0 appearance-none rounded-full border border-field bg-surface transition-[border-color,border-width] duration-150 ease-snap outline-none checked:border-[6px] checked:border-pen focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none forced-colors:appearance-auto"
                />
                <span className="grid min-w-0 gap-0.5 wrap-anywhere">
                  <span className="text-headline">{option.courseName}</span>
                  <span className="code-label text-footnote text-ink-muted">{option.courseCode}</span>
                </span>
              </label>
            </ListGroupRow>
          ))}
        </ListGroup>
      </fieldset>
      <Button type="submit" variant="accent" size="lg" className="h-12 w-full" disabled={!chosen}>
        <span className="text-headline">Continuar</span>
      </Button>
      <Button type="button" variant="ghost" size="lg" className="h-11 justify-self-center" onClick={onCancel}>
        Cancelar
      </Button>
    </form>
  );
}
