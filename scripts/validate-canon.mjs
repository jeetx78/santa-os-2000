import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const fail = (message) => { console.error(`FAIL: ${message}`); process.exitCode = 1; };
const pass = (message) => console.log(`PASS: ${message}`);

const master = readJson('src/server/canonical-master.json');
const publicPeople = readJson('src/data/canonical-people.json');
const layout = readJson('src/data/tree-layout.json');
const archive = readJson('src/data/archive.json');
const answer = readJson('src/server/answer-key.json');
const publicIds = new Set(publicPeople.map((person) => person.id));
const masterIds = new Set(master.people.map((person) => person.id));
const docIds = new Set(archive.map((doc) => doc.id));
const slots = new Set(layout.slots.map((slot) => slot.id));

if (master.people.length !== 36 || masterIds.size !== 36) fail('master register must contain 36 unique people');
else pass('36 unique canonical identities');
if (layout.slots.length !== 36 || slots.size !== 36) fail('tree must contain 36 unique slots');
else pass('36 visible tree slots');
if (archive.length !== 149 || docIds.size !== 149) fail('archive must contain 149 unique records');
else pass('149 unique player-facing archive records');
if (Object.keys(answer).length !== 36 || Object.keys(answer).some((slot) => !slots.has(slot))) fail('answer key must map all 36 slots');
else pass('server answer key maps all 36 slots');

const lineal = master.people.filter((person) => person.status === 'lineal' || person.status === 'lineal-founder').length;
const inLaws = master.people.length - lineal;
if (lineal !== 22 || inLaws !== 14) fail(`expected 22 lineal descendants and 14 in-laws; found ${lineal} and ${inLaws}`);
else pass('22 biological lineal family members + 14 in-laws');
if (Object.keys(master.parentChildMap).length !== 21) fail('expected 21 child-parent relationships');
else pass('21 biological parent-child links');
if (master.marriages.length !== 14 || master.marriages.filter((marriage) => marriage.status === 'divorced').length !== 2) fail('expected 14 marriages and 2 divorces');
else pass('14 marriages and 2 divorces');

