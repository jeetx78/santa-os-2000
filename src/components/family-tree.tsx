"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent, WheelEvent } from "react";
import { ImagePlus, X, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCcw, Users, CheckCircle2, Move } from "lucide-react";
import { directoryPeople, familyBranches, occupationOptions } from "@/data/family-tree";
import { evidence } from "@/data/evidence";
import type { PlacementField, TreePlacements } from "@/lib/types";

export interface CollectedPortrait {
  id: string;
  label: string;
  description: string;
  src: string;
  sourceDocId: string;
  sourceTitle: string;
  sourceDate: string;
}

const portraitCatalogue: CollectedPortrait[] = evidence.flatMap((doc) =>
  (doc.embeddedPhotos ?? []).map((photo) => ({
    ...photo,
    sourceDocId: doc.id,
    sourceTitle: doc.title,
    sourceDate: doc.dateLabel
  }))
);

const blank = { personId: null, portraitId: null, occupation: null };

function shortMarriageLabel(label?: string) {
  if (!label) return "MARRIED";
  const years = label.match(/(?:19|20)\d{2}/g) ?? [];
  if (label.toLowerCase().includes("divorced")) {
    return years.length > 1 ? `DIV. ${years[0]}–${years[years.length - 1]}` : `DIVORCED ${years[0] ?? ""}`;
  }
  return `MARRIED ${years[years.length - 1] ?? ""}`.trim();
}

type SlotProps = {
  slotId: string;
  relation: string;
  placements: TreePlacements;
  unlockedPersonIds: string[];
  unlockedOccupationIds: string[];
  unlockedPersonNames: Record<string, string>;
  unlockedOccupationValues: Record<string, string>;
  collectedPortraits: CollectedPortrait[];
  verified: boolean;
  onPlace: (slotId: string, field: PlacementField, value: string) => void;
  onChoosePortrait: (slotId: string) => void;
  onClear: (slotId: string, field: PlacementField) => void;
};

function PersonCard({ slotId, relation, placements, unlockedPersonIds, unlockedOccupationIds, unlockedPersonNames, unlockedOccupationValues, collectedPortraits, verified, onPlace, onChoosePortrait, onClear }: SlotProps) {
  const placement = placements[slotId] ?? blank;
  const person = directoryPeople.find((item) => item.id === placement.personId);
  const portrait = collectedPortraits.find((item) => item.id === placement.portraitId);
  const hasAssignment = Boolean(placement.personId || placement.portraitId || placement.occupation);
  const people = directoryPeople.filter((item) => unlockedPersonIds.includes(item.id));
  const unlockedOccupations = [...new Set([...occupationOptions, ...Object.values(unlockedOccupationValues).filter((value) => value && value !== "Unknown")])].sort((a,b) => a.localeCompare(b));
  return (
    <article className={`genealogy-card ${verified ? "genealogy-card-verified" : ""}`}>
      <div className="genealogy-card-top"><span>FAMILY POSITION</span><span>{verified ? "VERIFIED" : hasAssignment ? "IN PROGRESS" : "EMPTY"}</span></div>
      <button type="button" className={`genealogy-photo ${portrait ? "has-photo" : ""}`} onClick={() => !verified && onChoosePortrait(slotId)} aria-label="Choose a collected photograph for this family position" disabled={verified}>
        {portrait ? <img src={portrait.src} alt={portrait.label} /> : <><ImagePlus size={21} /><small>{verified ? "LOCKED" : "ADD PORTRAIT"}</small></>}
      </button>
      <div className="genealogy-fields">
        <label>
          <span>NAME</span>
          <select aria-label="Name for this family position" value={placement.personId ?? ""} disabled={verified} onChange={(event: ChangeEvent<HTMLSelectElement>) => onPlace(slotId, "personId", event.target.value)}>
            <option value="">(Select name)</option>
            {people.map((item) => <option value={item.id} key={item.id}>{unlockedPersonNames[item.id] ?? item.name}</option>)}
          </select>
        </label>
        <label>
          <span>OCCUPATION</span>
          <select aria-label="Occupation for this family position" value={placement.occupation ?? ""} disabled={verified} onChange={(event: ChangeEvent<HTMLSelectElement>) => onPlace(slotId, "occupation", event.target.value)}>
            <option value="">(Select role)</option>
            {unlockedOccupations.map((occupation) => <option value={occupation} key={occupation}>{occupation}</option>)}
          </select>
        </label>
      </div>
      {verified ? <div className="genealogy-verified-mark"><CheckCircle2 size={12}/> VERIFIED · LOCKED</div> : (person || portrait || placement.occupation) ? (
        <button className="genealogy-clear" type="button" onClick={() => { onClear(slotId, "personId"); onClear(slotId, "portraitId"); onClear(slotId, "occupation"); }} title="Clear this family position"><X size={11} /> Clear</button>
      ) : null}
    </article>
  );
}

