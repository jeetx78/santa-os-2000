import answerKey from "@/server/answer-key.json";
import requirements from "@/data/succession-requirements.json";

export function validateLedgerSolution(body: any): boolean {
  const placements = body?.placements;
  if (!placements || typeof placements !== "object") return false;
  const slots = Object.entries(answerKey as Record<string, { personId: string; occupation: string; validPhotoIds: string[] }>);
  const complete = slots.every(([id, expected]) => {
    const p = placements[id];
    return p && p.personId === expected.personId && p.occupation === expected.occupation && expected.validPhotoIds.includes(p.portraitId);
  });
  const discovered = new Set(Array.isArray(body.discoveredIds) ? body.discoveredIds : []);
  return complete && requirements.requiredEvidenceIds.every(id => discovered.has(id)) && body.candidatePersonId === (answerKey as Record<string, {personId:string}>).S36.personId;
}
