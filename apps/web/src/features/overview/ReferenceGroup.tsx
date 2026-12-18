import type { EnadeRecord, OfficialComponents } from '@easy-grades/core';
import { Disclosure } from '@/components/Disclosure';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { EnadeSection } from './EnadeSection';
import { IntegrationTable } from './IntegrationTable';

interface ReferenceGroupProps {
  components: OfficialComponents | null;
  enade: EnadeRecord[];
}

export function ReferenceGroup({ components, enade }: ReferenceGroupProps) {
  return (
    <ListGroup heading="Referência">
      {components !== null && (
        <ListGroupRow className="block py-0">
          <Disclosure title="Tabela oficial de integralização">
            <IntegrationTable components={components} embedded />
          </Disclosure>
        </ListGroupRow>
      )}
      <ListGroupRow className="block py-0">
        <Disclosure title="ENADE">
          <EnadeSection records={enade} embedded />
        </Disclosure>
      </ListGroupRow>
    </ListGroup>
  );
}
