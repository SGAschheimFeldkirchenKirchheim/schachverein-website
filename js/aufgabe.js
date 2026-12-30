/* SG AFK – Taktikaufgaben in Berichten.
   <figure class="pz ta" data-aufgabe='{"id":"2026/derby/aufgabe1","pgn":"[FEN \"…\"] [Aufgabe \"…\"] 1. Txe5 (1. Dh7+ …) Dxe5 2. …"}'></figure>
   Die PGN enthält die Lösung: Hauptvariante = erwartete Züge, Varianten in Klammern = ebenfalls richtige Züge
   (beim eigenen Zug) bzw. andere Verteidigungen (beim Gegnerzug, gespielt wird die Hauptvariante).
   Kopfzeilen: [FEN] Stellung, [Aufgabe] Frage (optional), [Erklaerung] Text zur Lösung (optional).
   Lösen dürfen nur angemeldete Mitglieder (Apps Script, typ "a_..."); Gäste sehen Brett und Lösung.
   Wird auch vom Bericht-Editor benutzt (import("./aufgabe.js") -> aufgabe). */
import { Chessground } from "../lib/partien/chessground.min.js";
import { Chess } from "../lib/partien/chess.js";
import { baum, kopfDaten, zeigeSan } from "./partie.js";

// ---------- Einstellungen ----------
const GEGNER_MS = 450;        // so lange wartet der Gegnerzug
const FALSCH_MS = 700;        // so lange bleibt ein falscher Zug stehen
// -----------------------------------

