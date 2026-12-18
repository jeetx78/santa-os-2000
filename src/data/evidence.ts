import archiveData from "./archive.json";

export type Shelf = "newspapers" | "periodicals" | "documents" | "photographs" | "books" | "websites";
export type EvidenceType =
  | "newspaper_clipping" | "institutional_record" | "private_letter" | "financial_record" | "photograph"
  | "academic_publication" | "periodical_article" | "book" | "corporate_record" | "family_record"
  | "professional_record" | "website" | "archive_guide";

export interface EmbeddedPhoto {
  id: string;
  label: string;
  description: string;
  src: string;
  hotspot: { left: string; top: string; width: string; height: string };
}

export interface MiscArchiveItem {
  id: string;
  label: string;
  kind: string;
  date: string;
  reference: string;
  content: string;
  significance: string;
}

export interface MiscDiscoveryItem extends MiscArchiveItem {
  sourceId: string;
  sourceTitle: string;
}

export interface EvidenceDocument {
  id: string;
  fileName: string;
  sourcePath: string;
  title: string;
  publisher: string;
  date: string;
  dateLabel: string;
  type: EvidenceType;
  shelf: Shelf;
  categoryLabel: string;
  summary: string;
  markdown: string;
  searchTerms: string[];
  relatedEvidence: string[];
  reference: string;
  issue?: string | null;
  author?: string | null;
  note?: string;
  personIdsMentioned: string[];
  peopleToUnlock: string[];
  occupationsToUnlock: string[];
  imageSrc?: string | null;
  embeddedPhotos?: EmbeddedPhoto[];
  miscItems?: MiscArchiveItem[];
  isPostSolution?: boolean;
}

export const evidence = archiveData as EvidenceDocument[];
export const shelfLabels: Record<Shelf, string> = {
  newspapers: "Newspapers", periodicals: "Periodicals", documents: "Documents",
  photographs: "Photographs", books: "Books", websites: "Websites"
};

export function getEvidenceById(id: string) {
  return evidence.find((item) => item.id === id);
}

const STOP_WORDS = new Set(["a","an","and","are","as","at","be","by","for","from","in","is","of","on","or","the","to","was","were","who","with","about","what","where","when","how","find","show","tell","me"]);
const QUERY_GROUPS: Record<string, string[]> = {
  spouse: ["spouse", "wife", "husband", "marriage", "married"],
  birth: ["birth", "born", "maternity", "register"],
  occupation: ["occupation", "job", "profession", "professional", "appointed"],
  president: ["president", "presidency", "appointment"],
  divorce: ["divorce", "divorced", "decree"],
  parent: ["parent", "mother", "father", "maternal", "paternal"],
  photograph: ["photograph", "photo", "picture", "portrait", "image"]
};
const GROUP_BY_TERM = Object.fromEntries(Object.entries(QUERY_GROUPS).flatMap(([group, terms]) => terms.map((term) => [term, group]))) as Record<string, string>;

function normalize(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function queryTerms(query: string) {
  const raw = normalize(query).split(" ").filter((token) => token && !STOP_WORDS.has(token));
  const base = [...new Set(raw.map((token) => GROUP_BY_TERM[token] ?? token))].sort();
  const expanded = new Set(base);
  for (const token of raw) expanded.add(token);
  for (const group of base) for (const term of QUERY_GROUPS[group] ?? []) expanded.add(term);
  return { base, expanded: [...expanded] };
}

export function searchEvidence(query: string): EvidenceDocument[] {
  const normalizedQuery = normalize(query);
  const { base, expanded } = queryTerms(query);
  if (!base.length) return [];
  const ranked = evidence
    // NandiSearch indexes only records that carry family-tree evidence; unrelated city-life material is not surfaced.
    .filter((item) => !item.isPostSolution && ((item.peopleToUnlock?.length ?? 0) > 0 || (item.personIdsMentioned?.length ?? 0) > 0 || (item.occupationsToUnlock?.length ?? 0) > 0 || (item.embeddedPhotos?.length ?? 0) > 0 || (item.miscItems?.length ?? 0) > 0))
    .map((item) => {
      const title = normalize(item.title);
      const summary = normalize(item.summary);
      const metadata = normalize([item.publisher, item.dateLabel, item.categoryLabel, item.searchTerms.join(" "), item.reference, item.author ?? ""].join(" "));
      const body = normalize(item.markdown);
      const searchable = `${title} ${summary} ${metadata} ${body}`;
      const matchesGroup = (term: string, field: string) => (QUERY_GROUPS[term] ?? [term]).some((variant) => field.includes(variant));
      const matched = expanded.filter((term) => searchable.includes(term));
      const matchedBase = base.filter((term) => matchesGroup(term, searchable));
      const titleHits = base.filter((term) => matchesGroup(term, title)).length;
      // Treat permutations of the same query terms identically; ranking must not depend on word order.
      const orderIndependentPhrase = base.length > 1 && [title, summary, metadata].some((field) => base.every((term) => matchesGroup(term, field)));
      const exactPhrase = normalizedQuery.length > 2 && orderIndependentPhrase;
      const allBase = matchedBase.length === base.length;
      const score = (exactPhrase ? 100 : 0) + titleHits * 18 + matchedBase.length * 12 + matched.length * 2 + (allBase ? 10 : 0);
      return { item, score, matched: matchedBase.length };
    })
    .filter((entry) => entry.matched > 0)
    .sort((a, b) => b.score - a.score || b.matched - a.matched || a.item.id.localeCompare(b.item.id));
  const strict = ranked.filter(entry => entry.matched === base.length);
  return (strict.length ? strict : ranked).slice(0, 5).map(entry => entry.item);
}

export function getSearchExcerpt(doc: EvidenceDocument, query: string) {
  const terms = queryTerms(query).base;
  const paragraphMatches = (term: string, normalized: string) => (QUERY_GROUPS[term] ?? [term]).some((variant) => normalized.includes(variant));
  const paragraphs = doc.markdown.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter((paragraph) => paragraph && !paragraph.startsWith("#") && !paragraph.startsWith("|") && !paragraph.startsWith("---"));
  const candidates = paragraphs.map((paragraph) => {
    const plain = paragraph.replace(/^>\s?/gm, "").replace(/^[-*]\s+/gm, "").replace(/\*\*|\*/g, "").replace(/`/g, "").replace(/\s+/g, " ").trim();
    const normalized = normalize(plain);
    const hits = terms.filter((term) => paragraphMatches(term, normalized)).length;
    return { plain, hits };
  }).filter((entry) => entry.plain.length > 24).sort((a,b) => b.hits-a.hits || a.plain.length-b.plain.length);
  const text = candidates[0]?.plain || doc.summary;
  return text.length > 300 ? `${text.slice(0,297).replace(/\s+\S*$/, "")}…` : text;
}

export function getDocumentTextDiscoveries(doc: EvidenceDocument) {
  const quotes = (doc.markdown.match(/^>\s*(.+)$/gm) ?? []).map((line) => line.replace(/^>\s*/, "").trim()).filter(Boolean);
  return quotes.slice(0, 3).map((text, index) => ({ id: `TXT-${doc.id}-${index + 1}`, text, sourceId: doc.id, sourceTitle: doc.title }));
}

export function getDocumentMiscDiscoveries(doc: EvidenceDocument): MiscDiscoveryItem[] {
  return (doc.miscItems ?? []).map((item) => ({ ...item, sourceId: doc.id, sourceTitle: doc.title }));
}
