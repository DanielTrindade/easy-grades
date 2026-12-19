import { ERROR_MESSAGES, type ParseResponse } from '@easy-grades/core';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PwaUpdatePrompt } from '@/components/PwaUpdatePrompt';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { applyRefresh, type LastSync } from '@/features/entry/apply-refresh';
import { EntryScreen } from '@/features/entry/EntryScreen';
import { LandingPage } from '@/features/entry/LandingPage';
import { ENROLLMENT_PREVIEW_HASH, EnrollmentPreview } from '@/features/planning/EnrollmentPreview';
import { UploadScreen } from '@/features/upload/UploadScreen';
import type { SyncOutcome } from '@/features/entry/use-ecampus-sync';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
import { clearAaccActivities } from '@/lib/aacc-storage';
import { clearPlan } from '@/features/planning/plan-storage';
import { clearSemesterStorage } from '@/features/semester/semester-storage';
import { PRIVACY_CONTACT } from '@/lib/contact';
import { PRIVACY_HASH, usePageHash } from '@/lib/use-hash-view';
import { clearDataset, loadDataset, markRevealed, saveDataset, setPersistence, type Dataset } from '@/lib/storage';

// Charts and the dashboard load only after there is data to show; the upload screen stays light.
const Dashboard = lazy(() => import('@/components/Dashboard').then((m) => ({ default: m.Dashboard })));

type AppState =
  | { status: 'loading' }
  | { status: 'upload'; previous: Dataset | null }
  | { status: 'ready'; dataset: Dataset };

function EntryRoute({ hash, ...props }: ComponentProps<typeof EntryScreen> & { hash: string }) {
  if (props.onCancel || hash === '#/entrar') return <EntryScreen {...props} />;
  if (hash === '#/historico') {
    return (
      <UploadScreen
        onParsed={props.onPdf}
        onEcampus={() => {
          window.location.hash = '/entrar';
        }}
      />
    );
  }
  return <LandingPage />;
}

export default function App() {
  const [state, setState] = useState<AppState>({ status: 'loading' });
  const hash = usePageHash();
  const privacyReturn = useRef('');
  const [lastSync, setLastSync] = useState<LastSync | null>(null);

  useEffect(() => {
    if (hash !== PRIVACY_HASH) privacyReturn.current = hash;
  }, [hash]);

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

  async function handleSynced({ result, profileCourse }: SyncOutcome, ephemeral: boolean) {
    if (!result.curriculum) return;
    setPersistence(!ephemeral);
    const data = { curriculum: result.curriculum, transcript: result.transcript, semester: result.semester };
    const dataset = await saveDataset(data, { source: 'ecampus', profileCourse, previous });
    window.location.hash = data.semester ? '/semestre' : '/visao-geral';
    setState({ status: 'ready', dataset });
  }

  async function handleRefreshed(outcome: SyncOutcome) {
    if (state.status !== 'ready') return;
    const applied = await applyRefresh(state.dataset, outcome);
    if (!applied) {
      toast.error(ERROR_MESSAGES.CURRICULUM_NOT_FOUND);
      return;
    }
    setState({ status: 'ready', dataset: applied.dataset });
    setLastSync(applied.lastSync);
    for (const notice of applied.notices) toast(notice);
  }

  async function handleClear() {
    // Registered activities and the saved plan are per browser too, so "Limpar dados" removes them with the dataset.
    await Promise.all([clearDataset(), clearAaccActivities(), clearPlan(), clearSemesterStorage()]);
    setLastSync(null);
    window.location.hash = '/entrar';
    setState({ status: 'upload', previous: null });
  }

  function handleRevealed() {
    void markRevealed();
    setState((s) => (s.status === 'ready' ? { status: 'ready', dataset: { ...s.dataset, revealed: true } } : s));
  }

  if (import.meta.env.DEV && hash === ENROLLMENT_PREVIEW_HASH) {
    return <EnrollmentPreview />;
  }

  if (hash === PRIVACY_HASH) {
    return (
      <PrivacyPage
        contact={PRIVACY_CONTACT}
        onBack={() => {
          window.location.hash = privacyReturn.current;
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
        <EntryRoute
          hash={hash}
          onReady={handleSynced}
          onPdf={handleParsed}
          onCancel={previous ? () => setState({ status: 'ready', dataset: previous }) : undefined}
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
