import { Search, X } from 'lucide-react';
import type { ComponentProps, RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface SearchFieldProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'ref' | 'type'> {
  ref: RefObject<HTMLInputElement | null>;
  value: string;
  onValueChange: (value: string) => void;
}

export function SearchField({ ref, value, onValueChange, className, ...props }: SearchFieldProps) {
  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
      />
      <Input
        {...props}
        ref={ref}
        type="search"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn(
          'h-11 pr-11 pl-10 caret-pen md:pointer-coarse:text-base [&::-webkit-search-cancel-button]:appearance-none',
          className,
        )}
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Limpar busca"
          className="absolute top-1/2 right-0 size-11 -translate-y-1/2 text-ink-muted"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onValueChange('');
            ref.current?.focus();
          }}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
