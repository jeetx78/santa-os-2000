import { arcadeScope } from "./santa-arcade-client";
import type { IDBPDatabase, PlayerSave } from "./types";

const DB_NAME = "monsoon-ledger-research";
const STORE_NAME = "saves";
const saveKey = () => "player-progress-v6-"+arcadeScope();

const emptySave = (): PlayerSave => ({
  discoveredIds: [], recentIds: [], searchHistory: [], collectedPhotoIds: [], collectedTextIds: [], collectedTextItems: [], collectedMiscIds: [],
  unlockedPersonIds: [], unlockedOccupationIds: [], unlockedPersonNames: {}, unlockedOccupationValues: {}, verifiedSlotIds: [], successionResolved: false, notesText: "", placements: {}
});

function openDatabase(): Promise<IDBPDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, 6);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result as unknown as IDBPDatabase);
    request.onerror = () => reject(request.error ?? new Error("Could not open save database"));
  });
}

function normalizeSave(value?: Partial<PlayerSave> | null): PlayerSave {
  return {
    discoveredIds: Array.isArray(value?.discoveredIds) ? value.discoveredIds : [],
    recentIds: Array.isArray(value?.recentIds) ? value.recentIds : [],
    searchHistory: Array.isArray(value?.searchHistory) ? value.searchHistory : [],
    collectedPhotoIds: Array.isArray(value?.collectedPhotoIds) ? value.collectedPhotoIds : [],
    collectedTextIds: Array.isArray(value?.collectedTextIds) ? value.collectedTextIds : [],
    collectedTextItems: Array.isArray(value?.collectedTextItems) ? value.collectedTextItems : [],
    collectedMiscIds: Array.isArray(value?.collectedMiscIds) ? value.collectedMiscIds : [],
    unlockedPersonIds: Array.isArray(value?.unlockedPersonIds) ? value.unlockedPersonIds : [],
    unlockedOccupationIds: Array.isArray(value?.unlockedOccupationIds) ? value.unlockedOccupationIds : [],
    unlockedPersonNames: value?.unlockedPersonNames && typeof value.unlockedPersonNames === "object" ? value.unlockedPersonNames : {},
    unlockedOccupationValues: value?.unlockedOccupationValues && typeof value.unlockedOccupationValues === "object" ? value.unlockedOccupationValues : {},
    verifiedSlotIds: Array.isArray(value?.verifiedSlotIds) ? value.verifiedSlotIds : [],
    successionResolved: value?.successionResolved === true,
    notesText: typeof value?.notesText === "string" ? value.notesText : "",
    placements: value?.placements && typeof value.placements === "object" ? value.placements : {}
  };
}

export async function loadPlayerSave(): Promise<PlayerSave> {
  const SAVE_KEY = saveKey();
  try {
    const db = await openDatabase();
    const value = await new Promise<Partial<PlayerSave> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(SAVE_KEY);
      request.onsuccess = () => {
        resolve(request.result as Partial<PlayerSave> | undefined);
      };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
    return normalizeSave(value);
  } catch {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      return normalizeSave(raw ? JSON.parse(raw) as Partial<PlayerSave> : undefined);
    } catch { return emptySave(); }
  }
}

export async function savePlayerSave(save: PlayerSave): Promise<void> {
  const SAVE_KEY = saveKey();
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(save, SAVE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    });
  } catch {
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage may be unavailable */ }
  }
}
