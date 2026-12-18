export type PlacementField = "personId" | "portraitId" | "occupation";
export interface Placement {
  personId: string | null;
  portraitId: string | null;
  occupation: string | null;
}
export type TreePlacements = Record<string, Placement>;

export interface CollectedTextItem {
  id: string;
  text: string;
  sourceId: string;
  sourceTitle: string;
}

export interface IDBPDatabase {
  transaction(storeNames: string, mode?: "readonly" | "readwrite"): any;
  close(): void;
}

export interface PlayerSave {
  discoveredIds: string[];
  recentIds: string[];
  searchHistory: string[];
  collectedPhotoIds: string[];
  collectedTextIds: string[];
  collectedTextItems: CollectedTextItem[];
  collectedMiscIds: string[];
  unlockedPersonIds: string[];
  unlockedOccupationIds: string[];
  unlockedPersonNames: Record<string, string>;
  unlockedOccupationValues: Record<string, string>;
  verifiedSlotIds: string[];
  successionResolved: boolean;
  notesText: string;
  placements: TreePlacements;
}
