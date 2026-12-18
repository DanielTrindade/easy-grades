import type { EnadeRecord, OfficialComponents } from '@easy-grades/core';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { EnadeSection } from './EnadeSection';
import { IntegrationTable } from './IntegrationTable';

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ListGroupRow className="block py-0">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2.5 text-callout outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 font-medium">{title}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-snap group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="disclosure-body pb-4">{children}</div>
      </details>
    </ListGroupRow>
  );
}

interface ReferenceGroupProps {
  components: OfficialComponents | null;
  enade: EnadeRecord[];
}

export function ReferenceGroup({ components, enade }: ReferenceGroupProps) {
  return (
    <ListGroup heading="Referência">
      {components !== null && (
        <Disclosure title="Tabela oficial de integralização">
          <IntegrationTable components={components} embedded />
        </Disclosure>
      )}
      <Disclosure title="ENADE">
        <EnadeSection records={enade} embedded />
      </Disclosure>
    </ListGroup>
  );
}
