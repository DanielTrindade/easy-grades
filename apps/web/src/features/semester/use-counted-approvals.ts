import { applyEarlyApprovals } from '@easy-grades/core';
import { useEffect, useMemo, useState } from 'react';
import type { DatasetData } from '@/lib/storage';
import { loadCounted, saveCounted, termKey } from './semester-storage';

const NONE: ReadonlySet<string> = new Set();

export interface CountedApprovals {
  data: DatasetData;
  /** What the student marked; `applied` is what the transcript actually counts right now. */
  counted: ReadonlySet<string>;
  applied: ReadonlySet<string>;
  setCounted: (code: string, counted: boolean) => void;
}

export function useCountedApprovals(raw: DatasetData): CountedApprovals {
  const term = raw.semester ? termKey(raw.semester) : null;
  const [stored, setStored] = useState<{ term: string; codes: ReadonlySet<string> } | null>(null);

  useEffect(() => {
    if (!term) return;
    let active = true;
    void loadCounted(term).then((codes) => {
      if (!active) return;
      // A toggle made while the stored marks were still loading wins over them.
      setStored((current) => (current?.term === term ? current : { term, codes: new Set(codes) }));
    });
    return () => {
      active = false;
    };
  }, [term]);

  const counted = stored && stored.term === term ? stored.codes : NONE;
  const posted = useMemo(() => new Set(raw.semester?.courses.filter((course) => course.posted).map((course) => course.code)), [raw.semester]);
  const live = useMemo(() => (posted.size === 0 ? counted : new Set([...counted].filter((code) => !posted.has(code)))), [counted, posted]);

  // Once the e-Campus posts a counted course, its mark has done its job and is dropped from the device.
  useEffect(() => {
    if (term && live !== counted) void saveCounted(term, [...live]);
  }, [term, live, counted]);

  const { data, applied } = useMemo(() => {
    if (!raw.semester || live.size === 0) return { data: raw, applied: NONE };
    const result = applyEarlyApprovals(raw.transcript, raw.semester, raw.curriculum, live);
    return { data: result.applied.size === 0 ? raw : { ...raw, transcript: result.transcript }, applied: result.applied };
  }, [raw, live]);

  function setCounted(code: string, on: boolean) {
    if (!term) return;
    const next = new Set(live);
    if (on) next.add(code);
    else next.delete(code);
    setStored({ term, codes: next });
    void saveCounted(term, [...next]);
  }

  return { data, counted: live, applied, setCounted };
}
