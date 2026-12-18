import peopleData from "./canonical-people.json";
import treeLayout from "./tree-layout.json";

export interface DirectoryPerson {
  id: string;
  name: string;
  birth: string;
  generation: 1 | 2 | 3 | 4;
  occupation: string;
  note: string;
  aliases: string[];
  hiddenUntilMention?: boolean;
}

export interface TreeSlot {
  id: string;
  generation: 1 | 2 | 3 | 4;
  relation: string;
  unidentified?: boolean;
}

export interface DescendantUnit {
  people: [string, string?];
  child?: string;
  label?: string;
}

export interface FamilyBranch {
  id: string;
  title: string;
  head: string;
  spouses: { id: string; label: string }[];
  unions: DescendantUnit[];
}

export const directoryPeople = peopleData as DirectoryPerson[];
export const treeSlots = treeLayout.slots as TreeSlot[];
export const slotPeople = treeLayout.slotPeople as Record<string, string | null>;
export const familyBranches = treeLayout.branches as FamilyBranch[];
// Occupation choices are canonical reference roles, available from the start.
// P036's occupation stays private until a source reveals the person.
export const occupationOptions = [...new Set(directoryPeople.filter((p) => p.id !== "P036" && p.occupation !== "Unknown").map((p) => p.occupation))].sort((a,b) => a.localeCompare(b));
export const peopleById = Object.fromEntries(directoryPeople.map((person) => [person.id, person]));
export const allSlotsById = Object.fromEntries(treeSlots.map((slot) => [slot.id, slot]));