export default function FamilyTree({
  placements, collectedPhotoIds, unlockedPersonIds, unlockedOccupationIds, unlockedPersonNames, unlockedOccupationValues, verifiedSlotIds, onPlace, onClear, onReset
}: {
  placements: TreePlacements;
  collectedPhotoIds: string[];
  unlockedPersonIds: string[];
  unlockedOccupationIds: string[];
  unlockedPersonNames: Record<string, string>;
  unlockedOccupationValues: Record<string, string>;
  verifiedSlotIds: string[];
  onPlace: (slotId: string, field: PlacementField, value: string) => void;
  onClear: (slotId: string, field: PlacementField) => void;
  onReset: () => void;
}) {
  const [photoSlot, setPhotoSlot] = useState<string | null>(null);
  const [zoom, setZoom] = useState(62);
  const [showFullTree, setShowFullTree] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const collectedPortraits = useMemo(() => portraitCatalogue.filter((portrait) => collectedPhotoIds.includes(portrait.id)), [collectedPhotoIds]);
  const placedPeople = Object.values(placements).filter((item) => item.personId).length;
  const placedPhotos = Object.values(placements).filter((item) => item.portraitId).length;
  const placedOccupations = Object.values(placements).filter((item) => item.occupation).length;
  const verifiedCount = verifiedSlotIds.length;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setShowFullTree(false); setPhotoSlot(null); setDragging(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function onPanStart(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("button, select, input, textarea, label, a")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPanMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const start = dragStart.current;
    setPan({ x: start.panX + event.clientX - start.x, y: start.panY + event.clientY - start.y });
  }
  function onPanEnd() { dragStart.current = null; setDragging(false); }
  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    setZoom((value) => Math.max(36, Math.min(105, value + (event.deltaY < 0 ? 3 : -3))));
  }
  function fitTree() {
    const viewport = viewportRef.current;
    const canvas = viewport?.querySelector<HTMLElement>(".genealogy-canvas");
    if (!viewport || !canvas) { setZoom(62); setPan({ x: 0, y: 0 }); return; }
    const widthScale = ((viewport.clientWidth - 36) / Math.max(canvas.offsetWidth, 1)) * 100;
    const heightScale = ((viewport.clientHeight - 36) / Math.max(canvas.offsetHeight, 1)) * 100;
    setZoom(Math.max(36, Math.min(105, Math.floor(Math.min(widthScale, heightScale)))));
    setPan({ x: 0, y: 0 });
  }
  function renderSlot(slotId: string, relation: string) {
    return <PersonCard key={slotId} slotId={slotId} relation={relation} placements={placements} unlockedPersonIds={unlockedPersonIds} unlockedOccupationIds={unlockedOccupationIds} unlockedPersonNames={unlockedPersonNames} unlockedOccupationValues={unlockedOccupationValues} collectedPortraits={collectedPortraits} verified={verifiedSlotIds.includes(slotId)} onPlace={onPlace} onChoosePortrait={setPhotoSlot} onClear={onClear} />;
  }

  return (
    <div className={`tree-app ${showFullTree ? "tree-app-fullscreen" : ""}`}>
      <div className="tree-app-toolbar">
        <div className="tree-toolbar-caption"><Users size={14}/> VARDHAN FAMILY REGISTER <span>·</span> 4 GENERATIONS <span>·</span> 36 POSITIONS <span>·</span> {verifiedCount}/36 VERIFIED</div>
        <div className="tree-toolbar-actions">
          <button type="button" onClick={() => setZoom((value) => Math.max(36, value - 5))} title="Zoom out"><ZoomOut size={14}/></button>
          <span>{zoom}%</span>
          <button type="button" onClick={() => setZoom((value) => Math.min(105, value + 5))} title="Zoom in"><ZoomIn size={14}/></button>
          <button type="button" onClick={fitTree}>FIT TREE</button>
          <button type="button" onClick={() => setShowFullTree((value) => !value)} title="Toggle full screen">{showFullTree ? <Minimize2 size={14}/> : <Maximize2 size={14}/>} {showFullTree ? " EXIT FULL SCREEN" : " FULL SCREEN"}</button>
          <button type="button" onClick={() => { if (window.confirm("Clear all unverified tree selections? Verified identities will remain locked.")) onReset(); }}><RotateCcw size={13}/> RESET</button>
        </div>
      </div>
      <div className="tree-legend-row">
        <span><i className="line-sample blood"/> Biological descent</span>
        <span><i className="line-sample marriage"/> Marriage</span>
        <span><i className="line-sample divorced"/> Former marriage</span>
        <span className="tree-help-text"><Move size={12}/> Read top to bottom · drag to move · scroll to zoom · partner cards share a row.</span>
      </div>
      <div className="tree-reading-guide">FOUNDERS <b>↓</b> THEIR CHILDREN + SPOUSES <b>↓</b> GRANDCHILDREN + SPOUSES <b>↓</b> GREAT-GRANDCHILDREN <span>All 36 positions are shown; empty cards are intentionally unfilled.</span></div>
      <div ref={viewportRef} className={`genealogy-viewport ${dragging ? "is-dragging" : ""}`} onPointerDown={onPanStart} onPointerMove={onPanMove} onPointerUp={onPanEnd} onPointerCancel={onPanEnd} onWheel={onWheel}>
        <div className="genealogy-canvas" style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom / 100})`, transformOrigin: "top left" }}>
          <div className="generation-title">GENERATION I · FOUNDERS</div>
          <div className="founder-couple">
            {renderSlot("S01", "Family member")}
            <div className="genealogy-union"><span>1942 · MARRIED</span><i/></div>
            {renderSlot("S02", "Family member")}
          </div>
          <div className="founder-trunk"/><div className="branch-rail"/>
          <div className="generation-title generation-two-title">GENERATION II · FOUR FAMILY BRANCHES</div>
          <div className="genealogy-branches">
            {familyBranches.map((branch, branchIndex) => (
              <section className="genealogy-branch" key={branch.id}>
                <div className="branch-nameplate">FAMILY BRANCH {String.fromCharCode(65 + branchIndex)}</div>
                <div className="branch-level-heading">GENERATION II · CHILD + SPOUSE(S)</div>
                <div className="branch-parent-area">
                  <div className="branch-person-main">{renderSlot(branch.head, "Family member")}</div>
                  <div className="branch-spouse-list">
                    {branch.spouses.map((spouse) => (
                      <div className="branch-spouse" key={spouse.id}>
                        <div className={`spouse-connector ${spouse.label.toLowerCase().includes("divorced") ? "broken" : ""}`} title={spouse.label}><span>{shortMarriageLabel(spouse.label)}</span><i/></div>
                        {renderSlot(spouse.id, "Family member")}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="branch-descendant-line"/>
                <div className="branch-level-heading">GENERATION III · CHILDREN + SPOUSES</div>
                <div className="branch-unions">
                  {branch.unions.map((unit, index) => (
                    <div className="genealogy-union-family" key={`${branch.id}-${unit.people[0]}-${index}`}>
                      <div className="union-pair-row">
                        {renderSlot(unit.people[0], "Family member")}
                        {unit.people[1] && <>
                          <div className="small-marriage-link" title={unit.label ?? "Marriage"}><span>×</span><small>{shortMarriageLabel(unit.label)}</small></div>
                          {renderSlot(unit.people[1], "Family member")}
                        </>}
                      </div>
                      {unit.child && <>
                        <div className="child-connector"/>
                        <div className="generation-four-label">GENERATION IV</div>
                        {renderSlot(unit.child, "Family member")}
                      </>}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="genealogy-footer">THE MONSOON LEDGER · NANDIPUR · PRIVATE FAMILY REGISTER</div>
        </div>
      </div>
      <div className="tree-statusline">36 visible positions · {unlockedPersonIds.length} names discovered · {occupationOptions.length + Object.values(unlockedOccupationValues).filter((v) => v && v !== "Unknown").length} roles available · {placedPeople} names placed · {placedPhotos} photographs placed · {placedOccupations} occupations placed · {collectedPortraits.length} photographs collected · {verifiedCount} permanently verified</div>
      {photoSlot && (
        <div className="photo-folder-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPhotoSlot(null); }}>
          <section className="photo-folder-window" role="dialog" aria-modal="true" aria-labelledby="photo-folder-title">
            <div className="photo-folder-titlebar"><span id="photo-folder-title">PHOTOS — SELECT A COLLECTED PORTRAIT</span><button onClick={() => setPhotoSlot(null)} aria-label="Close photo folder"><X size={15}/></button></div>
            <div className="photo-folder-path">MY RESEARCH / COLLECTED PHOTOGRAPHS / SELECT FOR FAMILY POSITION</div>
            {collectedPortraits.length ? <div className="photo-folder-grid">{collectedPortraits.map((portrait) => {
              const used = Object.entries(placements).some(([id, placement]) => id !== photoSlot && placement.portraitId === portrait.id);
              return <button className="photo-folder-item" key={portrait.id} onClick={() => { onPlace(photoSlot, "portraitId", portrait.id); setPhotoSlot(null); }}><img src={portrait.src} alt={portrait.label}/><strong>{portrait.label}</strong><small>{portrait.sourceDocId} · {portrait.sourceDate}</small><em>{used ? "ALREADY PLACED · REASSIGN" : "CLICK TO PLACE"}</em></button>;
            })}</div> : <div className="photo-folder-empty"><ImagePlus size={32}/><strong>This folder is empty.</strong><p>Open a source photograph in the archive, then click an individual face to extract it into Photos. The original photograph stays in its publication.</p></div>}
            <div className="photo-folder-footer"><span>{collectedPortraits.length} PORTRAITS COLLECTED</span><button onClick={() => setPhotoSlot(null)}>CANCEL</button></div>
          </section>
        </div>
      )}
    </div>
  );
}
