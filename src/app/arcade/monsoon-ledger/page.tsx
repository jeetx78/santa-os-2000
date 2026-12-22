// Santa OS: wishlist aggregation and independent assignment release v1
"use client";
import RadioMonsoon from "@/components/radio-monsoon";
import LastMessage from "@/components/last-message";
import { SANTA_LIVE, arcadeAction, claimArcadeFragment, arcadeScope } from "@/lib/santa-arcade-client";

import "./ledger.css";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  BookOpen, BookText, ChevronLeft, ChevronRight, FileText, Folder, FolderOpen,
  Globe, Home as HomeIcon, Image as ImageIcon, Info, Library, Minus, Monitor, NotebookPen,
  Search, X, ExternalLink, RefreshCw, Check, ArrowUpRight, Printer, RotateCcw, Quote,
  Archive, Newspaper, ScrollText, PackageOpen, Clock3, Users
} from "lucide-react";
import FamilyTree, { type CollectedPortrait } from "@/components/family-tree";
import { evidence, getEvidenceById, getDocumentMiscDiscoveries, getDocumentTextDiscoveries, getSearchExcerpt, searchEvidence, type EvidenceDocument } from "@/data/evidence";
import { loadPlayerSave, savePlayerSave } from "@/lib/persistence";
import { useGameStore } from "@/store/game-store";
import { useLedgerCloud, LedgerCloudBar } from "@/components/ledger-cloud";
import { InvestigationPanel, ResearchJournal } from "@/components/ledger-investigation";
import { directoryPeople } from "@/data/family-tree";
import successionRequirements from "@/data/succession-requirements.json";

type AppName = "tree" | "directory" | "internet" | "evidence" | "periodicals" | "library" | "photos" | "text" | "misc" | "notes";
type BrowserMode = "web" | "periodicals" | "library";

const appLabels: Record<AppName, string> = {
  tree: "Vardhan Family Tree", directory: "Family Directory", internet: "NandiSearch — Web Browser", evidence: "Evidence Folder",
  periodicals: "Periodicals Index", library: "Nandipur Public Library", photos: "Collected Photographs",
  text: "Collected Text", misc: "Miscellaneous Archive", notes: "Research Notebook"
};

const desktopApps: { id: AppName; label: string; icon: ReactNode }[] = [
  { id: "tree", label: "Family Tree", icon: <span className="tree-desktop-icon">♧</span> },
  { id: "directory", label: "Directory", icon: <Users size={21} /> },
  { id: "internet", label: "NandiSearch", icon: <Globe size={21} /> },
  { id: "evidence", label: "Evidence", icon: <FolderOpen size={21} /> },
  { id: "periodicals", label: "Periodicals", icon: <BookOpen size={21} /> },
  { id: "library", label: "Public Library", icon: <Library size={21} /> },
  { id: "photos", label: "Photos", icon: <ImageIcon size={21} /> },
  { id: "text", label: "Text", icon: <Quote size={21} /> },
  { id: "misc", label: "Misc", icon: <PackageOpen size={21} /> },
  { id: "notes", label: "Notebook", icon: <NotebookPen size={21} /> }
];

function WindowTitle({ app, onClose }: { app: AppName; onClose: () => void }) {
  return <div className="retro-titlebar"><div className="retro-title-left"><span className="retro-title-symbol">◈</span><strong>{appLabels[app]}</strong></div><div className="retro-window-buttons"><button aria-label="Minimise"><Minus size={13}/></button><button aria-label="Close" onClick={onClose}><X size={13}/></button></div></div>;
}

function EvidenceRow({ doc, onOpen }: { doc: EvidenceDocument; onOpen: () => void }) {
  const icon = doc.shelf === "newspapers" ? <Newspaper size={17}/> : doc.shelf === "periodicals" ? <BookOpen size={17}/> : doc.shelf === "books" ? <BookText size={17}/> : doc.shelf === "websites" ? <Globe size={17}/> : <FileText size={17}/>;
  return <button type="button" className="retro-evidence-row" onClick={onOpen}><span className="retro-file-icon">{icon}</span><span className="retro-evidence-main"><strong>{doc.title}</strong><small>{doc.publisher} · {doc.dateLabel}</small></span><span className="retro-evidence-code">{doc.reference}</span><ChevronRight size={15}/></button>;
}

function InlineText({ text }: { text: string }) {
  const pieces = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return <>{pieces.map((piece, index) => {
    if (piece.startsWith("**") && piece.endsWith("**")) return <strong key={index}>{piece.slice(2, -2)}</strong>;
    if (piece.startsWith("*") && piece.endsWith("*")) return <em key={index}>{piece.slice(1, -1)}</em>;
    if (piece.startsWith("`") && piece.endsWith("`")) return <code key={index}>{piece.slice(1, -1)}</code>;
    return <span key={index}>{piece}</span>;
  })}</>;
}

function MarkdownReader({ markdown }: { markdown: string }) {
  const blocks = markdown.trim().split(/\n\s*\n/).filter(Boolean);
  return <div className="archive-markdown">{blocks.map((block, index) => {
    const trimmed = block.trim();
    if (/^---+$/.test(trimmed)) return <hr key={index}/>;
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const value = <InlineText text={heading[2]}/>;
      if (level === 1) return <h2 key={index}>{value}</h2>;
      if (level === 2) return <h3 key={index}>{value}</h3>;
      return <h4 key={index}>{value}</h4>;
    }
    if (trimmed.split("\n").every((line) => line.trim().startsWith(">"))) return <blockquote key={index}>{trimmed.split("\n").map((line, i) => <p key={i}><InlineText text={line.replace(/^>\s?/, "")}/></p>)}</blockquote>;
    const lines = trimmed.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) return <ul key={index}>{lines.map((line, i) => <li key={i}><InlineText text={line.replace(/^[-*]\s+/, "")}/></li>)}</ul>;
    if (lines.length > 1 && lines.every((line) => line.startsWith("|"))) {
      const rows = lines.filter((line) => !/^\|?\s*:?-+/.test(line)).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
      if (!rows.length) return null;
      return <div className="archive-table-wrap" key={index}><table className="archive-table"><tbody>{rows.map((row, ri) => <tr key={ri}>{row.map((cell, ci) => ri === 0 ? <th key={ci}><InlineText text={cell}/></th> : <td key={ci}><InlineText text={cell}/></td>)}</tr>)}</tbody></table></div>;
    }
    return <p key={index}><InlineText text={trimmed.replace(/\n/g, " ")}/></p>;
  })}</div>;
}

