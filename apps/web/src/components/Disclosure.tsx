import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

export function Disclosure({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-2.5 text-subhead font-semibold outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-ink-muted transition-transform duration-150 ease-snap group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="disclosure-body pb-3">{children}</div>
    </details>
  );
}
