import answerKey from "@/server/answer-key.json";

export const runtime = "nodejs";

type SubmittedPlacement = { personId?: unknown; portraitId?: unknown; occupation?: unknown };

export async function POST(request: Request) {
  try {
    const body = await request.json() as { placements?: Record<string, SubmittedPlacement>; verifiedSlotIds?: string[] };
    const placements = body?.placements && typeof body.placements === "object" ? body.placements : {};
    const alreadyVerified = new Set(Array.isArray(body.verifiedSlotIds) ? body.verifiedSlotIds.filter((v) => typeof v === "string") : []);
    const slots = Object.entries(answerKey as Record<string, { personId: string; occupation: string; validPhotoIds: string[] }>);
    const pendingCorrect: string[] = [];

    for (const [slotId, answer] of slots) {
      if (alreadyVerified.has(slotId)) continue;
      const placement = placements[slotId];
      if (!placement || typeof placement !== "object") continue;
      const valid = placement.personId === answer.personId
        && placement.occupation === answer.occupation
        && typeof placement.portraitId === "string"
        && answer.validPhotoIds.includes(placement.portraitId);
      if (valid) pendingCorrect.push(slotId);
    }

    // No slot-level or partial correctness is returned. A batch is disclosed only when three complete identities are correct.
    if (pendingCorrect.length < 3) {
      return Response.json({ milestoneUnlocked: false }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    const newlyVerifiedSlotIds = pendingCorrect.slice(0, 3);
    return Response.json({ milestoneUnlocked: true, newlyVerifiedSlotIds }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Invalid verification request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
