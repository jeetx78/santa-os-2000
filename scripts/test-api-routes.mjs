import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); }
catch { ts = require(path.resolve(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'typescript')); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const answerKey = JSON.parse(fs.readFileSync(path.join(root, 'src/server/answer-key.json'), 'utf8'));
const requirements = JSON.parse(fs.readFileSync(path.join(root, 'src/data/succession-requirements.json'), 'utf8'));
const assert = (condition, message) => {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
};

function loadRoute(relativePath, aliases) {
  const filename = path.join(root, relativePath);
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const loaded = new Module(filename);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => Object.hasOwn(aliases, id) ? aliases[id] : originalRequire(id);
  loaded._compile(compiled, filename);
  return loaded.exports;
}

const verifyRoute = loadRoute('src/app/api/verify/route.ts', { '@/server/answer-key.json': answerKey });
const resolveRoute = loadRoute('src/app/api/resolve-succession/route.ts', {
  '@/server/answer-key.json': answerKey,
  '@/data/succession-requirements.json': requirements
});
const placements = Object.fromEntries(Object.entries(answerKey).map(([slotId, answer]) => [slotId, {
  personId: answer.personId,
  occupation: answer.occupation,
  portraitId: answer.validPhotoIds[0]
}]));
const verifiedSlotIds = [];

for (let milestone = 1; milestone <= 12; milestone += 1) {
  const response = await verifyRoute.POST(new Request('http://local/api/verify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ placements, verifiedSlotIds })
  }));
  const body = await response.json();
  assert(response.status === 200 && body.milestoneUnlocked === true, `verification API unlocks milestone ${milestone}`);
  assert(Array.isArray(body.newlyVerifiedSlotIds) && body.newlyVerifiedSlotIds.length === 3, `verification API returns exactly three slots for milestone ${milestone}`);
  for (const id of body.newlyVerifiedSlotIds) assert(!verifiedSlotIds.includes(id), `milestone ${milestone} does not repeat an already locked slot`);
  verifiedSlotIds.push(...body.newlyVerifiedSlotIds);
}
assert(verifiedSlotIds.length === 36 && new Set(verifiedSlotIds).size === 36, 'verification API completes all 36 slots in twelve batches');

const notReady = await resolveRoute.POST(new Request('http://local/api/resolve-succession', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ candidatePersonId: 'P036', verifiedSlotIds: verifiedSlotIds.slice(0, 33), discoveredIds: requirements.requiredEvidenceIds })
}));
assert(notReady.status === 409 && (await notReady.json()).reason === 'family_incomplete', 'succession API blocks resolution before all 36 identities are verified');

const missingRecords = requirements.requiredEvidenceIds.slice(1);
const missing = await resolveRoute.POST(new Request('http://local/api/resolve-succession', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ candidatePersonId: 'P036', verifiedSlotIds, discoveredIds: missingRecords })
}));
assert(missing.status === 409 && (await missing.json()).reason === 'evidence_incomplete', 'succession API requires every designated source record to be opened');

const wrongCandidate = await resolveRoute.POST(new Request('http://local/api/resolve-succession', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ candidatePersonId: 'P003', verifiedSlotIds, discoveredIds: requirements.requiredEvidenceIds })
}));
assert(wrongCandidate.status === 200 && (await wrongCandidate.json()).resolved === false, 'succession API does not authenticate an incorrect candidate');

const finalResult = await resolveRoute.POST(new Request('http://local/api/resolve-succession', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ candidatePersonId: 'P036', verifiedSlotIds, discoveredIds: requirements.requiredEvidenceIds })
}));
const finalBody = await finalResult.json();
assert(finalResult.status === 200 && finalBody.resolved === true && finalBody.recordReference === 'VFT-SUCC-2026-01', 'succession API authenticates P036 after all conditions are met');

console.log('\nAll server-route playthrough tests passed.');
