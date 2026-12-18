import type { EnadeRecord, OfficialComponents } from '@easy-grades/core';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { EnadeSection } from './EnadeSection';
import { IntegrationTable } from './IntegrationTable';

function Disclosure({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <details className="group border-hairline not-first:border-t">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2.5 pr-4 text-callout outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 font-medium">{title}</span>
        {meta && <span className="text-footnote text-ink-muted">{meta}</span>}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-snap group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="disclosure-body pr-4 pb-4">{children}</div>
    </details>
  );
}

interface ReferenceGroupProps {
  components: OfficialComponents | null;
  enade: EnadeRecord[];
}

export function ReferenceGroup({ components, enade }: ReferenceGroupProps) {
  return (
    <section aria-labelledby="referencia" className="grid gap-1.5">
      <h2 id="referencia" className="px-4 font-sans text-footnote font-semibold tracking-normal font-stretch-normal text-ink">
        Referência
      </h2>
      <div className="rounded-group bg-surface pl-4">
        {components !== null && (
          <Disclosure title="Tabela oficial de integralização">
            <IntegrationTable components={components} embedded />
          </Disclosure>
        )}
        <Disclosure title="ENADE">
          <EnadeSection records={enade} embedded />
        </Disclosure>
      </div>
    </section>
  );
}
