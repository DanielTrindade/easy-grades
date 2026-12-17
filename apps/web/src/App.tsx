import { ERROR_MESSAGES, type Change, type ParseResponse, type SyncResult } from '@easy-grades/core';
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PwaUpdatePrompt } from '@/components/PwaUpdatePrompt';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { EntryScreen, type ReadyMeta } from '@/features/entry/EntryScreen';
import { mergeRefresh } from '@/features/entry/merge-refresh';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
import { clearAaccActivities } from '@/lib/aacc-storage';
import { clearPlan } from '@/features/planning/plan-storage';
import { clearSemesterStorage, loadUnseen, reconcilePlanned, saveUnseen } from '@/features/semester/semester-storage';
import { PRIVACY_CONTACT } from '@/lib/contact';
import { formatShortDate } from '@/lib/format';
import { usePrivacyRoute } from '@/lib/use-hash-view';
import { clearDataset, loadDataset, markRevealed, saveDataset, setPersistence, type Dataset } from '@/lib/storage';

// Charts and the dashboard load only after there is data to show; the upload screen stays light.
const Dashboard = lazy(() => import('@/components/Dashboard').then((m) => ({ default: m.Dashboard })));

type AppState =
  | { status: 'loading' }
  | { status: 'upload'; previous: Dataset | null }
  | { status: 'ready'; dataset: Dataset };

export default function App() {
  const [state, setState] = useState<AppState>({ status: 'loading' });
  const privacy = usePrivacyRoute();
  const [lastSync, setLastSync] = useState<{ since: string; changes: Change[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadDataset().then((dataset) => {
      if (!cancelled) setState(dataset ? { status: 'ready', dataset } : { status: 'upload', previous: null });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const previous = state.status === 'upload' ? state.previous : null;

  async function handleParsed(data: ParseResponse) {
    setPersistence(true);
    const dataset = await saveDataset({ ...data, semester: null }, { source: 'pdf', profileCourse: null, previous });
    window.location.hash = '/visao-geral';
    setState({ status: 'ready', dataset });
  }

  async function handleSynced(result: SyncResult, { profileCourse, ephemeral }: ReadyMeta) {
    if (!result.curriculum) return;
    setPersistence(!ephemeral);
    const data = { curriculum: result.curriculum, transcript: result.transcript, semester: result.semester };
    const dataset = await saveDataset(data, { source: 'ecampus', profileCourse, previous });
    window.location.hash = data.semester ? '/semestre' : '/visao-geral';
    setState({ status: 'ready', dataset });
  }

  async function handleRefreshed(result: SyncResult, profileCourse: string | null) {
    if (state.status !== 'ready') return;
    const before = state.dataset;
    const merged = mergeRefresh(before.data, result);
    if (!merged) {
      toast.error(ERROR_MESSAGES.CURRICULUM_NOT_FOUND);
      return;
    }
    const { data, changes, semesterKept } = merged;
    const dataset = await saveDataset(data, { source: 'ecampus', profileCourse, previous: before });
    if (changes.length > 0) {
      const unseen = new Set([...(await loadUnseen()), ...changes.map((change) => change.courseCode)]);
      await saveUnseen([...unseen].slice(0, 30));
    }
    const retired = data.semester ? await reconcilePlanned(data.semester) : [];
    setState({ status: 'ready', dataset });
    setLastSync({ since: before.savedAt, changes });
    if (semesterKept) toast(`Não deu para ler as notas e faltas agora. As de ${formatShortDate(before.savedAt)} continuam aqui.`);
    else if (changes.length === 0) toast(`Tudo em dia desde ${formatShortDate(before.savedAt)}.`);
    const retiredCodes = new Set(retired);
    const names = data.semester?.courses.filter((course) => retiredCodes.has(course.code)).map((course) => course.name) ?? [];
    if (names.length > 0) toast(`O e-Campus cadastrou novas avaliações em ${names.join(', ')}; suas previsões foram removidas.`);
  }

  async function handleClear() {
    // Registered activities and the saved plan are per browser too, so "Limpar dados" removes them with the dataset.
    await Promise.all([clearDataset(), clearAaccActivities(), clearPlan(), clearSemesterStorage()]);
    setLastSync(null);
    setState({ status: 'upload', previous: null });
  }

  function handleRevealed() {
    void markRevealed();
    setState((s) => (s.status === 'ready' ? { status: 'ready', dataset: { ...s.dataset, revealed: true } } : s));
  }

  if (privacy) {
    return (
      <PrivacyPage
        contact={PRIVACY_CONTACT}
        onBack={() => {
          window.location.hash = '';
        }}
      />
    );
  }

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      {state.status === 'loading' && (
        <div aria-busy="true" className="min-h-dvh">
          <span className="sr-only">Carregando…</span>
        </div>
      )}
      {state.status === 'upload' && (
        <EntryScreen
          onReady={handleSynced}
          onPdf={handleParsed}
          onCancel={state.previous ? () => setState({ status: 'ready', dataset: state.previous! }) : undefined}
        />
      )}
      {state.status === 'ready' && (
        <ErrorBoundary onReset={clearDataset}>
          <Suspense
            fallback={
              <div aria-busy="true" className="min-h-dvh">
                <span className="sr-only">Carregando…</span>
              </div>
            }
          >
            <Dashboard
              dataset={state.dataset}
              onRevealed={handleRevealed}
              onNewUpload={() => setState({ status: 'upload', previous: state.dataset })}
              onClear={handleClear}
              onResetDataset={clearDataset}
              onRefreshed={handleRefreshed}
              lastSync={lastSync}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      <PwaUpdatePrompt />
      {/* The bottom clearance comes from --bottom-chrome in index.css; these replace the component's own colors. */}
      <Toaster
        position="bottom-right"
        style={
          {
            '--normal-bg': 'var(--glass-tint)',
            '--normal-text': 'var(--ink)',
            '--normal-border': 'var(--glass-edge)',
            '--border-radius': '1.5rem',
          } as CSSProperties
        }
      />
    </TooltipProvider>
  );
}
