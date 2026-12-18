import { useSyncExternalStore } from 'react';

export const VIEWS = ['semestre', 'visao-geral', 'fluxograma', 'disciplinas', 'planejamento'] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_LABELS: Record<View, string> = {
  semestre: 'Semestre',
  'visao-geral': 'Visão geral',
  fluxograma: 'Fluxograma',
  disciplinas: 'Disciplinas',
  planejamento: 'Planejamento',
};

/** The phone tab bar has no room for "Planejamento" next to four other labels. */
export const TAB_LABELS: Record<View, string> = { ...VIEW_LABELS, planejamento: 'Planejar' };

export function viewFromHash(hash: string, fallback: View = 'visao-geral'): View {
  const name = hash.replace(/^#\/?/, '');
  return (VIEWS as readonly string[]).includes(name) ? (name as View) : fallback;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export const PRIVACY_HASH = '#/privacidade';

function entryRoute() {
  switch (window.location.hash) {
    case PRIVACY_HASH:
      return 'privacy';
    case '#/entrar':
      return 'login';
    case '#/historico':
      return 'pdf';
    default:
      return 'landing';
  }
}

export function useEntryRoute() {
  return useSyncExternalStore(subscribe, entryRoute, () => 'landing' as const);
}

/** Current dashboard view, driven by `#/<view>` links so back/forward work. */
export function useHashView(fallback: View = 'visao-geral'): View {
  return useSyncExternalStore(
    subscribe,
    () => viewFromHash(window.location.hash, fallback),
    () => fallback,
  );
}
