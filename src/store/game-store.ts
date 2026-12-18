import { create } from "zustand";
import type { PlacementField, TreePlacements, PlayerSave, CollectedTextItem } from "@/lib/types";

interface GameState extends PlayerSave {
  hydrated: boolean;
  markOpened: (id: string) => void;
  unlockFromDocument: (personIds: string[], occupationIds: string[], personNames?: Record<string, string>, occupationValues?: Record<string, string>) => void;
  recordSearch: (query: string) => void;
  collectPhoto: (id: string) => void;
  collectText: (id: string) => void;
  collectTextItem: (item: CollectedTextItem) => void;
  collectMisc: (id: string) => void;
  setNotesText: (value: string) => void;
  setPlacement: (slotId: string, field: PlacementField, value: string | null) => void;
  clearPlacement: (slotId: string, field?: PlacementField) => void;
  clearPlacements: () => void;
  addVerifiedSlots: (slotIds: string[]) => void;
  setSuccessionResolved: (value: boolean) => void;
  setSave: (save: Partial<PlayerSave>) => void;
  setHydrated: (value: boolean) => void;
  reset: () => void;
}

const emptyPlacement = () => ({ personId: null, portraitId: null, occupation: null });
const emptySave = (): PlayerSave => ({
  discoveredIds: [], recentIds: [], searchHistory: [], collectedPhotoIds: [], collectedTextIds: [], collectedTextItems: [], collectedMiscIds: [],
  unlockedPersonIds: [], unlockedOccupationIds: [], unlockedPersonNames: {}, unlockedOccupationValues: {}, verifiedSlotIds: [], successionResolved: false, notesText: "", placements: {}
});

export const useGameStore = create<GameState>((set) => ({
  ...emptySave(),
  hydrated: false,
  markOpened: (id) => set((state) => ({
    discoveredIds: state.discoveredIds.includes(id) ? state.discoveredIds : [...state.discoveredIds, id],
    recentIds: [id, ...state.recentIds.filter((recent) => recent !== id)].slice(0, 16)
  })),
  unlockFromDocument: (personIds, occupationIds, personNames = {}, occupationValues = {}) => set((state) => ({
    unlockedPersonIds: [...new Set([...state.unlockedPersonIds, ...personIds])],
    unlockedOccupationIds: [...new Set([...state.unlockedOccupationIds, ...occupationIds])],
    unlockedPersonNames: { ...state.unlockedPersonNames, ...personNames },
    unlockedOccupationValues: { ...state.unlockedOccupationValues, ...occupationValues }
  })),
  recordSearch: (query) => set((state) => ({ searchHistory: [query, ...state.searchHistory.filter((entry) => entry.toLowerCase() !== query.toLowerCase())].slice(0, 25) })),
  collectPhoto: (id) => set((state) => ({ collectedPhotoIds: state.collectedPhotoIds.includes(id) ? state.collectedPhotoIds : [...state.collectedPhotoIds, id] })),
  collectText: (id) => set((state) => ({ collectedTextIds: state.collectedTextIds.includes(id) ? state.collectedTextIds : [...state.collectedTextIds, id] })),
  collectTextItem: (item) => set((state) => ({
    collectedTextIds: state.collectedTextIds.includes(item.id) ? state.collectedTextIds : [...state.collectedTextIds, item.id],
    collectedTextItems: state.collectedTextItems.some((saved) => saved.id === item.id) ? state.collectedTextItems : [...state.collectedTextItems, item]
  })),
  collectMisc: (id) => set((state) => ({ collectedMiscIds: state.collectedMiscIds.includes(id) ? state.collectedMiscIds : [...state.collectedMiscIds, id] })),
  setNotesText: (value) => set({ notesText: value }),
  setPlacement: (slotId, field, value) => set((state) => {
    if (state.verifiedSlotIds.includes(slotId)) return state;
    const placements: TreePlacements = { ...state.placements };
    // A person and a portrait can each be used only once; occupations can repeat.
    if (value && (field === "personId" || field === "portraitId")) {
      const lockedUse = Object.entries(placements).some(([otherSlotId, placement]) =>
        otherSlotId !== slotId && state.verifiedSlotIds.includes(otherSlotId) && placement[field] === value
      );
      if (lockedUse) return state;
      for (const [otherSlotId, placement] of Object.entries(placements)) {
        if (otherSlotId !== slotId && placement[field] === value && !state.verifiedSlotIds.includes(otherSlotId)) {
          placements[otherSlotId] = { ...emptyPlacement(), ...placement, [field]: null };
        }
      }
    }
    placements[slotId] = { ...emptyPlacement(), ...placements[slotId], [field]: value };
    return { placements };
  }),
  clearPlacement: (slotId, field) => set((state) => {
    if (state.verifiedSlotIds.includes(slotId)) return state;
    const placements = { ...state.placements };
    if (!placements[slotId]) return state;
    if (field) placements[slotId] = { ...placements[slotId], [field]: null };
    else delete placements[slotId];
    return { placements };
  }),
  clearPlacements: () => set((state) => ({ placements: Object.fromEntries(Object.entries(state.placements).filter(([slot]) => state.verifiedSlotIds.includes(slot))) })),
  addVerifiedSlots: (slotIds) => set((state) => ({ verifiedSlotIds: [...new Set([...state.verifiedSlotIds, ...slotIds])] })),
  setSuccessionResolved: (value) => set({ successionResolved: value }),
  setSave: (save) => set((state) => ({ ...state, ...save })),
  setHydrated: (value) => set({ hydrated: value }),
  reset: () => set({ ...emptySave() })
}));