const EN = document.documentElement.lang === "en";
const T = EN ? {
  titel: "Tactics puzzle", weiss: "White to move", schwarz: "Black to move", loesung: "Show solution", ausblenden: "Hide solution",
  nochmal: "Try again", deinZug: "Your move.", richtig: "Correct – keep going!", falsch: "Not quite – try again.", geloest: "Solved!",
  schon: "You already solved this one.", anmelden: "Log in to solve", gast: "Members can solve the puzzle on the board.",
  vorschau: "Preview – try the solution here.", geloestVon: (n) => `solved by ${n} member${n === 1 ? "" : "s"}`, keine: "no solution entered",
  rang: "Leaderboard", monat: "This month", gesamt: "All time", rangGast: "Members can see the leaderboard after logging in.",
  rangLeer: "Nobody has solved a puzzle yet.", punkte: "pts", rangInfo: "1 point per solved puzzle, +1 if solved on the first try.",
  ichPlatz: (n) => `You are #${n}.`, geloestKurz: (g, e) => `${g} solved · ${e} first try`,
} : {
  titel: "Taktikaufgabe", weiss: "Weiß am Zug", schwarz: "Schwarz am Zug", loesung: "Lösung zeigen", ausblenden: "Lösung ausblenden",
  nochmal: "Nochmal", deinZug: "Du bist am Zug.", richtig: "Richtig – weiter!", falsch: "Leider nicht – versuch's nochmal.", geloest: "Gelöst!",
  schon: "Die hast du schon gelöst.", anmelden: "Zum Lösen anmelden", gast: "Angemeldete Mitglieder können die Aufgabe direkt auf dem Brett lösen.",
  vorschau: "Vorschau – hier kannst du die Lösung ausprobieren.", geloestVon: (n) => `von ${n} Mitglied${n === 1 ? "" : "ern"} gelöst`, keine: "keine Lösung eingetragen",
  rang: "Rangliste", monat: "Diesen Monat", gesamt: "Gesamt", rangGast: "Die Rangliste sehen angemeldete Mitglieder.",
  rangLeer: "Noch hat niemand eine Aufgabe gelöst.", punkte: "Pkt.", rangInfo: "1 Punkt je gelöste Aufgabe, +1 wenn im ersten Versuch richtig.",
  ichPlatz: (n) => `Du bist auf Platz ${n}.`, geloestKurz: (g, e) => `${g} gelöst · ${e} im 1. Versuch`,
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- Mitgliederbereich (konto.js) ----------
function konto() {
  return new Promise((ok) => {
    if (window.AFK_KONTO) return ok(window.AFK_KONTO);
    let n = 0;
    const t = setInterval(() => { if (window.AFK_KONTO || ++n > 60) { clearInterval(t); ok(window.AFK_KONTO || null); } }, 100);
  });
}
// Ein Abruf für alle Aufgaben der Seite
let STATUS = null;
function status() {
  if (!STATUS) STATUS = konto().then((k) => {
    const ids = [...document.querySelectorAll("[data-aufgabe]:not([data-vorschau])")].map((el) => { try { return JSON.parse(el.getAttribute("data-aufgabe")).id; } catch (e) { return null; } }).filter(Boolean);
    if (!k || !ids.length) return { k, a: {} };
    return k.api("a_status", { ids }).then((r) => ({ k, a: (r && r.ok && r.aufgaben) || {} }));
  });
  return STATUS;
}

// Lösung als Text: Hauptvariante fett, Varianten in Klammern
function loesungHtml(haupt) {
  function linie(zuege, start) {
    let h = "", nr = true;
    zuege.forEach((z) => {
      h += (z.farbe === "w" ? `${z.nr}. ` : nr ? `${z.nr}… ` : "") + esc(zeigeSan(z.san)) + esc(z.nag) + " ";
      nr = false;
      if (z.kommentar) { h += `<span class="pz-kom">${esc(z.kommentar)}</span> `; nr = true; }
      z.varianten.forEach((v) => { h += `<span class="pz-var">(${linie(v.zuege).trim()})</span> `; nr = true; });
    });
    return h;
  }
  return `<b>${linie(haupt).trim()}</b>`;
}

export function aufgabe(el, optionen = {}) {
  if (el.__ta) el.__ta();
  let cfg = {};
  try { cfg = JSON.parse(el.getAttribute("data-aufgabe")); } catch (e) { return; }
  const kopf = kopfDaten(cfg.pgn || "");
  let startFen;
  try { startFen = kopf.FEN; new Chess(startFen); } catch (e) { el.innerHTML = `<p class="ta-fehler">${esc(T.keine)}</p>`; return; }
  const { haupt, vorab } = baum(cfg.pgn || "", startFen);
  const weiss = startFen.split(" ")[1] !== "b";
  const ich = weiss ? "white" : "black";
  const erklaerung = (kopf.Erklaerung || kopf.Erklärung || "").trim() || vorab || "";
  const vorschau = !!optionen.vorschau;

  el.classList.add("pz", "ta");
  el.innerHTML = `
    <div class="ta-kopf"><b class="ta-titel">${T.titel}</b><span class="ta-am"><span class="pz-f ${weiss ? "w" : "b"}"></span>${weiss ? T.weiss : T.schwarz}</span>
      <span class="ta-zahl"></span>${kopf.Aufgabe ? `<p class="ta-frage">${esc(kopf.Aufgabe)}</p>` : ""}</div>
    <div class="ta-rumpf">
      <div class="pz-brettrahmen"><div class="pz-brett"></div></div>
      <div class="ta-seite">
        <p class="ta-status" role="status" aria-live="polite"></p>
        <div class="ta-knoepfe"><button type="button" class="kt-btn ta-anmelden" hidden>${T.anmelden}</button>
          <button type="button" data-a="nochmal" hidden>${T.nochmal}</button>
          <button type="button" data-a="loesung">${T.loesung}</button></div>
        <div class="ta-loesung" hidden><p class="ta-zuege">${haupt.length ? loesungHtml(haupt) : esc(T.keine)}</p>
          ${erklaerung ? `<p class="ta-erkl">${esc(erklaerung)}</p>` : ""}
          <a class="pz-li" target="_blank" rel="noopener" href="https://lichess.org/analysis/standard/${startFen.replace(/ /g, "_")}">${EN ? "Analyse on Lichess" : "Auf Lichess analysieren"} ↗</a></div>
      </div>
    </div>`;
  const brett = el.querySelector(".pz-brett"), statusEl = el.querySelector(".ta-status");
  const cg = Chessground(brett, { coordinates: true, fen: startFen, orientation: ich, turnColor: ich,
    animation: { duration: 200 }, premovable: { enabled: false }, draggable: { showGhost: true },
    movable: { free: false, color: undefined, dests: new Map(), showDests: true } });
  const ro = new ResizeObserver(() => cg.redrawAll());
  ro.observe(brett);
  let timer = null;
  el.__ta = () => { clearTimeout(timer); ro.disconnect(); cg.destroy(); };

  // Spielstand: aktuelle Linie und Index des nächsten erwarteten Zugs
  let linie = haupt, i = 0, fen = startFen, fertig = false, fehler = false, darf = false, schonGeloest = false, gezeigt = false;
  let melden = () => {};                           // Ergebnis an den Server (nur angemeldet)

  function meldung(text, art) { statusEl.textContent = text; statusEl.className = "ta-status " + (art || ""); }
  function ziehbar() {
    if (!darf || fertig || !linie[i]) { cg.set({ movable: { color: undefined, dests: new Map() } }); return; }
    const dests = new Map();
    new Chess(fen).moves({ verbose: true }).forEach((m) => { if (!dests.has(m.from)) dests.set(m.from, []); dests.get(m.from).push(m.to); });
    cg.set({ fen, turnColor: ich, movable: { color: ich, dests } });
  }
  function stellen(z) {
    fen = z.fen;
    cg.set({ fen, lastMove: [z.from, z.to], check: /[+#]$/.test(z.san), turnColor: z.farbe === "w" ? "black" : "white" });
  }
  function neu() {
    clearTimeout(timer);
    linie = haupt; i = 0; fen = startFen; fertig = false;
    cg.set({ fen, lastMove: undefined, check: false, turnColor: ich });
    el.querySelector("[data-a=nochmal]").hidden = true;
    meldung(darf ? (schonGeloest ? T.schon + " " + T.deinZug : T.deinZug) : "", "");
    ziehbar();
  }
  function geloest() {
    fertig = true;
    ziehbar();
    meldung(T.geloest, "gut");
    el.classList.remove("ta-jubel"); void el.offsetWidth; el.classList.add("ta-jubel");
    el.querySelector("[data-a=nochmal]").hidden = false;
    // nach dem Lösen Lösung und Erklärung gleich aufklappen
    el.querySelector(".ta-loesung").hidden = false;
    el.querySelector("[data-a=loesung]").textContent = T.ausblenden;
    if (!schonGeloest && !gezeigt) melden("geloest", !fehler);
    schonGeloest = true;
  }
  function gegnerZug() {
    const z = linie[i];
    if (!z) return geloest();
    timer = setTimeout(() => {
      stellen(z); i++;
      if (!linie[i]) return geloest();
      meldung(T.richtig, "gut");
      ziehbar();
    }, GEGNER_MS);
  }
  cg.set({ movable: { events: { after: (von, nach) => {
    if (fertig || !linie[i]) return;
    // erlaubt: der Zug der Linie oder der erste Zug einer ihrer Varianten
    const kandidaten = [{ l: linie, j: i }, ...linie[i].varianten.map((v) => ({ l: v.zuege, j: 0 }))];
    const treffer = kandidaten.find((c) => c.l[c.j] && c.l[c.j].from === von && c.l[c.j].to === nach);
    if (treffer) {
      linie = treffer.l; i = treffer.j;
      stellen(linie[i]); i++;
      cg.set({ movable: { color: undefined, dests: new Map() } });
      if (!linie[i]) return geloest();
      meldung(T.richtig, "gut");
      return gegnerZug();
    }
    if (!fehler && !schonGeloest && !gezeigt) melden("falsch", false);
    fehler = true;
    meldung(T.falsch, "schlecht");
    cg.set({ movable: { color: undefined, dests: new Map() } });
    timer = setTimeout(() => { cg.set({ fen, lastMove: undefined }); ziehbar(); }, FALSCH_MS);
  } } } });

  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    if (b.dataset.a === "nochmal") return neu();
    if (b.dataset.a === "loesung") {
      const box = el.querySelector(".ta-loesung"), auf = box.hidden;
      box.hidden = !auf;
      b.textContent = auf ? T.ausblenden : T.loesung;
      if (auf && darf && !fertig && !schonGeloest && !gezeigt) { gezeigt = true; melden("gezeigt", false); }
    }
  });

  // Vorschau im Editor: immer lösbar, nichts wird gemeldet
  if (vorschau) { darf = true; neu(); meldung(T.vorschau, ""); return; }
  meldung("", "");
  status().then(({ k, a }) => {
    if (!document.contains(el)) return;
    const s = a[cfg.id] || {};
    const zahl = el.querySelector(".ta-zahl");
    const zeigeZahl = (n) => { zahl.textContent = n ? T.geloestVon(n) : ""; };
    zeigeZahl(s.n || 0);
    if (!k || !k.token()) {
      meldung(T.gast, "info");
      const knopf = el.querySelector(".ta-anmelden");
      knopf.hidden = !k;
      knopf.addEventListener("click", () => k.fenster("login"));
      return;
    }
    darf = true;
    schonGeloest = !!(s.ich && s.ich.g);
    melden = (art, fehlerfrei) => k.api("a_ergebnis", { id: cfg.id, art, fehlerfrei }).then((r) => {
      if (r && r.ok) { zeigeZahl(r.n); if (art === "geloest") document.dispatchEvent(new CustomEvent("afk-aufgabe-geloest")); }
    });
    neu();
  });
}

// ---------- Rangliste (Startseite): <div data-rangliste></div> ----------
export function rangliste(el) {
  konto().then((k) => {
    if (!k || !k.token()) {
      el.innerHTML = `<p class="ta-rang-gast">${T.rangGast}</p>` + (k ? `<button type="button" class="kt-btn ta-anmelden">${T.anmelden}</button>` : "");
      const b = el.querySelector(".ta-anmelden"); if (b) b.addEventListener("click", () => k.fenster("login"));
      return;
    }
    let art = "monat", daten = null;
    function zeichnen() {
      const liste = daten[art] || [];
      const platz = daten.ich && daten.ich[art];
      el.innerHTML = `<div class="ta-rang-reiter" role="tablist">
          <button type="button" role="tab" data-r="monat" aria-selected="${art === "monat"}">${T.monat}</button>
          <button type="button" role="tab" data-r="gesamt" aria-selected="${art === "gesamt"}">${T.gesamt}</button></div>` +
        (liste.length ? `<ol class="ta-rang-liste">${liste.map((x) => `<li${x.ich ? ' class="ich"' : ""}>
            <span class="ta-rang-name" translate="no">${esc(x.name)}</span>
            <span class="ta-rang-wert" title="${esc(T.geloestKurz(x.g, x.e))}">${x.p} ${T.punkte}</span></li>`).join("")}</ol>`
          : `<p class="ta-rang-leer">${T.rangLeer}</p>`) +
        `<p class="ta-rang-info">${platz && platz > liste.length ? T.ichPlatz(platz) + " " : ""}${T.rangInfo}</p>`;
      el.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => { art = b.dataset.r; zeichnen(); }));
    }
    function laden() {
      k.api("a_rangliste", {}).then((r) => { if (r && r.ok) { daten = r; zeichnen(); } });
    }
    laden();
    document.addEventListener("afk-aufgabe-geloest", () => setTimeout(laden, 500));
  });
}

document.querySelectorAll("[data-aufgabe]:not([data-vorschau])").forEach((el) => aufgabe(el));
document.querySelectorAll("[data-rangliste]").forEach((el) => rangliste(el));
