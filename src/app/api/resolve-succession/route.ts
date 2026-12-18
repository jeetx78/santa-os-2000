import answerKey from "@/server/answer-key.json";
import requirements from "@/data/succession-requirements.json";

export const runtime = "nodejs";

const expectedSlotIds = Object.keys(answerKey as Record<string, unknown>);

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      candidatePersonId?: unknown;
      verifiedSlotIds?: unknown;
      discoveredIds?: unknown;
    };

    const verified = new Set(Array.isArray(body.verifiedSlotIds)
      ? body.verifiedSlotIds.filter((value): value is string => typeof value === "string")
      : []);
    const discovered = new Set(Array.isArray(body.discoveredIds)
      ? body.discoveredIds.filter((value): value is string => typeof value === "string")
      : []);

    const allVerified = expectedSlotIds.every((slotId) => verified.has(slotId));
    if (!allVerified) {
      return Response.json({ resolved: false, reason: "family_incomplete" }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const missingEvidenceIds = requirements.requiredEvidenceIds.filter((id) => !discovered.has(id));
    if (missingEvidenceIds.length) {
      return Response.json({ resolved: false, reason: "evidence_incomplete", missingEvidenceIds }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const intendedSuccessorId = (answerKey as Record<string, { personId: string }>).S36.personId;
    if (typeof body.candidatePersonId !== "string" || body.candidatePersonId !== intendedSuccessorId) {
      return Response.json({ resolved: false, reason: "not_authenticated" }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    return Response.json({ resolved: true, recordReference: "VFT-SUCC-2026-01" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Invalid succession verification request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
