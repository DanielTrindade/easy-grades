import { withEarlyApprovals } from '@easy-grades/core';
import { useEffect, useMemo, useState } from 'react';
import type { DatasetData } from '@/lib/storage';
import { loadCounted, saveCounted, termKey } from './semester-storage';

const NONE: ReadonlySet<string> = new Set();

export interface CountedApprovals {
  /** The dataset with the counted courses approved, which every screen reads. */
  data: DatasetData;
  counted: ReadonlySet<string>;
  setCounted: (code: string, counted: boolean) => void;
}

export function useCountedApprovals(raw: DatasetData): CountedApprovals {
  const term = raw.semester ? termKey(raw.semester) : null;
  const [stored, setStored] = useState<{ term: string; codes: ReadonlySet<string> } | null>(null);

  useEffect(() => {
    if (!term) return;
    let active = true;
    void loadCounted(term).then((codes) => {
      if (active) setStored({ term, codes: new Set(codes) });
    });
    return () => {
      active = false;
    };
  }, [term]);

  const counted = stored && stored.term === term ? stored.codes : NONE;
  const data = useMemo(() => applyCounted(raw, counted), [raw, counted]);

  function setCounted(code: string, on: boolean) {
    if (!term) return;
    const next = new Set(counted);
    if (on) next.add(code);
    else next.delete(code);
    setStored({ term, codes: next });
    void saveCounted(term, [...next]);
  }

  return { data, counted, setCounted };
}

function applyCounted(raw: DatasetData, counted: ReadonlySet<string>): DatasetData {
  if (!raw.semester || counted.size === 0) return raw;
  const transcript = withEarlyApprovals(raw.transcript, raw.semester, raw.curriculum, counted);
  return transcript === raw.transcript ? raw : { ...raw, transcript };
}