function DocumentReader({
  doc, onBack, collectedPhotoIds, onCollectPhoto, onSelectText, onCollectMisc, collectedMiscIds
}: {
  doc: EvidenceDocument;
  onBack: () => void;
  collectedPhotoIds: string[];
  onCollectPhoto: (id: string) => void;
  onSelectText: (text: string) => void;
  onCollectMisc: (id: string) => void;
  collectedMiscIds: string[];
}) {
  const miscItems = useMemo(() => getDocumentMiscDiscoveries(doc), [doc]);
  const onMouseUp = () => {
    const text = window.getSelection()?.toString().trim() ?? "";
    if (text.length > 2) onSelectText(text);
  };
  return <div className="retro-document-view" onMouseUp={onMouseUp}>
    <div className="retro-document-toolbar"><button onClick={onBack}><ChevronLeft size={14}/> Back</button><span>FILE: {doc.reference} · {doc.sourcePath}</span><button onClick={() => window.print()}><Printer size={13}/> Print</button></div>
    <article className={`paper-document paper-${doc.type}`}>
      <div className="paper-topline"><span>{doc.publisher.toUpperCase()}</span><span>{doc.dateLabel.toUpperCase()}</span></div>
      {doc.type === "newspaper_clipping" && <div className="paper-masthead">THE NANDIPUR HERALD <small>ESTABLISHED 1931 · NANDIPUR EDITION</small></div>}
      {(doc.type === "periodical_article" || doc.type === "book" || doc.type === "academic_publication") && <div className="paper-publication">{doc.publisher.toUpperCase()} <span>{doc.issue ?? "ARCHIVE EDITION"}</span></div>}
      <div className="paper-category">{doc.categoryLabel.toUpperCase()}</div>
      <h1>{doc.title}</h1>
      <div className="paper-byline">{doc.author ? `By ${doc.author} · ` : ""}{doc.dateLabel} · {doc.reference}</div>
      {doc.imageSrc && <figure className="source-photograph">
        <img src={doc.imageSrc} alt="Archival Vardhan family photograph"/>
        <figcaption>Photograph VF-0907 · Summer, 1990 · Click an individual face to save that portrait to Photos.</figcaption>
        {(doc.embeddedPhotos ?? []).filter((photo) => photo.id.startsWith("PH-VF-")).map((photo) => {
          const collected = collectedPhotoIds.includes(photo.id);
          return <button key={photo.id} type="button" className={`photo-hotspot ${collected ? "photo-hotspot-collected" : ""}`} style={{ left: photo.hotspot.left, top: photo.hotspot.top, width: photo.hotspot.width, height: photo.hotspot.height }} onClick={() => onCollectPhoto(photo.id)} aria-label={`Collect portrait: ${photo.label}`} title={collected ? `${photo.label} — already collected` : `Collect ${photo.label}`}><span>{collected ? "✓ SAVED" : "＋ SAVE TO PHOTOS"}</span></button>;
        })}
      </figure>}
      {(doc.embeddedPhotos ?? []).filter((photo) => !photo.id.startsWith("PH-VF-")).length > 0 && <section className="source-embedded-photos">
        <h3>PHOTOGRAPHIC INSERTS · CLICK A PORTRAIT TO SAVE IT</h3>
        <div className="source-embedded-photo-grid">{(doc.embeddedPhotos ?? []).filter((photo) => !photo.id.startsWith("PH-VF-")).map((photo) => {
          const collected = collectedPhotoIds.includes(photo.id);
          return <figure className="source-embedded-photo" key={photo.id}>
            <button type="button" className="source-photo-click" disabled={collected} onClick={() => onCollectPhoto(photo.id)} aria-label={collected ? `${photo.label} saved to Photos` : `Click to save ${photo.label} to Photos`}>
              <img src={photo.src} alt="Individual archival portrait"/>
              <span>{collected ? "✓ SAVED TO PHOTOS" : "＋ CLICK PHOTO TO SAVE"}</span>
            </button>
            <figcaption>{photo.label}</figcaption>
          </figure>;
        })}</div>
      </section>}
      <div className="paper-body"><MarkdownReader markdown={doc.markdown}/></div>
      {miscItems.length > 0 && <section className="document-misc-discoveries"><h3>ARCHIVAL OBJECTS & MISCELLANEOUS ITEMS</h3><p>Items described in this source can be added to your Misc folder.</p><div>{miscItems.map((item) => <button key={item.id} disabled={collectedMiscIds.includes(item.id)} onClick={() => onCollectMisc(item.id)}><PackageOpen size={13}/><span>{item.label}</span><small>{collectedMiscIds.includes(item.id) ? "COLLECTED" : "COLLECT ITEM"}</small></button>)}</div></section>}
      <div className="paper-bottomline"><span>{doc.publisher}</span><span>{doc.reference}</span></div>
    </article>
    <div className="document-reader-foot"><Info size={13}/> Highlight a passage to search it, save it to Text, or add it to your notebook.</div>
  </div>;
}