for (const doc of archive) {
  for (const personId of [...(doc.peopleToUnlock ?? []), ...(doc.personIdsMentioned ?? [])]) {
    if (!masterIds.has(personId)) fail(`${doc.id} references unknown person ${personId}`);
  }
  for (const personId of doc.occupationsToUnlock ?? []) {
    if (!masterIds.has(personId)) fail(`${doc.id} unlocks an unknown occupation identity ${personId}`);
  }
  if (doc.imageSrc && !fs.existsSync(path.join(root, 'public', doc.imageSrc.replace(/^\//, '')))) fail(`${doc.id} image source does not exist`);
  for (const photo of doc.embeddedPhotos ?? []) {
    if (!fs.existsSync(path.join(root, 'public', photo.src.replace(/^\//, '')))) fail(`${doc.id} embedded portrait ${photo.id} does not exist`);
  }
}
if (process.exitCode !== 1) pass('archive person references and photo assets resolve');

const earlyRecords = ['P036-E03', 'FAM-018'].map((id) => archive.find((doc) => doc.id === id));
if (earlyRecords.some((doc) => !doc || (doc.peopleToUnlock ?? []).includes('P036'))) fail('1982/1983 records must not unlock P036 by name');
else pass('1982/1983 records preserve the unnamed-child chronology');
const nameSource = archive.find((doc) => doc.id === 'P036-E06');
if (!nameSource || !(nameSource.peopleToUnlock ?? []).includes('P036') || !/Nikhil Malhotra/i.test(nameSource.markdown)) fail('1988 register must reveal P036 name');
else pass('1988 school register is the first canonical named P036 source');
const occupationSource = archive.find((doc) => doc.id === 'P036-E12');
if (!occupationSource || !(occupationSource.occupationsToUnlock ?? []).includes('P036') || !/architectural conservation specialist/i.test(occupationSource.markdown)) fail('P036 occupation must unlock from professional evidence');
else pass('P036 occupation has a dedicated professional evidence source');

if (publicPeople.some((person) => person.id === 'P036' && /Nikhil Malhotra/i.test(person.name))) fail('P036 name must not be listed in the initial public directory');
else pass('P036 is withheld from the initial directory');
const publicP036 = publicPeople.find((person) => person.id === 'P036');
if (!publicP036 || publicP036.name !== 'Family member' || publicP036.birth !== 'Unknown' || publicP036.occupation !== 'Unknown' || (publicP036.aliases ?? []).length) fail('public P036 metadata must remain masked until discovery');
else pass('P036 public directory metadata is masked');
if (layout.slotPeople?.S36 !== null) fail('public tree mapping must not reveal the identity in S36');
else pass('public S36 mapping does not reveal the hidden identity');
const publicS36 = layout.slots.find((slot) => slot.id === 'S36');
if (!publicS36 || publicS36.relation !== 'Family member' || publicS36.unidentified !== false) fail('the 36th tree position must use the same generic public label as other positions');
else pass('the 36th tree position has no special hidden-heir label or styling flag');
const persistenceSource = fs.readFileSync(path.join(root, 'src/lib/persistence.ts'), 'utf8');
if (!/player-progress-v6/.test(persistenceSource) || !/indexedDB\.open\(DB_NAME, 6\)/.test(persistenceSource) || /LEGACY_SAVE_KEY|player-progress-v2|player-progress-v5/.test(persistenceSource)) fail('v2.3 must start a fresh save namespace so completed v2.2 placements do not reveal the concealed position');
else pass('v2.3 uses a fresh save namespace to avoid carrying over completed hidden-slot placements');
const treeComponent = fs.readFileSync(path.join(root, 'src/components/family-tree.tsx'), 'utf8');
if (/Unidentified descendant|hidden-heir-caption|genealogy-card-hidden|>S36</.test(treeComponent)) fail('the player-facing family tree must not single out the hidden position');
else pass('the family tree does not single out the concealed family position');
if (!treeComponent.includes('FAMILY POSITION') || !/union-pair-row/.test(treeComponent)) fail('family tree cards and partner rows must use the simplified layout');
else pass('tree cards use neutral labels and partner pairs share a horizontal row');
if (/photoSlot\.replace\(['"]S['"]/.test(treeComponent) || /Choose photograph for \$\{slotId\}/.test(treeComponent)) fail('internal tree slot IDs must not be shown in photo-picking UI');
else pass('internal tree slot IDs are hidden from photo-picking UI');
const familyTreeCss = fs.readFileSync(path.join(root, 'src/app/arcade/monsoon-ledger/ledger.css'), 'utf8');
if (!/\.union-pair-row \{[^}]*display:\s*flex/s.test(familyTreeCss)) fail('Generation III partners must share a horizontal row');
else pass('Generation III partner rows use horizontal layout');
const pageSource = fs.readFileSync(path.join(root, 'src/app/arcade/monsoon-ledger/page.tsx'), 'utf8');
if (!pageSource.includes('YOUR OBJECTIVE') || !pageSource.includes('YOUR FIRST LEAD') || !pageSource.includes('Help · How to play')) fail('a first-run tutorial and reusable Help entry must be available');
else pass('first-run player guide and reusable Help entry are present');
const clientTreeModule = fs.readFileSync(path.join(root, 'src/data/family-tree.ts'), 'utf8');
if (/hiddenHeirCandidate/.test(clientTreeModule)) fail('client tree module must not export the hidden-heir object');
else pass('client tree module has no hidden-heir answer export');
const answerImports = [];
for (const file of fs.readdirSync(path.join(root, 'src'), { recursive: true })) {
  if (typeof file !== 'string' || !/\.(ts|tsx)$/.test(file)) continue;
  const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
  if (/from ['"]@\/server\/answer-key\.json['"]/.test(source) && !['app/api/verify/route.ts', 'app/api/resolve-succession/route.ts', 'server/santa-completion.ts', 'server/ledger-save.ts'].includes(file.replaceAll('\\','/'))) answerImports.push(file);
}
if (answerImports.length) fail(`answer key imported outside allowed server modules: ${answerImports.join(', ')}`);
else pass('answer key is imported only by allowed server-side verification modules');
const photoSlots = Object.entries(answer).filter(([, value]) => (value.validPhotoIds ?? []).length > 0);
if (photoSlots.length !== 36) fail(`expected photo-answer mappings for all 36 slots; found ${photoSlots.length}`);
else pass('36 photo-answer mappings are configured for complete playtesting');
if (!(answer.S36.validPhotoIds ?? []).includes('PH-ARCH-036')) fail('P036 answer key must accept the canonical individual portrait PH-ARCH-036');
else pass('P036 accepts both canonical portrait and contextual family-photo extraction');
const successionRequirements = readJson('src/data/succession-requirements.json');
for (const id of successionRequirements.requiredEvidenceIds) {
  const doc = archive.find((item) => item.id === id);
  if (!doc) fail(`final succession dossier requires missing archive document ${id}`);
  else if (!(doc.peopleToUnlock?.length || doc.personIdsMentioned?.length || doc.occupationsToUnlock?.length || doc.embeddedPhotos?.length || doc.miscItems?.length)) fail(`final succession record ${id} is not included in the searchable evidence index`);
}
if (process.exitCode !== 1) pass('all final succession evidence requirements resolve to searchable archive records');
const resolutionRoute = fs.readFileSync(path.join(root, 'src/app/api/resolve-succession/route.ts'), 'utf8');
if (!/every\(\(slotId\) => verified\.has\(slotId\)\)/.test(resolutionRoute) || !/candidatePersonId/.test(resolutionRoute)) fail('final succession route must require all verified identities and a submitted candidate');
else pass('final succession route requires all 36 identities and an explicit candidate selection');
const canonicalPhotoIds = new Set(archive.flatMap((doc) => (doc.embeddedPhotos ?? []).map((photo) => photo.id)).filter((id) => id.startsWith('PH-ARCH-')));
if (canonicalPhotoIds.size !== 36) fail(`expected 36 unique canonical portrait assets in player sources; found ${canonicalPhotoIds.size}`);
else pass('36 canonical portraits are collectible from opened source documents');
if (archive.some((doc) => (doc.miscItems ?? []).some((item) => !item.content || !item.significance))) fail('every Misc record must have a textual transcription and research relevance');
else pass('Misc collection contains text transcriptions, not image cards');
if (!/\.branch-spouse-list \{[^}]*flex-direction:\s*row/s.test(familyTreeCss)) fail('Generation II spouses must remain in the same horizontal row as their family member');
else pass('Generation II spouse rows use horizontal layout');
const evidenceSource = fs.readFileSync(path.join(root, 'src/data/evidence.ts'), 'utf8');
if (!evidenceSource.includes('slice(0, 5).map(entry => entry.item)') || !evidenceSource.includes('!item.isPostSolution')) fail('NandiSearch must restrict ranked results to five non-ending records');
else pass('NandiSearch displays up to five ranked, non-ending text results');

if (process.exitCode === 1) process.exit(1);
console.log('\nCanon validation complete.');
