import {demoExpansion, starterDemo} from './wardrobe';

const expansionId = 'expanded-demo-2026-11-11';

export function withExpandedDemo(state) {
  // Skip the historical expansion for new profiles, including after they are emptied.
  if (!state) return {items: starterDemo, favorites: [], demoPacks: [expansionId]};
  if (state.demoPacks?.includes(expansionId)) return state;
  const existing = new Set(state.items.map(item => item.id));
  return {
    ...state,
    items: [...state.items, ...demoExpansion.filter(item => !existing.has(item.id))],
    demoPacks: [...(state.demoPacks || []), expansionId],
  };
}
