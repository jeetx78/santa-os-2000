import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const answerKey = JSON.parse(fs.readFileSync(path.join(root, 'src/server/answer-key.json'), 'utf8'));
const slotIds = Object.keys(answerKey);
const assert = (condition, message) => {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
};

function evaluate(placements, alreadyVerified) {
  const verified = new Set(alreadyVerified);
  const pendingCorrect = [];
  for (const [slotId, answer] of Object.entries(answerKey)) {
    if (verified.has(slotId)) continue;
    const placement = placements[slotId];
    if (!placement) continue;
    const valid = placement.personId === answer.personId
      && placement.occupation === answer.occupation
      && typeof placement.portraitId === 'string'
      && answer.validPhotoIds.includes(placement.portraitId);
    if (valid) pendingCorrect.push(slotId);
  }
  if (pendingCorrect.length < 3) return { milestoneUnlocked: false, newlyVerifiedSlotIds: [] };
  return { milestoneUnlocked: true, newlyVerifiedSlotIds: pendingCorrect.slice(0, 3) };
}

const fullPlacements = Object.fromEntries(Object.entries(answerKey).map(([slotId, answer]) => [slotId, {
  personId: answer.personId,
  occupation: answer.occupation,
  portraitId: answer.validPhotoIds[0]
}]));

// The first two complete identities must reveal nothing; the third reveals exactly a triplet.
const firstTwo = evaluate(Object.fromEntries(slotIds.slice(0, 2).map((id) => [id, fullPlacements[id]])), []);
assert(!firstTwo.milestoneUnlocked && firstTwo.newlyVerifiedSlotIds.length === 0, 'no partial feedback for the first two correct identities');
const firstThree = evaluate(Object.fromEntries(slotIds.slice(0, 3).map((id) => [id, fullPlacements[id]])), []);
assert(firstThree.milestoneUnlocked && firstThree.newlyVerifiedSlotIds.length === 3, 'third correct identity reveals exactly three verified positions');

let verified = [];
for (let milestone = 1; milestone <= 12; milestone += 1) {
  const result = evaluate(fullPlacements, verified);
  assert(result.milestoneUnlocked, `milestone ${milestone} unlocks`);
  assert(result.newlyVerifiedSlotIds.length === 3, `milestone ${milestone} verifies exactly three identities`);
  const unique = new Set([...verified, ...result.newlyVerifiedSlotIds]);
  assert(unique.size === verified.length + 3, `milestone ${milestone} does not re-verify a locked position`);
  verified = [...unique];
}
assert(verified.length === 36, 'all twelve milestones complete exactly 36 positions');
assert(new Set(verified).size === 36, 'all 36 verified slot IDs are unique');
assert(answerKey.S36.validPhotoIds.includes('PH-ARCH-036'), 'P036 individual archival portrait is a valid answer');
assert(answerKey.S36.validPhotoIds.includes('PH-VF-0907-CHILD'), 'P036 extracted family photograph remains a valid alternate');
console.log('\nAll milestone simulation tests passed.');