export default function Home() {
  const [activeApp, setActiveApp] = useState<AppName>("tree");
  const [browserMode, setBrowserMode] = useState<BrowserMode>("web");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [selectionText, setSelectionText] = useState("");
  const [startOpen, setStartOpen] = useState(false);
  const [periodicalQuery, setPeriodicalQuery] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [successionOpen, setSuccessionOpen] = useState(false);
  const [successionCandidateId, setSuccessionCandidateId] = useState("");
  const [successionError, setSuccessionError] = useState("");
  const [successionSubmitting, setSuccessionSubmitting] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [secretResult,setSecretResult]=useState<"letter"|"northstar"|null>(null);
  const [letterOpen,setLetterOpen]=useState(false);
  const [crossoverOpen,setCrossoverOpen]=useState(false);
  const [endingMusic,setEndingMusic]=useState(false);
  async function claim(fragment:string){
    try{await claimArcadeFragment(fragment);setToast("NORTHSTAR fragment recovered.");}catch(error){setToast(error instanceof Error?error.message:"Unable to record fragment.");}
  }

  const discoveredIds = useGameStore((state) => state.discoveredIds);
  const recentIds = useGameStore((state) => state.recentIds);
  const searchHistory = useGameStore((state) => state.searchHistory);
  const collectedPhotoIds = useGameStore((state) => state.collectedPhotoIds);
  const collectedTextIds = useGameStore((state) => state.collectedTextIds);
  const collectedTextItems = useGameStore((state) => state.collectedTextItems);
  const collectedMiscIds = useGameStore((state) => state.collectedMiscIds);
  const unlockedPersonIds = useGameStore((state) => state.unlockedPersonIds);
  const unlockedOccupationIds = useGameStore((state) => state.unlockedOccupationIds);
  const unlockedPersonNames = useGameStore((state) => state.unlockedPersonNames);
  const unlockedOccupationValues = useGameStore((state) => state.unlockedOccupationValues);
  const verifiedSlotIds = useGameStore((state) => state.verifiedSlotIds);
  const successionResolved = useGameStore((state) => state.successionResolved);
  const notesText = useGameStore((state) => state.notesText);
  const placements = useGameStore((state) => state.placements);
  const hydrated = useGameStore((state) => state.hydrated);
  const markOpened = useGameStore((state) => state.markOpened);
  const unlockFromDocument = useGameStore((state) => state.unlockFromDocument);
  const recordSearch = useGameStore((state) => state.recordSearch);
  const collectPhoto = useGameStore((state) => state.collectPhoto);
  const collectText = useGameStore((state) => state.collectText);
  const collectTextItem = useGameStore((state) => state.collectTextItem);
  const collectMisc = useGameStore((state) => state.collectMisc);
  const setNotesText = useGameStore((state) => state.setNotesText);
  const setPlacement = useGameStore((state) => state.setPlacement);
  const clearPlacement = useGameStore((state) => state.clearPlacement);
  const clearPlacements = useGameStore((state) => state.clearPlacements);
  const addVerifiedSlots = useGameStore((state) => state.addVerifiedSlots);
  const setSuccessionResolved = useGameStore((state) => state.setSuccessionResolved);
  const setSave = useGameStore((state) => state.setSave);
  const setHydrated = useGameStore((state) => state.setHydrated);
  const reset = useGameStore((state) => state.reset);

  useEffect(() => {
    let live = true;
    loadPlayerSave().then((save) => { if (live) { setSave(save); setHydrated(true); } });
    return () => { live = false; };
  }, [setHydrated, setSave]);

  useEffect(() => {
    if (!hydrated) return;
    const tutorialKey = "monsoon-ledger-how-to-play-v3";
    try {
      if (window.localStorage.getItem(tutorialKey) !== "seen") setTutorialOpen(true);
    } catch {
      setTutorialOpen(true);
    }
  }, [hydrated]);

  useEffect(() => {
    if (!tutorialOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeTutorial(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [tutorialOpen]);

  const cloudSnapshot = useMemo(() => ({ discoveredIds, recentIds, searchHistory, collectedPhotoIds, collectedTextIds, collectedTextItems, collectedMiscIds, unlockedPersonIds, unlockedOccupationIds, unlockedPersonNames, unlockedOccupationValues, verifiedSlotIds, successionResolved, notesText, placements }), [discoveredIds, recentIds, searchHistory, collectedPhotoIds, collectedTextIds, collectedTextItems, collectedMiscIds, unlockedPersonIds, unlockedOccupationIds, unlockedPersonNames, unlockedOccupationValues, verifiedSlotIds, successionResolved, notesText, placements]);
  const cloud = useLedgerCloud(hydrated, cloudSnapshot, setSave);
  useEffect(() => {
    if (!hydrated) return;
    const save = cloudSnapshot;
    const handle = window.setTimeout(() => { void savePlayerSave(save); }, 250);
    return () => window.clearTimeout(handle);
  }, [hydrated, discoveredIds, recentIds, searchHistory, collectedPhotoIds, collectedTextIds, collectedTextItems, collectedMiscIds, unlockedPersonIds, unlockedOccupationIds, unlockedPersonNames, unlockedOccupationValues, verifiedSlotIds, successionResolved, notesText, placements]);

  // The validator only emits a triplet when three complete identities are simultaneously correct.
  useEffect(() => {
    if (!hydrated || !Object.values(placements).some((p) => p.personId || p.portraitId || p.occupation)) return;
    let live = true;
    const handle = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ placements, verifiedSlotIds }) });
        if (!response.ok) return;
        const data = await response.json() as { milestoneUnlocked?: boolean; newlyVerifiedSlotIds?: string[] };
        if (live && data.milestoneUnlocked && Array.isArray(data.newlyVerifiedSlotIds) && data.newlyVerifiedSlotIds.length === 3) {
          addVerifiedSlots(data.newlyVerifiedSlotIds);
          setToast("Three identities verified. Their positions are now permanently locked.");
        }
      } catch { /* local play can continue if validation service is unavailable */ }
    }, 350);
    return () => { live = false; window.clearTimeout(handle); };
  }, [placements, verifiedSlotIds, hydrated, addVerifiedSlots]);

  useEffect(() => {
    if (!toast) return;
    const handle = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(handle);
  }, [toast]);

  const selectedDoc = selectedId ? getEvidenceById(selectedId) ?? null : null;
  const discoveredDocuments = useMemo(() => evidence.filter((doc) => discoveredIds.includes(doc.id)), [discoveredIds]);
  const recentDocuments = useMemo(() => recentIds.map((id) => getEvidenceById(id)).filter((doc): doc is EvidenceDocument => Boolean(doc)), [recentIds]);
  const webResults = useMemo(() => searchEvidence(submittedQuery), [submittedQuery]);
  const periodicalDocuments = discoveredDocuments.filter((doc) => doc.shelf === "periodicals");
  const bookDocuments = discoveredDocuments.filter((doc) => doc.shelf === "books");
  const collectedPortraits: CollectedPortrait[] = useMemo(() => evidence.flatMap((doc) => (doc.embeddedPhotos ?? []).map((photo) => ({ ...photo, sourceDocId: doc.id, sourceTitle: doc.title, sourceDate: doc.dateLabel }))).filter((photo) => collectedPhotoIds.includes(photo.id)), [collectedPhotoIds]);
  const collectedTexts = useMemo(() => {
    const automatic = evidence.flatMap((doc) => getDocumentTextDiscoveries(doc)).filter((item) => collectedTextIds.includes(item.id));
    const manual = collectedTextItems.filter((item) => collectedTextIds.includes(item.id));
    return [...automatic, ...manual.filter((item) => !automatic.some((auto) => auto.id === item.id))];
  }, [collectedTextIds, collectedTextItems]);
  const collectedMisc = useMemo(() => evidence.flatMap((doc) => getDocumentMiscDiscoveries(doc)).filter((item) => collectedMiscIds.includes(item.id)), [collectedMiscIds]);

  function openApp(app: AppName) {
    setActiveApp(app); setSelectedId(null); setStartOpen(false); setSelectionText("");
  }
  function openDocument(doc: EvidenceDocument) {
    markOpened(doc.id);
    const personNameOverrides: Record<string, string> = {};
    const occupationValueOverrides: Record<string, string> = {};
    // P036 is not present by name in the initial public directory. Its label is taken from an opened source.
    if ((doc.peopleToUnlock ?? []).includes("P036") && /Nikhil Malhotra/i.test(doc.markdown)) personNameOverrides.P036 = "Nikhil Malhotra";
    if ((doc.occupationsToUnlock ?? []).includes("P036") && /architectural conservation specialist/i.test(doc.markdown)) occupationValueOverrides.P036 = "Architectural conservation specialist";
    const visiblePersonIds = (doc.peopleToUnlock ?? []).filter((id) => id !== "P036" || Boolean(personNameOverrides.P036));
    const visibleOccupationIds = (doc.occupationsToUnlock ?? []).filter((id) => id === "P036" && Boolean(occupationValueOverrides.P036));
    unlockFromDocument(visiblePersonIds, visibleOccupationIds, personNameOverrides, occupationValueOverrides);
    getDocumentTextDiscoveries(doc).forEach((item) => collectText(item.id));
    setSelectedId(doc.id); setActiveApp("evidence"); setSelectionText("");
  }
  function closeDocument() { setSelectedId(null); setSelectionText(""); }
  function submitSearch(event?: FormEvent, value?: string, mode: BrowserMode = browserMode) {
    event?.preventDefault();
    const next = (value ?? query).trim();
    if (!next) return;
    setSecretResult(next.toLowerCase()==="aaditri"?"letter":next.toLowerCase()==="northstar"?"northstar":null);
    setQuery(next); setSubmittedQuery(next); setBrowserMode(mode); setActiveApp("internet"); recordSearch(next);
  }
  function openRecoveredRecord() {
    if (secretResult === "letter") {
      setLetterOpen(true);
      if (SANTA_LIVE) {
        void arcadeAction({ action: "aaditri.open" }).catch(() => {
          console.warn("Activity could not be saved.");
        });
      }
    } else if (secretResult === "northstar") {
      setCrossoverOpen(true);
    }
  }
  function collectEmbeddedPhoto(id: string) {
    const found = evidence.flatMap((doc) => doc.embeddedPhotos ?? []).find((photo) => photo.id === id);
    if (!found) return;
    const already = collectedPhotoIds.includes(id);
    collectPhoto(id);
    setToast(already ? "This portrait is already saved in Photos." : `Photo saved to Photos: ${found.label}`);
  }

  const missingSuccessionEvidence = successionRequirements.requiredEvidenceIds.filter((id) => !discoveredIds.includes(id));
  const discoveredCandidates = directoryPeople
    .filter((person) => unlockedPersonIds.includes(person.id))
    .map((person) => ({ id: person.id, name: unlockedPersonNames[person.id] ?? person.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  async function submitSuccessionResolution() {
    if (!successionCandidateId || successionSubmitting) return;
    setSuccessionSubmitting(true);
    setSuccessionError("");
    try {
      const response = await fetch("/api/resolve-succession", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidatePersonId: successionCandidateId, verifiedSlotIds, discoveredIds })
      });
      const result = await response.json() as { resolved?: boolean; reason?: string; missingEvidenceIds?: string[] };
      if (result.resolved) {
        if(SANTA_LIVE){
          await arcadeAction({action:"arcade.complete",candidatePersonId:successionCandidateId,placements,discoveredIds});
        }else{
          localStorage.setItem("santa-ledger-complete-"+arcadeScope(),"yes");
          if(window.parent!==window)window.parent.postMessage({type:"santa-progress-changed"},window.location.origin);
        }
        setEndingMusic(true);
        setSuccessionResolved(true);
        setToast("The Founder's Trust has authenticated the designated successor.");
      } else if (result.reason === "evidence_incomplete") {
        setSuccessionError("The Trust cannot complete authentication yet. Open the remaining records listed below.");
      } else if (result.reason === "not_authenticated") {
        setSuccessionError("The candidate does not match the description in the sealed memorandum. Re-examine the parentage and birth records.");
      } else if (result.reason === "family_incomplete") {
        setSuccessionError("All 36 family positions must be verified before the succession review can be completed.");
      } else {
        setSuccessionError("The succession record could not be checked. Please try again.");
      }
    } catch {
      setSuccessionError("The Trust verification service or Santa OS progress save failed. Check your login and retry.");
    } finally {
      setSuccessionSubmitting(false);
    }
  }
  function addSelectionToNotes() {
    if (!selectionText) return;
    setNotesText(`${notesText}${notesText.trim() ? "\n\n" : ""}“${selectionText}”\n— ${selectedDoc?.title ?? "Research note"}`);
    setSelectionText(""); setActiveApp("notes"); setToast("Selected passage added to Notebook.");
  }
  function addSelectionToText() {
    if (!selectionText || !selectedDoc) return;
    const id = `TXT-MANUAL-${selectedDoc.id}-${selectionText.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0,28)}`;
    collectTextItem({ id, text: selectionText, sourceId: selectedDoc.id, sourceTitle: selectedDoc.title });
    setToast("Selected passage saved in Text collection."); setSelectionText("");
  }
  function useSelectionForSearch() {
    const term = selectionText; if (!term) return; setSelectionText(""); submitSearch(undefined, term, "web");
  }
  function resetProgress() {
    if (!window.confirm("Clear discoveries, notes and all tree placements? In cloud mode the reset will sync to your account. Your already-recorded game completion will not be revoked.")) return;
    reset(); setSelectedId(null); setQuery(""); setSubmittedQuery(""); setSecretResult(null); setEndingMusic(false); setToast("Research files cleared.");
  }

  function closeTutorial() {
    try { window.localStorage.setItem("monsoon-ledger-how-to-play-v3", "seen"); } catch { /* tutorial can still close for this session */ }
    setTutorialOpen(false);
  }

  function startTutorialSearch() {
    closeTutorial();
    submitSearch(undefined, "Devendra Vardhan", "web");
  }

  const clock = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(new Date());

  return <main className="retro-desktop">
    <RadioMonsoon mode={letterOpen?"letter":endingMusic?"ending":"radio"} onSecret={()=>void claim("radio")}/>
    {letterOpen&&<LastMessage onClose={()=>setLetterOpen(false)}/>}
    {crossoverOpen&&<section className="northstar-record" role="dialog" aria-modal="true"><button onClick={()=>setCrossoverOpen(false)}>Close record</button><h1>NORTH POLE NETWORK / 98.7 FM</h1><p>A broadcast from outside this archive. It carries a recovered NORTHSTAR fragment.</p><p>Transmission: the organiser's file opens at the winter SOLSTICE. The station dial has five notches. Do not throw the memories away.</p><button onClick={()=>void claim("archive")}>Recover fragment</button></section>}
    <div className="desktop-backdrop-mark">N</div>
    <header className="computer-menubar"><div className="computer-name"><Monitor size={15}/> NANDIPUR RESEARCH COMPUTER</div><div className="computer-menu"><button onClick={() => setStartOpen((value) => !value)}>File</button><button>Edit</button><button>View</button><button>Favorites</button><button>Tools</button><button onClick={() => setTutorialOpen(true)}>Help · How to play</button></div><div className="computer-date">ARCHIVE REVIEW · 2026</div></header>
    <section className="desktop-workspace">
      <div className="desktop-shortcuts">{desktopApps.map((app) => <button className={`desktop-shortcut ${activeApp === app.id ? "desktop-shortcut-active" : ""}`} key={app.id} onDoubleClick={() => openApp(app.id)} onClick={() => setToast(`Double-click ${app.label} to open.`)}><span className="desktop-shortcut-icon">{app.icon}</span><span>{app.label}</span></button>)}</div>
      <section className="retro-window">
        <WindowTitle app={activeApp} onClose={() => openApp("tree")}/><LedgerCloudBar cloud={cloud}/>
        {activeApp === "directory" && <div className="retro-window-body evidence-window-body">
          <div className="folder-heading"><Users size={29}/><div><h2>Vardhan Family Directory</h2><p>Names appear when an opened source mentions them. Canonical occupation choices are available in the family tree from the beginning.</p></div><span>{unlockedPersonIds.length} NAME(S)</span></div>
          <div className="folder-path">NANDIPUR RESEARCH COMPUTER › FAMILY DIRECTORY › DISCOVERED PEOPLE</div>
          <div className="directory-search"><Search size={14}/><input value={directoryQuery} onChange={(event: ChangeEvent<HTMLInputElement>) => setDirectoryQuery(event.target.value)} placeholder="Filter discovered names or their canonical roles…"/></div>
          {directoryPeople.filter((person) => unlockedPersonIds.includes(person.id)).filter((person) => {
            const name = unlockedPersonNames[person.id] ?? person.name;
            const occupation = person.id === "P036" ? (unlockedOccupationValues[person.id] ?? "Not yet established") : person.occupation;
            return !directoryQuery || `${name} ${occupation} ${person.id}`.toLowerCase().includes(directoryQuery.toLowerCase());
          }).length ? <div className="directory-list">{directoryPeople.filter((person) => unlockedPersonIds.includes(person.id)).filter((person) => {
            const name = unlockedPersonNames[person.id] ?? person.name;
            const occupation = person.id === "P036" ? (unlockedOccupationValues[person.id] ?? "Not yet established") : person.occupation;
            return !directoryQuery || `${name} ${occupation} ${person.id}`.toLowerCase().includes(directoryQuery.toLowerCase());
          }).sort((a,b) => (unlockedPersonNames[a.id] ?? a.name).localeCompare(unlockedPersonNames[b.id] ?? b.name)).map((person) => {
            const name = unlockedPersonNames[person.id] ?? person.name;
            const occupation = person.id === "P036" ? (unlockedOccupationValues[person.id] ?? "Not yet established") : person.occupation;
            return <article className="directory-person-row" key={person.id}><div className="directory-person-id">{person.id}</div><div className="directory-person-main"><strong>{name}</strong><small>GENERATION {person.generation} · {occupation}</small></div><button onClick={() => { setQuery(name); setSubmittedQuery(name); setBrowserMode("web"); setActiveApp("internet"); }}>RESEARCH <ArrowUpRight size={12}/></button></article>;
          })}</div> : <div className="retro-empty"><Users size={32}/><strong>{unlockedPersonIds.length ? "No directory entries match." : "The directory is empty."}</strong><p>Open sources in NandiSearch to discover names. Occupation choices are available from the beginning.</p><button onClick={() => openApp("internet")}>OPEN NANDISEARCH</button></div>}
        </div>}
        {activeApp === "internet" && <>
          <div className="browser-toolbar"><button><ChevronLeft size={15}/> Back</button><button disabled><ChevronRight size={15}/> Forward</button><button onClick={() => { setSubmittedQuery(""); setQuery(""); }}><RefreshCw size={14}/> Refresh</button><button onClick={() => openApp("tree")}><HomeIcon size={14}/> Home</button></div>
          <div className="browser-address"><span>Address</span><div>http://www.nandipur.net/</div><button><ExternalLink size={13}/></button></div>
          <div className="retro-browser-tabs"><button className={browserMode === "web" ? "active" : ""} onClick={() => setBrowserMode("web")}><Globe size={14}/> Web Search</button><button className={browserMode === "periodicals" ? "active" : ""} onClick={() => { setBrowserMode("periodicals"); setSubmittedQuery(""); }}><BookOpen size={14}/> Periodicals</button><button className={browserMode === "library" ? "active" : ""} onClick={() => { setBrowserMode("library"); setSubmittedQuery(""); }}><Library size={14}/> Public Library</button></div>
          <div className="retro-window-body browser-page">
            {browserMode === "web" && <>
              <div className="search-engine-header"><div className="search-engine-logo"><span>N</span><strong>NandiSearch</strong><small>THE NANDIPUR WEB INDEX · 149 ARCHIVE RECORDS</small></div><form onSubmit={(event: FormEvent<HTMLFormElement>) => submitSearch(event, undefined, "web")} className="old-search-form"><input value={query} onChange={(event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)} placeholder="Search names, places, titles, phrases…"/><button type="submit"><Search size={14}/> Search</button></form><p>Search the archived Nandipur records. Open a source to discover names; occupation choices are available from the beginning.</p></div>
              {!submittedQuery ? <div className="browser-home-columns"><section><h3>POPULAR SEARCHES</h3>{["Devendra Vardhan", "Vardhan Industries 1946", "Nandipur Heritage Review", "St. Edmund's School", "Vardhan Systems 2012"].map((item) => <button className="browser-link-row" key={item} onClick={() => submitSearch(undefined, item, "web")}>{item}<ArrowUpRight size={12}/></button>)}</section><section><h3>ARCHIVED COLLECTIONS</h3><p><a onClick={() => submitSearch(undefined, "The Nandipur Herald", "web")}>The Nandipur Herald</a> — Individual news and society clippings.</p><p><a onClick={() => submitSearch(undefined, "Nandipur Heritage Review", "web")}>Nandipur Heritage Review</a> — Architecture and preservation.</p><p><a onClick={() => openApp("periodicals")}>Periodicals Index</a> — Discovered magazines and journals.</p><p><a onClick={() => openApp("library")}>Public Library</a> — Discovered books and reading editions.</p></section></div> : <div className="web-results"><div className="search-result-summary">Results for <strong>“{submittedQuery}”</strong> · {secretResult ? 1 : webResults.length} found</div>{secretResult ? <button className="web-result" onClick={openRecoveredRecord}><strong>{secretResult==="letter"?"THE_LAST_MESSAGE.txt":"NORTHSTAR_TRANSMISSION.txt"}</strong><span>Recovered / Unindexed</span><p>Open recovered record</p></button> : webResults.length ? webResults.map(doc => <button key={doc.id} className="web-result" onClick={() => openDocument(doc)}><strong>{doc.title}</strong><span>http://{doc.publisher.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.nandipur.net/{doc.id.toLowerCase()}</span><p>{getSearchExcerpt(doc, submittedQuery)}</p><small>{doc.publisher} · {doc.dateLabel} · {doc.reference}</small><em>OPEN SOURCE TEXT <ChevronRight size={12}/></em></button>) : <p className="no-results">No matching text was found. Try a person’s name, profession, institution or publication title.</p>}</div>}
            </>}
            {browserMode === "periodicals" && <div className="archive-database"><div className="database-heading"><BookOpen size={26}/><div><h2>Nandipur Periodicals Index</h2><p>Issues are added when you open a source from that publication.</p></div></div><form className="old-search-form compact" onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()}><input value={periodicalQuery} onChange={(event: ChangeEvent<HTMLInputElement>) => setPeriodicalQuery(event.target.value)} placeholder="Search an indexed title, author or subject…"/><button type="submit"><Search size={14}/> Search</button></form><div className="database-status">{periodicalDocuments.length} ISSUE(S) IN YOUR INDEX · 8 ISSUES IN THE ARCHIVE</div>{periodicalDocuments.filter((doc) => !periodicalQuery || `${doc.title} ${doc.publisher} ${doc.author ?? ""} ${doc.summary}`.toLowerCase().includes(periodicalQuery.toLowerCase())).map((doc) => <EvidenceRow key={doc.id} doc={doc} onOpen={() => openDocument(doc)}/>)}{!periodicalDocuments.length && <p className="database-empty">No periodicals indexed yet. Search NandiSearch and open an issue to add it permanently.</p>}</div>}
            {browserMode === "library" && <LibrarySearch query={libraryQuery} setQuery={setLibraryQuery} books={bookDocuments} onOpen={openDocument}/>}
          </div>
        </>}
        {activeApp === "tree" && <div className="retro-window-body tree-window-body"><InvestigationPanel verified={verifiedSlotIds} opened={discoveredIds.length} photos={collectedPhotoIds.length} onSearch={()=>openApp("internet")} onEvidence={()=>openApp("evidence")}/><FamilyTree placements={placements} collectedPhotoIds={collectedPhotoIds} unlockedPersonIds={unlockedPersonIds} unlockedOccupationIds={unlockedOccupationIds} unlockedPersonNames={unlockedPersonNames} unlockedOccupationValues={unlockedOccupationValues} verifiedSlotIds={verifiedSlotIds} onPlace={setPlacement} onClear={(slotId, field) => clearPlacement(slotId, field)} onReset={clearPlacements}/></div>}
        {activeApp === "evidence" && <div className="retro-window-body evidence-window-body">{selectedDoc ? <DocumentReader doc={selectedDoc} onBack={closeDocument} collectedPhotoIds={collectedPhotoIds} onCollectPhoto={collectEmbeddedPhoto} onSelectText={setSelectionText} onCollectMisc={(id) => { collectMisc(id); setToast("Textual record saved in Misc."); }} collectedMiscIds={collectedMiscIds}/> : <><div className="folder-heading"><FolderOpen size={29}/><div><h2>Evidence Folder</h2><p>Every source you open remains here for later comparison.</p></div><span>{discoveredDocuments.length} FILE(S)</span></div><div className="folder-path">MY COMPUTER › MY DOCUMENTS › MONSOON LEDGER › EVIDENCE</div><ResearchJournal documents={discoveredDocuments} known={unlockedPersonIds} names={unlockedPersonNames} onOpen={openDocument}/>{discoveredDocuments.length ? discoveredDocuments.map((doc) => <EvidenceRow doc={doc} key={doc.id} onOpen={() => openDocument(doc)}/>) : <div className="retro-empty"><Folder size={32}/><strong>This folder is empty.</strong><p>Search NandiSearch and open a source to save it here.</p><button onClick={() => openApp("internet")}>OPEN NANDISEARCH</button></div>}</>}</div>}
        {activeApp === "periodicals" && <div className="retro-window-body evidence-window-body"><div className="folder-heading"><BookOpen size={29}/><div><h2>Periodicals Index</h2><p>Opened issues remain available in this collection.</p></div><span>{new Set(periodicalDocuments.map((doc) => doc.publisher)).size} PUBLICATION(S)</span></div><div className="folder-path">NANDIPUR LIBRARY NETWORK › PERIODICALS</div>{periodicalDocuments.length ? periodicalDocuments.map((doc) => <EvidenceRow doc={doc} key={doc.id} onOpen={() => openDocument(doc)}/>) : <div className="retro-empty"><BookOpen size={32}/><strong>No periodicals discovered.</strong><p>Find a magazine or journal through NandiSearch.</p><button onClick={() => openApp("internet")}>OPEN NANDISEARCH</button></div>}</div>}
        {activeApp === "library" && <div className="retro-window-body"><LibrarySearch query={libraryQuery} setQuery={setLibraryQuery} books={bookDocuments} onOpen={openDocument}/></div>}
        {activeApp === "photos" && <div className="retro-window-body evidence-window-body"><div className="folder-heading"><ImageIcon size={29}/><div><h2>Collected Photographs</h2><p>Only faces you explicitly extract from source photographs appear here.</p></div><span>{collectedPortraits.length} PORTRAIT(S)</span></div><div className="folder-path">MY COMPUTER › MY DOCUMENTS › MONSOON LEDGER › PHOTOS</div>{collectedPortraits.length ? <div className="collected-photo-grid">{collectedPortraits.map((photo) => <div className="collected-photo-card" key={photo.id}><img src={photo.src} alt={photo.label}/><strong>{photo.label}</strong><small>{photo.sourceTitle}</small><span>{photo.sourceDocId} · {photo.sourceDate}</span></div>)}</div> : <div className="retro-empty"><ImageIcon size={32}/><strong>No portraits collected.</strong><p>Open a source photograph inside Evidence and click an individual face. The original photograph stays in the source.</p><button onClick={() => openApp("evidence")}>OPEN EVIDENCE FOLDER</button></div>}</div>}
        {activeApp === "text" && <div className="retro-window-body evidence-window-body"><div className="folder-heading"><Quote size={29}/><div><h2>Collected Text</h2><p>Quoted passages discovered automatically or saved manually from an opened source.</p></div><span>{collectedTexts.length} PASSAGE(S)</span></div><div className="folder-path">MY COMPUTER › MY DOCUMENTS › MONSOON LEDGER › TEXT</div>{collectedTexts.length ? collectedTexts.map((item) => <article className="collected-text-card" key={item.id}><blockquote>{item.text}</blockquote><small>— {item.sourceTitle} · {item.sourceId}</small></article>) : <div className="retro-empty"><Quote size={32}/><strong>No text collected.</strong><p>Some quotations are collected automatically when their source opens. Highlight any passage and use “Add to Text” to save it yourself.</p></div>}</div>}
        {activeApp === "misc" && <div className="retro-window-body evidence-window-body"><div className="folder-heading"><PackageOpen size={29}/><div><h2>Miscellaneous Archive</h2><p>Collected textual records, annotations, certificates and transcriptions. No image thumbnails are stored here.</p></div><span>{collectedMisc.length} RECORD(S)</span></div><div className="folder-path">MY COMPUTER › MY DOCUMENTS › MONSOON LEDGER › MISC</div>{collectedMisc.length ? <div className="misc-item-grid">{collectedMisc.map((item) => <article className="misc-item-detail" key={item.id}><header><strong>{item.label}</strong><span>{item.kind}</span></header><p className="misc-item-meta">{item.date} · {item.reference} · {item.sourceTitle} ({item.sourceId})</p><pre>{item.content}</pre><p className="misc-item-significance"><b>Research relevance:</b> {item.significance}</p></article>)}</div> : <div className="retro-empty"><PackageOpen size={32}/><strong>No miscellaneous records collected.</strong><p>Open a source and save its textual annotations, certificates or transcribed archival items to this folder.</p></div>}</div>}
        {activeApp === "notes" && <div className="retro-window-body notes-window"><div className="notepad-menu">FILE&nbsp;&nbsp; EDIT&nbsp;&nbsp; FORMAT&nbsp;&nbsp; VIEW&nbsp;&nbsp; HELP <span>UNTITLED — NOTEPAD</span></div><textarea value={notesText} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setNotesText(event.target.value)} placeholder="Write down names, dates, relationships, sources and questions here…"/><div className="notepad-status">{notesText.length} characters · Autosaved locally</div></div>}
        {selectionText && selectedDoc && activeApp === "evidence" && <div className="selection-action-bar selection-action-float"><span>“{selectionText.slice(0, 90)}{selectionText.length > 90 ? "…" : ""}”</span><button onClick={useSelectionForSearch}><Search size={13}/> Search selection</button><button onClick={addSelectionToText}><Quote size={13}/> Add to Text</button><button onClick={addSelectionToNotes}><NotebookPen size={13}/> Add to notes</button><button onClick={() => setSelectionText("")}><X size={13}/></button></div>}
        <div className="retro-window-status"><span><i/> READY</span><span>{hydrated ? "AUTO-SAVE ENABLED" : "LOADING SAVE"} · {clock}</span></div>
        {verifiedSlotIds.length === 36 && <div className="succession-banner">
          <div><strong>{successionResolved ? "SUCCESSION VERIFIED" : "THE FAMILY TREE IS COMPLETE"}</strong><span>{successionResolved ? "The Founder's Trust has recorded the designated successor." : "All 36 identities are locked. The final task is to authenticate the Founder's designated successor."}</span></div>
          <button type="button" onClick={() => { setSuccessionOpen(true); setSuccessionError(""); }}>{successionResolved ? "VIEW FINAL RECORD" : "OPEN SUCCESSION DOSSIER"}</button>
        </div>}
      </section>
    </section>
    <footer className="retro-taskbar"><button className="start-button" onClick={() => setStartOpen((value) => !value)}><span className="start-mark">▦</span> Start</button><div className="taskbar-apps">{desktopApps.map((app) => <button key={app.id} className={activeApp === app.id ? "taskbar-active" : ""} onClick={() => openApp(app.id)}>{app.icon}<span>{app.label}</span></button>)}</div><div className="system-tray"><span className="system-tray-dot"/>LOCAL ARCHIVE <b>{clock}</b></div></footer>
    {startOpen && <div className="start-menu"><div className="start-menu-side">THE MONSOON LEDGER</div><div className="start-menu-items">{desktopApps.map((app) => <button key={app.id} onClick={() => openApp(app.id)}>{app.icon}<span>{app.label}</span></button>)}<hr/><button onClick={resetProgress}><RotateCcw size={17}/><span>Clear saved progress…</span></button></div></div>}
    {successionOpen && <div className="succession-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) {setSuccessionOpen(false);setEndingMusic(false);} }}>
      <section className="succession-window" role="dialog" aria-modal="true" aria-labelledby="succession-title">
        <header className="succession-window-header"><span>VARDHAN FOUNDER'S TRUST · RESTRICTED RECORD</span><button type="button" onClick={() => {setSuccessionOpen(false);setEndingMusic(false);}} aria-label="Close succession dossier"><X size={16}/></button></header>
        <div className="succession-window-body">
          {successionResolved ? <div className="succession-final-record">
            <div className="succession-seal">VFT<br/>2026</div>
            <p className="succession-kicker">FINAL TRUST AUTHENTICATION · VFT-SUCC-2026-01</p>
            <h1 id="succession-title">The designated successor is identified</h1>
            <div className="succession-person-reveal"><img src="/evidence/photos/canonical/p036.jpg" alt="Nikhil Malhotra archival portrait"/><div><h2>Nikhil Malhotra</h2><p>Architectural conservation specialist</p><span>P036 · Generation III · Born 12 August 1982</span></div></div>
            <p>The records establish that Nikhil is the youngest biological child of Madhavi Vardhan and Suresh Malhotra, and a biological lineal descendant of Devendra Nath Vardhan. The 1991 memorandum designates him as Devendra's intended successor to the permanent Presidency of Vardhan Industries.</p>
            <p className="succession-caveat">The Trust has authenticated the designation. Nikhil has not yet been appointed President; the Board's formal appointment remains a separate corporate act.</p>
            <div className="succession-end-stamp">THE MONSOON LEDGER · SUCCESSION RECORD COMPLETE</div><p className="case-ending">CASE CLOSED. Thank you for playing.</p><button type="button" className="succession-primary" onClick={()=>setEndingMusic(true)}>PLAY ENDING · VIENNA</button>
            <button type="button" className="succession-primary" onClick={() => window.print()}>PRINT FINAL RECORD</button><button type="button" className="succession-primary" onClick={()=>{if(window.parent!==window)window.parent.postMessage({type:"santa-return-recipient"},window.location.origin);else window.location.assign("/");}}>RETURN TO SANTA OS</button>
          </div> : <>
            <p className="succession-kicker">EIGHTIETH-ANNIVERSARY REVIEW · NANDIPUR · 2026</p>
            <h1 id="succession-title">Authenticate the Founder's designation</h1>
            <p>The sealed memorandum does not name its beneficiary. It describes the intended successor through parentage and date of birth. Use the opened records to identify the person who matches that description.</p>
            {verifiedSlotIds.length !== 36 ? <div className="succession-warning">The family tree is not complete yet. {verifiedSlotIds.length} of 36 identities are verified.</div> : <>
              <div className="succession-evidence-checklist"><h3>REQUIRED RECORDS</h3>{successionRequirements.requiredEvidenceIds.map((id) => {
                const doc = getEvidenceById(id);
                const isOpen = discoveredIds.includes(id);
                return <div className={isOpen ? "record-ready" : "record-missing"} key={id}><span>{isOpen ? "✓" : "○"}</span><div><strong>{doc?.title ?? id}</strong><small>{doc?.publisher ?? "Archive record"} · {doc?.dateLabel ?? id}</small></div>{!isOpen && doc && <button type="button" onClick={() => { setSuccessionOpen(false); openDocument(doc); }}>OPEN</button>}</div>;
              })}</div>
              {missingSuccessionEvidence.length === 0 ? <div className="succession-candidate-form"><label htmlFor="succession-candidate">DESIGNATED SUCCESSOR</label><select id="succession-candidate" value={successionCandidateId} onChange={(event) => { setSuccessionCandidateId(event.target.value); setSuccessionError(""); }}><option value="">Choose a discovered family member…</option>{discoveredCandidates.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select><button type="button" className="succession-primary" disabled={!successionCandidateId || successionSubmitting} onClick={submitSuccessionResolution}>{successionSubmitting ? "CHECKING TRUST RECORDS…" : "SUBMIT FOR TRUST AUTHENTICATION"}</button></div> : <div className="succession-warning">Open the remaining {missingSuccessionEvidence.length} required record(s) before submitting the final identification.</div>}
              {successionError && <p className="succession-error" role="alert">{successionError}</p>}
            </>}
          </>}
        </div>
      </section>
    </div>}
    {tutorialOpen && <div className="tutorial-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTutorial(); }}>
      <section className="tutorial-window" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <header className="tutorial-titlebar"><span><BookOpen size={15}/> NANDIPUR ARCHIVE · PLAYER GUIDE</span><button type="button" onClick={closeTutorial} aria-label="Close player guide"><X size={15}/></button></header>
        <div className="tutorial-body">
          <div className="tutorial-kicker">THE MONSOON LEDGER · 2026</div>
          <h1 id="tutorial-title">Your assignment: reconstruct the Vardhan family</h1>
          <p className="tutorial-lead">The family register shows every position and relationship, but the cards are incomplete. Use the archived records to identify each person, find their photograph and establish their occupation.</p>
          <div className="tutorial-objective"><strong>YOUR OBJECTIVE</strong><span>Complete all 36 family positions, then use the Succession Dossier to identify the person designated by the founder.</span></div>
          <div className="tutorial-objective">
            <strong>READING THE FAMILY TREE</strong>
            <span>
              The founding couple sits at the top. Their four children begin four separate family branches.
              Read the branches from left to right in birth order: eldest, second, third, then youngest.
              The far-left branch belongs to the eldest child; the far-right branch belongs to the youngest.
              Each branch contains that child's spouse or spouses, children, their spouses and descendants.
              Finish one branch before moving right to the next sibling's branch.
              Within a branch, children are arranged from eldest to youngest, top to bottom.
              Partners are joined by marriage connectors, and vertical connections show descent.
            </span>
          </div>
          <div className="tutorial-objective">
            <strong>YOUR FIRST LEAD</strong>
            <span>
              One name has been recovered: <b>Devendra Vardhan.</b>
              Search this name in NandiSearch and follow the records to uncover the remaining family members.
            </span>
          </div>
          <div className="tutorial-steps">
            <article><b>01</b><div><strong>Search the archive</strong><p>Open NandiSearch and search for a person, company, school, publication or event. Search results are leads; open the source to discover what it actually records.</p></div></article>
            <article><b>02</b><div><strong>Read and collect evidence</strong><p>Opened sources stay in Evidence. Names become available when a source mentions them. Books and periodicals are added to their collections when opened.</p></div></article>
            <article><b>03</b><div><strong>Collect photographs</strong><p>Click an individual portrait inside a source to save it to Photos. A notification confirms the save. The original photograph remains in its document.</p></div></article>
            <article><b>04</b><div><strong>Complete each family position</strong><p>For every card, choose a name, an occupation and a collected photograph. The occupation menu is available from the beginning; use the records to decide which role belongs to each person.</p></div></article>
            <article><b>05</b><div><strong>Verify in groups of three</strong><p>There is no feedback for individual guesses. When three complete identities are correct at the same time, all three turn yellow and lock permanently.</p></div></article>
            <article><b>06</b><div><strong>Resolve the succession</strong><p>After all 36 positions are verified, open the Succession Dossier. Read the required records and submit the person who matches the founder’s designation.</p></div></article>
          </div>
          <div className="tutorial-controls"><strong>TREE CONTROLS</strong><span><kbd>Scroll</kbd> Zoom</span><span><kbd>Drag</kbd> Move around</span><span><kbd>Fit Tree</kbd> Show the whole tree</span><span><kbd>Full Screen</kbd> Expand the workspace</span></div>
          <div className="tutorial-footer"><span>Tip: generations run top to bottom. Sibling branches run oldest to youngest, left to right.</span><div><button type="button" className="tutorial-secondary" onClick={closeTutorial}>CLOSE GUIDE</button><button type="button" className="tutorial-primary" onClick={startTutorialSearch}><Search size={14}/> SEARCH DEVENDRA VARDHAN</button></div></div>
        </div>
      </section>
    </div>}
    {toast && <div className="retro-toast"><Check size={14}/>{toast}<button onClick={() => setToast("")}><X size={12}/></button></div>}
  </main>;
}

function LibrarySearch({ query, setQuery, books, onOpen }: { query: string; setQuery: (value: string) => void; books: EvidenceDocument[]; onOpen: (doc: EvidenceDocument) => void }) {
  const filtered = books.filter((doc) => !query || `${doc.title} ${doc.author ?? ""} ${doc.publisher} ${doc.summary}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="library-home"><div className="library-crest">▤</div><h2>NANDIPUR PUBLIC LIBRARY</h2><p>Online Catalogue · Books, memoirs, biographies and reference works</p><form className="old-search-form compact" onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()}><input value={query} onChange={(event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)} placeholder="Title, author or subject…"/><button type="submit"><Search size={14}/> Search</button></form><div className="library-index-note"><BookText size={16}/><span>The library index grows as books are discovered through NandiSearch; each opened title remains available in your collection.</span></div>{filtered.length ? <div className="library-book-list">{filtered.map((doc) => <EvidenceRow key={doc.id} doc={doc} onOpen={() => onOpen(doc)}/>)}</div> : <div className="library-no-results">{books.length ? "No titles match this search." : "No books have been added to your catalogue yet. Search NandiSearch for a book and open its record."}</div>}</div>;
}
