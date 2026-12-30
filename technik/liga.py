"""
Mannschaften: Übersicht (mannschaften.html), eine Seite pro Team (afk-1.html ...)
und die "Letzten Ergebnisse" auf der Startseite.

Die Daten (mannschaften/*.json) schreibt der Tabellenrechner (py main.py website).
Darin steht SEINE Wertung nach TO §15, nicht die Tabelle vom Schachbezirk.
build_site.py ruft lade_teams(), uebersicht_seite(), team_seite() und ticker_html() auf.
"""

import glob
import vorstand  # Mannschaftsführer (vorstand.py)
from urllib.parse import quote

import partien  # Reiter "Partien" (Partie-Viewer)
import prognose
import spieler as spielerseiten  # Spielerseiten (spieler/<name>.html)
import aufstellung as auf        # Meldelisten mit Ergebnissen + Einsatz-Prognose (Einstellungen dort)
import re
import html
import json
import sperre  # "Nur für Mitglieder" (Prognose, Rechner, Prep)
import os
from datetime import date, datetime, timedelta

# ==========================================
# EINSTELLUNGEN
# ==========================================
DATEN_ORDNER = "mannschaften"
SEITE = "{slug}.html"           # Dateiname der Team-Seite; slug aus "AFK 1" -> "afk-1"
DEZIMAL = ","                   # "." -> 3.5   |   "," -> 3,5
BP_IMMER_NACHKOMMA = True       # Brettpunkte in Tabellen immer mit Nachkommastelle (6.0, 6.5)

# Bretter pro Spielklasse. Gilt, solange in einer Liga noch kein Ergebnis steht
# (danach wird die Zahl aus den Ergebnissen erkannt). Einmal pflegen, gilt für alle Ligen & Saisons.
BRETTER = {
    "Bezirksliga": 8,
    "A-Klasse": 8,
    "B-Klasse": 7,
    "C-Klasse": 6,
    "D-Klasse": 6,
    "E-Klasse": 4,
    "1. Jugend-Bezirksliga": 4,
    "U20 Landesliga Süd": 4,
}
BRETTER_STANDARD = 8            # falls die Klasse oben fehlt

# Eigener (langer) Vereinsname in Tabellen -> kürzer; None = unverändert
#   {nr}   Mannschaftsnummer aus dem Namen beim Bezirk ("SG Aschheim/... 1" -> "1"; ohne Nummer leer)
#   {kurz} Name der Mannschaft auf der Website ("AFK 1", "Senioren")
EIGENER_NAME = "SG AFK {nr}"   # AFK 1-6; Jugend/Senioren heißen "AFK U14", "AFK Senioren" (eigen_kurz)
EIGEN_RE = re.compile(r"aschh|a-f-k|\bafk\b", re.I)   # erkennt die eigene Mannschaft, wenn "eigen" fehlt


def eigen_kurz(d):
    """Name der eigenen Mannschaft in Tabellen: "AFK 1" bzw. "AFK U14"."""
    return d["kurz"] if d["kurz"].startswith("AFK") else f"AFK {d['kurz']}"

# Reiter auf der Team-Seite (Reihenfolge = Anzeige; Eintrag löschen = Reiter weg)
REITER = [
    ("tabelle", "Tabelle"),
    ("aufstellung", "Aufstellung"),  # Meldeliste mit Ergebnissen je Runde (ohne Meldeliste: Spielerstatistik)
    ("spiele", "Unsere Spiele"),
    ("partien", "Partien"),          # nur wenn Partien hochgeladen sind (Ligamanager), siehe partien.py
    # ("gegner", "Gegner"),          # Kacheln aller Gegner – steckt jetzt in "Unsere Spiele" (Platz, Ø, Team-Fenster)
    ("spieltage", "Spieltage"),
    ("verlauf", "Verlauf"),
    ("prognose", "Prognose"),        # Simulation Saisonende (prognose.py), nur laufende Saison
    # ("saisons", "Saisons"),        # früher: Platz aller Saisons – jetzt in der Geschichte (Link unter den Saison-Knöpfen)
    ("rechner", "Tabellenrechner"),  # nicht in abgeschlossenen Saisons
]
NICHT_IM_ARCHIV = {"rechner", "prognose"}        # Reiter, die es in alten Saisons nicht gibt

# Zusätzliche Karten ohne Liga-Daten (nur in der Übersicht)
EXTRA_KARTEN = [
    {"name": "Jugendmannschaften", "kurz": "Jugend", "klasse": "Jugendrunden",
     "text": "Liga wird nachgetragen.", "url": None},
]

# Bretter: DWZ hinter dem Namen anzeigen; Namen anklicken
DWZ_AN_BRETTERN = True          # False = keine DWZ an den Brettern
GEGNER_VERLINKEN = True         # Gegner -> eigene Spielerkarte (spielerkarten/<liga>.json vom Tabellenrechner)
KARTEN_ORDNER = "spielerkarten"
SPIELER_SEITEN = set()          # setzt build_site.py (eigene Spieler mit Spielerseite)
WURZEL = ""                     # Weg zur Website-Wurzel; build_site.py setzt "../../" für Archivseiten
VEREIN_INDEX = {}               # build_site.py: Mannschaften der aktuellen Saison nach Verein (Prognose)

# Vorbereitung: Knopf neben jedem Gegner-Spieler (Aufstellungs-Fenster + voraussichtliche Aufstellung).
# {nach} / {vor} = Nachname / Vorname, klein, Leerzeichen -> "-". None = kein Knopf.
VORBEREITUNG_URL = "https://players.chessbase.com/en/player/{nach}_{vor}"
VORBEREITUNG_TEXT = "Partien bei ChessBase"
# Zweiter Knopf: kopiert "Vorname Nachname" in die Zwischenablage und öffnet die ChessBase-Datenbank;
# dort ins Suchfeld "Quick Search" mit Strg+V einfügen. None = kein zweiter Knopf.
DATENBANK_URL = "https://database.chessbase.com/"
DATENBANK_ZEICHEN = "DB"
DATENBANK_TEXT = "Name kopieren und ChessBase-Datenbank öffnen (dort mit Strg+V suchen)"
ARCHIV_HINWEIS = "Archiv – abgeschlossene Saison {saison}."

TICKER_TITEL = "Letzte Ergebnisse"
ERGEBNIS_TEXT = {"s": "Sieg", "u": "Unentschieden", "n": "Niederlage"}
KEIN_TEAM = "spielfrei"

# Aufstellungs-Fenster: Gegner je Runde unter der Rundennummer
#   Kürzel automatisch: Vorsätze (SG, TSV, 1., ...) weg, erstes Wort gekürzt ("TSV Solln 1" -> "Solln").
#   Mannschaftsnummer nur beim eigenen Verein ("AFK 2") und wenn ein Verein mehrfach in der Liga ist
#   ("Bayern 7" / "Bayern 8").
#   Feste Kürzel in gegner_kuerzel.json, Verein ohne Nummer: {"SC Roter Turm München": "R. Turm", ...}
GEGNER_KUERZEL_DATEI = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "daten", "gegner_kuerzel.json")
KUERZEL_VORSAETZE = {"sg", "sc", "sv", "tsv", "fc", "sk", "msa", "tus", "tv", "esv", "psv", "sf", "ssc", "sgem",
                     "schachclub", "schachfreunde", "schachklub", "schachverein", "schachgemeinschaft", "schachtreff"}
KUERZEL_LAENGE = 12             # max. Buchstaben des Namensteils
GEGEN_UNS_TEXT = "gegen uns"
# Ergebnis unter dem Gegnerkürzel, immer aus Sicht der Mannschaft im Fenster (nicht des Gegners)
ERGEBNIS_KURZ = {"s": "S", "u": "U", "n": "N"}   # "" = nur Ergebnis ohne Buchstaben
MANNSCHAFT_ZEILE = False        # zusätzlich Zeile "Mannschaft" unter der Tabelle (doppelt zum Kopf)    # Tooltip-Zusatz der hervorgehobenen Spalte (Kampf gegen die eigene Mannschaft)


# ==========================================
# HILFSFUNKTIONEN
# ==========================================
def esc(x):
    return html.escape(str(x if x is not None else ""))


def zahl(x, fest=False):
    """3.0 -> '3' (fest: '3.0'), 3.5 -> '3.5'"""
    if x is None:
        return ""
    text = f"{x:.1f}" if fest or x % 1 else str(int(x))
    return text.replace(".", DEZIMAL)


def bp(x):
    return zahl(x, BP_IMMER_NACHKOMMA)


def stand_text(iso):
    try:
        return datetime.fromisoformat(iso).strftime("%d.%m.%Y, %H:%M Uhr")
    except (TypeError, ValueError):
        return ""


def seite_datei(d):
    return SEITE.format(slug=d["kurz"].lower().replace(" ", "-"))


# ==========================================
# DATEN
# ==========================================
def bretter_aus_ergebnissen(d):
    """Höchste Summe der Brettpunkte eines gespielten Kampfes (None, wenn noch nichts gespielt)."""
    summen = [m["bh"] + m["bg"] for m in d.get("matches", []) if m.get("gesp") and not m.get("sf")]
    return int(max(summen)) if summen and max(summen) > 0 else None


def bretter_bestimmen(d):
    """Ergebnisse > Tabelle BRETTER (nach Klasse) > Angabe vom Tabellenrechner > BRETTER_STANDARD."""
    return (bretter_aus_ergebnissen(d) or BRETTER.get(d.get("klasse", "").strip())
            or d.get("bretter") or BRETTER_STANDARD)


def lade_teams(ordner=DATEN_ORDNER):
    teams = []
    for pfad in sorted(glob.glob(os.path.join(ordner, "*.json"))):
        try:
            with open(pfad, encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError) as e:
            print(f"Hinweis: {pfad} nicht lesbar ({e})")
            continue
        if d.get("version") != 1 or d.get("tabelle") is None:
            continue
        if d.get("eigen") is None:                # z. B. Jugend beim Bezirk: "SG Aschh./F./K."
            d["eigen"] = next((int(t) for t, n in d.get("teams", {}).items() if EIGEN_RE.search(n or "")), None)
        if EIGENER_NAME and d.get("eigen") is not None:
            original = d["teams"].get(str(d["eigen"]), "")
            d["eigen_name"] = original          # Originalname (z. B. für den LigaOrakel-Link)
            nr = re.search(r"(\d+)\s*$", original)
            d["teams"][str(d["eigen"])] = (EIGENER_NAME.format(kurz=d["kurz"], nr=nr.group(1) if nr else "").strip()
                                           if d["kurz"].startswith("AFK") else eigen_kurz(d))
        d.setdefault("runden_tabellen", {})
        d["bretter"] = bretter_bestimmen(d)
        teams.append(d)
    teams.sort(key=lambda d: (len(d["key"]), d["key"]))
    return teams


def name_von(d, tlnr):
    return d["teams"].get(str(tlnr), f"Team {tlnr}") if tlnr is not None else KEIN_TEAM


def sicht(d, m):
    """Aus Sicht der eigenen Mannschaft: (heim?, gegner, eigene BP, gegner BP, 's'/'u'/'n'/None)"""
    heim = m["h"] == d["eigen"]
    gegner = name_von(d, m["g"] if heim else m["h"])
    if not m["gesp"]:
        return heim, gegner, None, None, None
    mein, sein = (m["bh"], m["bg"]) if heim else (m["bg"], m["bh"])
    haelfte = (d["bretter"] or (mein + sein)) / 2
    art = "s" if mein > haelfte else "u" if mein == haelfte else "n"
    return heim, gegner, mein, sein, art


def eigene_spiele(d):
    return [m for m in d["matches"] if d["eigen"] in (m["h"], m["g"])]


def letztes_spiel(d):
    gespielt = [m for m in eigene_spiele(d) if m["gesp"] and not m.get("sf")]
    return gespielt[-1] if gespielt else None


def naechstes_spiel(d):
    return next((m for m in eigene_spiele(d) if not m["gesp"]), None)


def eigene_zeile(d, tabelle=None):
    return next((r for r in (tabelle or d["tabelle"]) if r["tlnr"] == d["eigen"]), None)


# ==========================================
# BAUSTEINE
# ==========================================
def ergebnis_badge(art, mein, sein):
    if art is None:
        return '<span class="erg erg-offen">offen</span>'
    return f'<span class="erg erg-{art}" title="{ERGEBNIS_TEXT[art]}">{zahl(mein)} : {zahl(sein)}</span>'


def spiel_text(d, m):
    if m.get("sf"):
        return KEIN_TEAM
    heim, gegner, *_ = sicht(d, m)
    return f'{"vs." if heim else "bei"} {esc(gegner)}'


def tabelle_html(d, tabelle, mit_delta=None):
    """mit_delta: {tlnr: Platz vorher} -> ▲▼ anzeigen"""
    n = len(tabelle)
    zeilen = []
    for i, r in enumerate(tabelle):
        klassen = []
        if r["tlnr"] == d["eigen"]:
            klassen.append("eigen")
        if d.get("auf") and i < d["auf"]:
            klassen.append("auf")
        if d.get("ab") and i >= n - d["ab"]:
            klassen.append("ab")
        auf, ab = d.get("auf") or 0, d.get("ab") or 0
        if d.get("auf_evtl") and auf <= i < auf + d["auf_evtl"]:
            klassen.append("auf-evtl")
        if d.get("ab_evtl") and n - ab - d["ab_evtl"] <= i < n - ab:
            klassen.append("ab-evtl")
        if (d.get("auf") and i == d["auf"]) or (d.get("ab") and i == n - d["ab"]):
            klassen.append("trenn")
        cls = f' class="{" ".join(klassen)}"' if klassen else ""
        delta = ""
        if mit_delta is not None:
            v = mit_delta.get(r["tlnr"], r["platz"]) - r["platz"]
            delta = (f'<span class="delta hoch">▲{v}</span>' if v > 0 else
                     f'<span class="delta runter">▼{-v}</span>' if v < 0 else "")
            delta = f"<td>{delta}</td>"
        zeilen.append(
            f'<tr{cls}><td>{r["platz"]}</td>{delta}<td class="name">{team_knopf(d, r["tlnr"])}{schnitt_html(d, r["tlnr"])}</td>'
            f'<td>{r["sp"]}</td><td><strong>{r["mp"]}</strong></td><td>{bp(r["bp"])}</td>'
            f'<td class="neben">{r["siege"]}</td><td class="neben">{r["gp"]}</td></tr>')
    delta_kopf = "<th></th>" if mit_delta is not None else ""
    return f"""
      <div class="tab-wrap"><table class="liga-tab">
        <thead><tr><th>Rg</th>{delta_kopf}<th class="name">Mannschaft</th><th title="Spiele">Sp</th>
          <th title="Mannschaftspunkte">MP</th><th title="Brettpunkte">BP</th>
          <th class="neben" title="Mannschaftssiege">Siege</th><th class="neben" title="Gewinnpartien">GewP</th></tr></thead>
        <tbody>{"".join(zeilen)}</tbody>
      </table></div>{auf_ab_legende(d)}"""


def dwz_schnitt(d, tlnr):
    """Ø DWZ wie beim Schachbezirk: alle Stammspieler der Meldeliste mit DWZ (ohne Stamm-Angabe: die ersten Bretter)."""
    kader = kader_von(d, tlnr)
    werte = [p["dwz"] for p in kader if p.get("stamm") and p.get("dwz")]
    if not werte and not any("stamm" in p for p in kader):
        werte = [p["dwz"] for p in kader[:d.get("bretter") or 8] if p.get("dwz")]
    return round(sum(werte) / len(werte)) if werte else None


def schnitt_html(d, tlnr):
    w = dwz_schnitt(d, tlnr)
    return f' <span class="dwz-schnitt" title="Ø DWZ der Stammspieler">({w})</span>' if w else ""


def kader_von(d, tlnr):
    return (d.get("kader_alle") or {}).get(str(tlnr)) or (d.get("kader") if tlnr == d.get("eigen") else None) or []


def team_knopf(d, tlnr):
    """Mannschaftsname; mit Meldeliste als Knopf, der das Aufstellungs-Fenster öffnet."""
    if not kader_von(d, tlnr):
        return esc(name_von(d, tlnr))
    return (f'<button type="button" class="team-knopf" data-tlnr="{tlnr}" '
            f'title="Aufstellung anzeigen">{esc(name_von(d, tlnr))}</button>')


def team_url(d, tlnr):
    url = d.get("url_team") or ""
    return re.sub(r"tlnr=\d+", f"tlnr={tlnr}", url) if "tlnr=" in url else None


_KUERZEL_FEST = None


def _teile(name):
    """'TSV Solln 1' -> ('TSV Solln', '1'); ohne Nummer -> (name, '')"""
    m = re.fullmatch(r"(.*?)\s+(\d+)", name.strip())
    return (m.group(1), m.group(2)) if m else (name.strip(), "")


def gegner_kuerzel(name, mit_nummer=False):
    """Kurzname fürs Aufstellungs-Fenster (fest aus gegner_kuerzel.json, sonst automatisch)."""
    global _KUERZEL_FEST
    if _KUERZEL_FEST is None:
        try:
            with open(GEGNER_KUERZEL_DATEI, encoding="utf-8") as f:
                _KUERZEL_FEST = json.load(f)
        except (OSError, ValueError):
            _KUERZEL_FEST = {}
    if name in _KUERZEL_FEST:                       # ganzer Name = genau so, keine Nummer anhängen
        return _KUERZEL_FEST[name]
    verein, nr = _teile(name)
    if verein in _KUERZEL_FEST:
        wort = _KUERZEL_FEST[verein]
    else:
        woerter = verein.replace("/", " ").split()
        kern = [w for w in woerter if w.lower().rstrip(".") not in KUERZEL_VORSAETZE
                and not re.fullmatch(r"\d+\.?", w)] or woerter
        wort = kern[0] if kern else verein
        if len(wort) > KUERZEL_LAENGE:
            wort = wort[:KUERZEL_LAENGE - 1] + "."
    return f"{wort} {nr}".strip() if mit_nummer else wort


def mit_nummer_noetig(d, tlnr):
    """Nummer zeigen: eigener Verein immer, sonst nur wenn der Verein mehrfach in der Liga ist."""
    verein = _teile(name_von(d, tlnr))[0]
    if verein == _teile(name_von(d, d.get("eigen")))[0]:
        return True
    return sum(_teile(n)[0] == verein for n in d["teams"].values()) > 1


def halb(x):
    """4.5 -> '4½', 4.0 -> '4', 0.5 -> '½'"""
    ganz, rest = int(x), x - int(x)
    return (str(ganz) if ganz or not rest else "") + ("½" if rest else "")


def runden_gegner(d, tlnr):
    """-> {Runde: {'name', 'kurz', 'gesp', 'mein', 'sein', 'art', 'sf', 'uns'}} aus Sicht von tlnr."""
    aus = {}
    for m in d.get("matches", []):
        if tlnr not in (m["h"], m["g"]):
            continue
        if m.get("sf"):
            aus[m["r"]] = {"name": KEIN_TEAM, "kurz": "frei", "gesp": False, "art": None, "sf": True, "uns": False}
            continue
        heim = m["h"] == tlnr
        geg = m["g"] if heim else m["h"]
        e = {"name": name_von(d, geg), "kurz": gegner_kuerzel(name_von(d, geg), mit_nummer_noetig(d, geg)), "gesp": bool(m["gesp"]),
             "heim": heim, "art": None, "sf": False, "uns": geg == d.get("eigen")}
        if m["gesp"]:
            mein, sein = (m["bh"], m["bg"]) if heim else (m["bg"], m["bh"])
            haelfte = (d["bretter"] or (mein + sein)) / 2
            e.update(mein=mein, sein=sein,
                     art="s" if mein > haelfte else "u" if mein == haelfte else "n")
        aus[m["r"]] = e
    return aus


FEST_DATEI = "daten/festgespielt.json"   # vom Tabellenrechner (festspielen.py): Einsätze "höher" der Spieler unserer Gegner
_FEST = None


def fest_von(d, tlnr):
    """{Name: {'n', 'gesperrt', 'wo'}} für die Meldeliste dieser Mannschaft (leer im Archiv / ohne Datei)."""
    global _FEST
    if d.get("archiv"):
        return {}
    if _FEST is None:
        try:
            with open(FEST_DATEI, encoding="utf-8") as f:
                _FEST = json.load(f)
        except (OSError, ValueError):
            _FEST = {}
    return ((_FEST.get("ligen") or {}).get(str(d.get("liga"))) or {}).get(str(tlnr)) or {}


def fest_html(d, tlnr, name):
    """Kleines Etikett hinter dem Namen: '2× höher' / '3× höher' (nächster Einsatz oben macht fest) / 'gesperrt'."""
    s = fest_von(d, tlnr).get(name)
    if not s:
        return ""
    grenze = s.get("g") or (_FEST or {}).get("grenze", 3)
    wo = ", ".join(f"{k} {v}×" for k, v in s["wo"].items())
    if s["gesperrt"]:
        tip = f"Festgespielt: {s['n']}× in höheren Mannschaften ({wo}) – darf hier nicht mehr spielen"
        return _fest_knopf(name, s, "fest-tag gesperrt", "gesperrt", tip)
    rest = grenze - s["n"]
    tip = (f"{s['n']}× in höheren Mannschaften ({wo}) – "
           + ("der nächste Einsatz dort macht ihn hier fest" if rest == 0 else f"noch {rest + 1}× bis festgespielt"))
    return _fest_knopf(name, s, "fest-tag" + (" knapp" if rest == 0 else ""), f"{s['n']}× höher", tip)


_FEST_NR = [0]


def _fest_knopf(name, s, klasse, text, tip):
    """Etikett als Knopf: Klick öffnet ein kleines Feld mit den einzelnen Einsätzen (Runde, Team, Gegner, Link zum Prüfen)."""
    liste = s.get("e") or []
    if not liste:                                    # alte festgespielt.json ohne Einzeleinsätze: nur Tooltip
        return f' <span class="{klasse}" title="{esc(tip)}">{text}</span>'
    _FEST_NR[0] += 1
    pid = f"fest-{_FEST_NR[0]}"
    zeilen = "".join(
        f'<tr><td>R{esc(str(r))}</td><td>{esc(team)}</td><td>{("Br. " + esc(str(br))) if br else ""}</td>'
        f'<td>{esc(geg) or "–"}</td><td><b>{esc(erg)}</b></td>'
        f'<td>{f"""<a href="{esc(url)}" target="_blank" rel="noopener">prüfen ↗</a>""" if url else ""}</td></tr>'
        for r, team, br, geg, erg, url in liste)
    grenze = s.get("g") or 3
    unten = (f"Mehr als {grenze} Einsätze in höheren Mannschaften → festgespielt." if s["gesperrt"]
             else f"Ab dem {grenze + 1}. Einsatz oben ist er hier festgespielt.")
    return (f' <button type="button" class="{klasse} fest-knopf" title="{esc(tip)} – klicken für Details" popovertarget="{pid}">{text}</button>'
            f'<div popover id="{pid}" class="fest-pop"><b>{esc(name)}</b> – {s["n"]}× in höheren Mannschaften'
            f'<table class="fest-pop-tab"><tbody>{zeilen}</tbody></table>'
            f'<p class="klein">{unten}</p><button type="button" class="fest-zu" popovertarget="{pid}" popovertargetaction="hide">Schließen</button></div>')


FEST_HINWEIS = ("„gesperrt“ = festgespielt (mehr als {g} Einsätze in höheren Mannschaften{q}) – fällt aus der Prognose. "
                "„2× höher“ usw. = so oft schon oben eingesetzt, auch in Landes-/Regionalligen.")


def fest_hinweis(d, tlnr):
    f = fest_von(d, tlnr)
    if not f:
        return ""
    g = next(iter(f.values())).get("g", 3)
    return FEST_HINWEIS.format(g=g, q=", Jugendordnung § 21" if g == 2 else ", TO § 26")


def _prognose(d, tlnr, heim="auto"):
    """-> ({Name: p}, {neue Spieler}) für ein Spiel. heim = Spielort dieses Spiels aus Sicht von tlnr
    ("auto" = nächstes Spiel). Spätere Runden nutzen dieselben Daten – nur der Spielort ist ein anderer."""
    verein = auf.andere_teams(VEREIN_INDEX, d, tlnr) if VEREIN_INDEX else None
    gesperrt = {n for n, s in fest_von(d, tlnr).items() if s.get("gesperrt")}   # Festgespielte dürfen nicht spielen
    kader = [k for k in kader_von(d, tlnr) if k["name"] not in gesperrt]
    p, neu = auf.prognose(d, tlnr, d.get("historie_ereignisse") or [], d.get("bretter") or 0,
                          naechst_heim=heim, kader=kader, verein=verein)
    p.update({n: 0.0 for n in gesperrt if any(k["name"] == n for k in kader_von(d, tlnr))})
    return p, neu


# Kopiert den Namen und zeigt kurz "Name kopiert"; der Link öffnet danach normal die Datenbank
DATENBANK_JS = ("var a=this;try{navigator.clipboard.writeText(a.dataset.name)}catch(e){}"
                "a.classList.add('kopiert');setTimeout(function(){a.classList.remove('kopiert')},1800)")


def vorbereitung_html(k):
    """Kleiner Link zu den Partien des Spielers (Profil bei ChessBase)."""
    if not VORBEREITUNG_URL:
        return ""
    roh = k.get("roh") or ""
    if "," in roh:
        nach, _, vor = roh.partition(",")
    else:                                   # ältere Daten ohne "roh": letztes Wort = Nachname
        vor, _, nach = k["name"].strip().rpartition(" ")
    teil = lambda x: quote(re.sub(r"\s+", "-", x.strip().lower()))
    if not nach.strip():
        return ""
    url = VORBEREITUNG_URL.format(nach=teil(nach), vor=teil(vor.split()[0] if vor.split() else ""))
    knopf = (f' <a class="vorb" href="{esc(url)}" target="_blank" rel="noopener" '
             f'title="{esc(VORBEREITUNG_TEXT)}" aria-label="{esc(VORBEREITUNG_TEXT)}">♞</a>')
    if DATENBANK_URL:
        name = f"{vor.strip()} {nach.strip()}".strip()
        knopf += (f' <a class="vorb vorb-db" href="{esc(DATENBANK_URL)}" target="_blank" rel="noopener" '
                  f'data-name="{esc(name)}" onclick="{DATENBANK_JS}" '
                  f'title="{esc(DATENBANK_TEXT)}" aria-label="{esc(DATENBANK_TEXT)}">{esc(DATENBANK_ZEICHEN)}</a>')
    return f'<span class="ms-zelle">{knopf}</span>' if sperre.an("prep") else knopf   # Gäste: nur ein Schloss


def chance_html(p, neu=False):
    if neu:
        return '<span class="chance neu" title="noch keine Einsätze bekannt">neu</span>'
    pr = round(100 * p)
    return f'<span class="chance" style="--p:{pr}%">{pr} %</span>'


def aufstellung_tabelle(d, tlnr):
    """Meldeliste wie beim Bezirk: Nr, Stamm, Name, DWZ, Ergebnis je Runde, Pkt, Spl +
    eigene Mannschaft: Einsätze (gespielt / Runden) | Gegner: Prognose fürs nächste Spiel."""
    eigen = tlnr == d.get("eigen")
    kader = list(kader_von(d, tlnr))
    runden, res = auf.ergebnisse(d, tlnr)
    namen = {k["name"] for k in kader}
    kader += [{"name": n, "nr": None, "ersatz": True} for n in res if n not in namen]
    p, neu = ({}, set()) if eigen or d.get("archiv") else _prognose(d, tlnr)
    alle_runden = range(1, (d.get("runden") or max(runden, default=0)) + 1)
    geg = runden_gegner(d, tlnr)
    uns_cls = lambda r: " gg-uns" if not eigen and geg.get(r, {}).get("uns") else ""
    zeilen = []
    for k in kader:
        rs = res.get(k["name"], {})
        pkt = sum(x["p"] for x in rs.values() if x["p"] is not None)
        spl = sum(1 for x in rs.values() if x["p"] is not None)
        zellen = "".join(f'<td class="neben rd-erg{" kl" if rs.get(r, {}).get("t") in ("+", "–") else ""}'
                         f'{uns_cls(r)}">{rs.get(r, {}).get("t", "")}</td>' for r in alle_runden)
        if eigen:
            name = spieler_html(k["name"], None, None, True) + fest_html(d, tlnr, k["name"])
            letzte = f'<td>{sum(1 for x in rs.values() if x["e"])}/{len(runden)}</td>' if runden else "<td>–</td>"
        else:
            name = karten_knopf(esc(k["name"]), k.get("url")) + vorbereitung_html(k) + fest_html(d, tlnr, k["name"])
            letzte = f'<td>{chance_html(p[k["name"]], k["name"] in neu)}</td>' if k["name"] in p else "<td></td>"
        titel = f'<span class="titel">{esc(k["titel"])}</span> ' if k.get("titel") else ""
        cls = ' class="ersatz"' if k.get("ersatz") else ""
        zeilen.append(f'<tr{cls}><td>{k.get("nr") or "–"}</td><td class="neben">{"x" if k.get("stamm") else ""}</td>'
                      f'<td class="name">{titel}{name}</td><td>{k.get("dwz") or ""}</td>{zellen}'
                      f'<td>{zahl(pkt) if spl else ""}</td><td>{spl or ""}</td>{letzte}</tr>')
    rkopf = "".join(f'<th class="neben{uns_cls(r)}">{r}</th>' for r in alle_runden)

    def gkopf(r):
        g = geg.get(r)
        if not g:
            return f'<th class="neben rd-geg{uns_cls(r)}"></th>'
        tip = g["name"] if g["sf"] else f'R{r}: {"vs." if g.get("heim") else "bei"} {g["name"]}'
        if g["art"]:
            tip += (f' – {zahl(g["mein"])} : {zahl(g["sein"])} '
                    f'({ERGEBNIS_TEXT[g["art"]]} für {name_von(d, tlnr)})')
        if g["uns"] and not eigen:
            tip += f" – {GEGEN_UNS_TEXT}"
        offen = "" if g["gesp"] else " offen"
        erg = ""
        if g["art"]:
            erg = f'<span class="rd-k-erg">{ERGEBNIS_KURZ.get(g["art"], "")} {halb(g["mein"])}:{halb(g["sein"])}</span>'
        return (f'<th class="neben rd-geg{offen}{uns_cls(r)}" tabindex="0" '
                f'title="{esc(tip)}" data-tip="{esc(tip)}"><span translate="no">{esc(g["kurz"])}</span>{erg}</th>')

    def ergebnis(r):
        g = geg.get(r)
        if not g or not g["art"]:
            return f'<td class="neben{uns_cls(r)}"></td>'
        return (f'<td class="neben{uns_cls(r)}"><span class="rd-mk erg-{g["art"]}" title="{ERGEBNIS_TEXT[g["art"]]}">'
                f'{zahl(g["mein"])}–{zahl(g["sein"])}</span></td>')

    gzeile = "".join(gkopf(r) for r in alle_runden)
    fuss = ""
    if MANNSCHAFT_ZEILE and any(g["art"] for g in geg.values()):
        rest = 3 if (eigen or p) else 2
        fuss = (f'<tfoot><tr class="mk-zeile"><td></td><td class="neben"></td><td class="name">Mannschaft</td><td></td>'
                f'{"".join(ergebnis(r) for r in alle_runden)}{"<td></td>" * rest}</tr></tfoot>')
    leer = '<th></th><th class="neben"></th><th class="name"></th><th></th>'
    rest_kopf = "<th></th>" * (3 if (eigen or p) else 2)
    letzte_kopf = ('<th title="gespielte Runden von bisher gespielten Runden">Einsätze</th>' if eigen else
                   "" if not p else '<th title="geschätzte Wahrscheinlichkeit für einen Einsatz im nächsten Spiel">Prognose</th>')
    return f"""
      <div class="tab-wrap"><table class="liga-tab aufst">
        <thead><tr><th>Nr</th><th class="neben" title="Stammspieler">St</th><th class="name">Name</th><th>DWZ</th>
          {rkopf}<th title="Punkte">Pkt</th><th title="gespielte Partien">Spl</th>{letzte_kopf}</tr>
          <tr class="geg-zeile">{leer}{gzeile}{rest_kopf}</tr></thead>
        <tbody>{"".join(zeilen)}</tbody>{fuss}
      </table></div>"""


LEGENDE_RUNDEN = ("Unter der Runde steht der Gegner und das Ergebnis aus Sicht dieser Mannschaft "
                  "(S Sieg, U Unentschieden, N Niederlage); orange Spalte = Spiel gegen uns. ")
LEGENDE_EIGEN = ("<strong>Einsätze</strong> = gespielte Runden von bisher gespielten Runden "
                 "(kein Prozent, keine Prognose).")
LEGENDE_GEGNER = ("<strong>Prognose</strong> = geschätzte Wahrscheinlichkeit, dass der Spieler im nächsten "
                  "Spiel dabei ist – aus seinen Einsätzen (letzte Runden zählen mehr als frühere, frühere Saisons "
                  "weniger, Heim/Auswärts berücksichtigt). <strong>neu</strong> = noch keine Einsätze bekannt. "
                  "Nur eine Statistik.")


VARIANTEN = 3                   # so viele wahrscheinlichste Aufstellungen im Team-Fenster (gegen uns)


def vorschau_html(d, tlnr, heim="auto", spaeter=False):
    """Die wahrscheinlichsten Aufstellungen einer Mannschaft in einem offenen Spiel (Brettfolge = Meldereihenfolge).
    spaeter = nicht das nächste Spiel (Hinweis, dass bis dahin noch Runden dazwischen liegen)."""
    kader, n = kader_von(d, tlnr), d.get("bretter") or 0
    if not kader or not n or d.get("archiv"):
        return ""
    p, neu = _prognose(d, tlnr, heim)
    varianten = auf.top_aufstellungen(kader, p, n, VARIANTEN)
    if not varianten:
        return ""
    erste = {k["name"] for k in varianten[0][1]}
    erste_liste = varianten[0][1]
    spalten = []
    for i, (wk, liste) in enumerate(varianten, 1):
        # wer fehlt gegenüber der wahrscheinlichsten (in Brettfolge), der Reihe nach den Neuen zugeordnet
        namen = {k["name"] for k in liste}
        raus = [k["name"] for k in erste_liste if k["name"] not in namen]
        rein = [k["name"] for k in liste if k["name"] not in erste]
        fuer = dict(zip(rein, raus))
        dwz = [k["dwz"] for k in liste if k.get("dwz")]
        schnitt = f"Ø {round(sum(dwz) / len(dwz))}" if dwz else ""
        zeilen = []
        for b, k in enumerate(liste, 1):
            titel = f'<span class="titel">{esc(k["titel"])}</span> ' if k.get("titel") else ""
            anders = i > 1 and k["name"] not in erste
            chance = chance_html(p.get(k["name"], 0), k["name"] in neu) if i == 1 else ""
            ersetzt = (f'<span class="fuer">⇄ für {esc(fuer[k["name"]])}</span>'
                       if anders and k["name"] in fuer else "")
            cls = ' class="anders"' if anders else ""
            zeilen.append(f'<tr{cls}><td>{b}</td>'
                          f'<td class="name">{titel}{esc(k["name"])}{vorbereitung_html(k)}{ersetzt}</td>'
                          f'<td>{k.get("dwz") or ""}</td>'
                          f'<td>{chance}</td></tr>')
        spalten.append(f"""
          <div class="variante">
            <p class="v-kopf"><strong>{"Wahrscheinlichste" if i == 1 else f"Variante {i}"}</strong>
              <span class="klein">{round(100 * wk)} % · {schnitt}</span></p>
            <table class="bretter"><tbody>{"".join(zeilen)}</tbody></table>
          </div>""")
    return f"""
      <div class="vorschau">
        <p><strong>Voraussichtliche Aufstellung {esc(name_von(d, tlnr))}</strong>{
          ' <span class="klein">(Stand heute – bis zu diesem Spiel kommen noch Runden dazu, die Prognose wird dann genauer)</span>'
          if spaeter else ""}</p>
        <div class="varianten">{"".join(spalten)}</div>
        <p class="klein">Prozente oben = Wahrscheinlichkeit der ganzen Aufstellung (es gibt sehr viele mögliche,
          deshalb sind die Werte klein); markiert mit ⇄ = spielt in dieser Variante statt des genannten Spielers.
          {LEGENDE_GEGNER}</p>
      </div>"""


def offenes_gegen_uns(d, tlnr):
    """Nächstes offenes Spiel dieser Mannschaft gegen uns (oder None)."""
    if tlnr == d.get("eigen"):
        return None
    return next((m for m in eigene_spiele(d) if not m["gesp"] and not m.get("sf") and tlnr in (m["h"], m["g"])), None)


def termin_lang(m):
    """'Freitag, 19.03.2027 · 19:30 Uhr' (ohne Datum vom Bezirk: '')."""
    dt = m.get("dt") or ""
    try:
        t = datetime.strptime(dt[:10], "%Y-%m-%d")
    except ValueError:
        return ""
    tage = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]
    uhr = f" · {dt[11:16]} Uhr" if len(dt) >= 16 else ""
    return f"{tage[t.weekday()]}, {t.day:02d}.{t.month:02d}.{t.year}{uhr}"


PREP_LEGENDE = ('<p class="klein prep-legende"><span class="vorb-zeichen">♞</span> = Partien des Spielers bei ChessBase · '
                '<span class="vorb-zeichen vorb-db-z">DB</span> = Name kopieren und in der ChessBase-Datenbank suchen</p>')


def erwartet_html(d, tlnr):
    """Box im Team-Fenster: die VARIANTEN wahrscheinlichsten Aufstellungen gegen uns (Brettfolge = Meldeliste).
    Nur wenn noch ein Spiel gegen uns offen ist."""
    m = offenes_gegen_uns(d, tlnr)
    kader, n = kader_von(d, tlnr), d.get("bretter") or 0
    if not m or not kader or not n or d.get("archiv"):
        return ""
    p, neu = _prognose(d, tlnr, heim=m["h"] == tlnr)
    varianten = auf.top_aufstellungen(kader, p, n, VARIANTEN)
    if not varianten:
        return ""
    erste_liste = varianten[0][1]
    erste = {k["name"] for k in erste_liste}
    spalten = []
    for i, (_, liste) in enumerate(varianten, 1):
        namen = {k["name"] for k in liste}
        fuer = dict(zip([k["name"] for k in liste if k["name"] not in erste],
                        [k["name"] for k in erste_liste if k["name"] not in namen]))
        dwz = [k["dwz"] for k in liste if k.get("dwz")]
        schnitt = f"Ø {round(sum(dwz) / len(dwz))}" if dwz else ""
        zeilen = []
        for b, k in enumerate(liste, 1):
            titel = f'<span class="titel">{esc(k["titel"])}</span> ' if k.get("titel") else ""
            anders = i > 1 and k["name"] not in erste
            chance = chance_html(p.get(k["name"], 0), k["name"] in neu) if i == 1 else ""
            ersetzt = f'<span class="fuer">⇄ für {esc(fuer[k["name"]])}</span>' if anders and k["name"] in fuer else ""
            cls = ' class="anders"' if anders else ""
            zeilen.append(f'<tr{cls}><td>{b}</td>'
                          f'<td class="name">{titel}{esc(k["name"])}{ersetzt}</td>'
                          f'<td class="prep">{vorbereitung_html(k)}</td>'
                          f'<td>{k.get("dwz") or ""}</td><td>{chance}</td></tr>')
        spalten.append(f"""
          <div class="variante">
            <p class="v-kopf"><strong>{"Wahrscheinlichste" if i == 1 else f"Variante {i}"}</strong>
              <span class="klein">{schnitt}</span></p>
            <table class="bretter"><tbody>{"".join(zeilen)}</tbody></table>
          </div>""")
    spaeter = m is not naechstes_spiel(d)
    return _prep_sperre(f"""
      <div class="erwartet">
        <p class="ew-kopf"><strong>Voraussichtliche Aufstellung gegen {esc(d["kurz"])}</strong>
          <span class="klein">{esc(termin_lang(m))}</span></p>
        {PREP_LEGENDE}
        <div class="varianten">{"".join(spalten)}</div>
        <p class="klein">Prozent = geschätzte Chance, dass der Spieler dabei ist (aus seinen bisherigen Einsätzen).
          ⇄ = spielt in dieser Variante statt des genannten Spielers{
          ". Bis zu diesem Spiel kommen noch Runden dazu, die Schätzung wird dann genauer" if spaeter else ""}.
          Nur eine Statistik.</p>
      </div>""")


def _prep_sperre(inhalt):
    return sperre.box(inhalt, "Die voraussichtliche Aufstellung", klein=True) if sperre.an("prep") else inhalt



def reiter_gegner(d):
    """Alle anderen Mannschaften der Liga als Kacheln; ein Klick öffnet das Team-Fenster."""
    if not d.get("kader_alle"):
        return ""
    platz = {r["tlnr"]: r["platz"] for r in d.get("tabelle") or []}
    naechst = naechstes_spiel(d)
    naechst_nr = None
    if naechst and not naechst.get("sf"):
        naechst_nr = naechst["g"] if naechst["h"] == d["eigen"] else naechst["h"]
    kacheln = []
    for t in d["teams"]:
        tlnr = int(t)
        if tlnr == d.get("eigen") or not kader_von(d, tlnr):
            continue
        spiele = [m for m in eigene_spiele(d) if tlnr in (m["h"], m["g"])]
        offen = next((m for m in spiele if not m["gesp"]), None)
        zeilen = []
        if tlnr in platz and d.get("aktuelle_runde"):
            zeilen.append(f"Platz {platz[tlnr]}")
        w = dwz_schnitt(d, tlnr)
        if w:
            zeilen.append(f"Ø {w}")
        info = " · ".join(zeilen)
        gegen = []
        for m in spiele:
            heim, _, mein, sein, art = sicht(d, m)
            if art:
                gegen.append(f'R{m["r"]} {ergebnis_badge(art, mein, sein)}')
            elif not m["gesp"]:
                gegen.append(f'R{m["r"]} {"H" if heim else "A"} · {spiel_datum(m)}')
        sort = (0 if tlnr == naechst_nr else 1 if offen else 2,
                (offen.get("dt") or "9") if offen else "", platz.get(tlnr, 99))
        marke = '<span class="g-marke">Nächster Gegner</span>' if tlnr == naechst_nr else ""
        kacheln.append((sort, f"""
          <button type="button" class="team-knopf g-kachel{" g-naechst" if tlnr == naechst_nr else ""}" data-tlnr="{tlnr}">
            {marke}<span class="g-name">{esc(name_von(d, tlnr))}</span>
            <span class="g-info">{info}</span>
            <span class="g-gegen">{" ".join(gegen) or "kein Spiel gegen uns"}</span>
          </button>"""))
    if not kacheln:
        return ""
    kacheln.sort(key=lambda x: x[0])
    return ('<p class="klein">Mannschaft antippen: Spiellokal, Kader mit Ergebnissen und – wenn das Spiel gegen uns '
            'noch offen ist – die voraussichtliche Aufstellung.</p>'
            f'<div class="g-grid">{"".join(k for _, k in kacheln)}</div>')


def reiter_aufstellung(d):
    if not d.get("kader"):
        return reiter_spieler(d)          # Archiv / ohne Meldeliste: Spielerstatistik wie bisher
    return (aufstellung_tabelle(d, d["eigen"]) +
            f'<p class="klein">{LEGENDE_EIGEN} Ergebnisse je Runde: 1 / ½ / 0, + / – kampflos. '
            f'Andere Mannschaften: in der Tabelle auf den Namen tippen.</p>')


def spiellokal_html(d, tlnr):
    """Spiellokal der Mannschaft (vom Bezirk) mit Link zu Google Maps."""
    lok = (d.get("lokale") or {}).get(str(tlnr))
    if not lok:
        return ""
    from urllib.parse import quote
    karte = lok.get("karte") or ", ".join(lok.get("zeilen", [])[:3])
    link = f"https://www.google.com/maps/search/?api=1&query={quote(karte)}" if karte else ""
    zeilen = lok.get("zeilen") or []
    text = (f"<b>{esc(zeilen[0])}</b>" + "".join(f"<br>{esc(z)}" for z in zeilen[1:])) if zeilen else ""
    heim = f'<div class="lok-heim">Heimspiele: {esc(lok["heim"])}</div>' if lok.get("heim") else ""
    knopf = (f'<a class="lok-karte" href="{esc(link)}" target="_blank" rel="noopener">In Google Maps öffnen ↗</a>'
             if link else "")
    return f'<div class="lok"><div class="lok-kopf">Spiellokal</div><div class="lok-text" translate="no">{text}</div>{heim}{knopf}</div>'


def aufstellungen_dialog(d):
    """Ein Fenster für alle Mannschaften der Liga; die Tabellen-Namen öffnen den passenden Teil."""
    if not d.get("kader_alle"):
        return ""
    bloecke = []
    for t in sorted(d["teams"], key=int):
        tlnr = int(t)
        if not kader_von(d, tlnr):
            continue
        eigen = tlnr == d.get("eigen")
        url = team_url(d, tlnr)
        link = (f'<a href="{esc(url)}" target="_blank" rel="noopener">Beim Schachbezirk ansehen ↗</a>'
                if url else "")
        legende = LEGENDE_EIGEN if eigen else LEGENDE_GEGNER
        bloecke.append(f"""
        <div class="auf-block" data-tlnr="{tlnr}" hidden>
          <h2>{esc(name_von(d, tlnr))}</h2>
          {spiellokal_html(d, tlnr)}
          {erwartet_html(d, tlnr)}
          {aufstellung_tabelle(d, tlnr)}
          <p class="klein">{LEGENDE_RUNDEN}{legende if (eigen or not d.get("archiv")) else ""} {link}</p>
          {f'<p class="klein">{fest_hinweis(d, tlnr)}</p>' if fest_von(d, tlnr) else ""}
        </div>""")
    return f"""
    <dialog class="auf-dialog" aria-label="Mannschaftsaufstellung">
      <form method="dialog"><button class="auf-zu" aria-label="Schließen">✕</button></form>
      {"".join(bloecke)}
    </dialog>
    <script>
    (function () {{
      var dlg = document.querySelector(".auf-dialog");
      if (!dlg || !dlg.showModal) return;
      document.querySelectorAll(".team-knopf").forEach(function (b) {{
        b.addEventListener("click", function (e) {{
          e.preventDefault(); e.stopPropagation();   // im aufklappbaren Spiel: nicht auf-/zuklappen
          dlg.querySelectorAll(".auf-block").forEach(function (x) {{ x.hidden = x.dataset.tlnr !== b.dataset.tlnr; }});
          dlg.showModal();
          dlg.scrollTop = 0;
        }});
      }});
      dlg.addEventListener("click", function (e) {{ if (e.target === dlg) dlg.close(); }});
      // Link aus dem Terminkalender: afk-2.html#spiele/gegner-12 -> Team-Fenster von Team 12 öffnen
      function ausAdresse() {{
        var m = location.hash.match(/gegner-(\\d+)/);
        var b = m && document.querySelector('.team-knopf[data-tlnr="' + m[1] + '"]');
        if (b) b.click();
      }}
      ausAdresse();
      window.addEventListener("hashchange", ausAdresse);
    }})();
    </script>"""


def spielerkarte_dialog(d):
    """Dialog + Skript: Spielerkarte eines fremden Spielers (Daten aus spielerkarten/<liga>.json, erst beim Klick geladen)."""
    if not _KARTEN:
        return ""
    url = f'{WURZEL}{KARTEN_ORDNER}/{d.get("liga")}.json'
    return f"""
    <dialog class="sp-karte-dlg" aria-label="Spielerkarte" data-url="{esc(url)}"
      data-vorb="{esc(VORBEREITUNG_URL or "")}" data-db="{esc(DATENBANK_URL or "")}">
      <form method="dialog"><button class="auf-zu" aria-label="Schließen">✕</button></form>
      <div class="sp-karte-inhalt"></div>
    </dialog>
    <script>
    (function () {{
      var dlg = document.querySelector(".sp-karte-dlg");
      if (!dlg || !dlg.showModal) return;
      var box = dlg.querySelector(".sp-karte-inhalt"), DATEN = null, laedt = null;
      var VORB = dlg.dataset.vorb, DB = dlg.dataset.db, DBJS = {json.dumps(DATENBANK_JS)};
      var SPERRE = {json.dumps(sperre.box("", "Spielerkarten", klein=True).replace('class="ms-sperre klein"', 'class="ms-sperre klein ms-nur-schloss"') if sperre.an("prep") else "")};
      var EN = document.documentElement.lang === "en";
      var T = EN ? {{ sp: "Plays for", keine: "No games this season yet.", br: "Bd.", fest: "Locked for", hoeher: "× in higher teams",
                     ab: "locked for {{t}} from the {{n}}. game", lm: "from the BSB league manager (matched by name)", partien: "Games", r: "Rd." }}
                 : {{ sp: "Spielt für", keine: "Diese Saison noch keine Einsätze.", br: "Br.", fest: "Festgespielt für", hoeher: "× in höheren Mannschaften",
                     ab: "ab dem {{n}}. Einsatz festgespielt für {{t}}", lm: "aus dem Ligamanager des BSB (nach Name zugeordnet)", partien: "Partien", r: "R" }};
      function esc(s) {{ return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {{ return {{"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}}[c]; }}); }}
      function teil(x) {{ return encodeURIComponent(String(x).trim().toLowerCase().replace(/\\s+/g, "-")); }}
      function prep(k) {{
        var roh = k.roh || "", nach, vor;
        if (roh.indexOf(",") >= 0) {{ nach = roh.slice(0, roh.indexOf(",")); vor = roh.slice(roh.indexOf(",") + 1); }}
        else {{ var p = k.n.trim().split(" "); nach = p.pop(); vor = p.join(" "); }}
        var h = "";
        if (VORB && nach.trim()) h += '<a class="vorb" href="' + esc(VORB.replace("{{nach}}", teil(nach)).replace("{{vor}}", teil(vor.trim().split(/\\s+/)[0] || ""))) +
          '" target="_blank" rel="noopener">♞ ' + T.partien + "</a>";
        if (DB) h += ' <a class="vorb vorb-db" href="' + esc(DB) + '" target="_blank" rel="noopener" data-name="' + esc((vor.trim() + " " + nach.trim()).trim()) +
          '" onclick="' + esc(DBJS) + '">DB</a>';
        return h;
      }}
      function zeichnen(pid) {{
        var k = DATEN && DATEN[pid];
        if (!k) {{ box.innerHTML = "<p>–</p>"; return; }}
        var f = k.f, tag = "";
        if (f) tag = f.gesperrt ? ' <span class="fest-tag gesperrt">' + (EN ? "locked" : "gesperrt") + "</span>"
          : ' <span class="fest-tag' + (f.n >= f.g ? " knapp" : "") + '">' + f.n + (EN ? "× higher" : "× höher") + "</span>";
        var teams = [], gesehen = {{}};
        k.e.forEach(function (e) {{ var key = e[2] + "|" + e[1]; if (!gesehen[key]) {{ gesehen[key] = 1; teams.push(esc(e[2]) + ' <span class="klein">(' + esc(e[1]) + ")</span>"); }} }});
        var h = "<h2>" + esc(k.n) + tag + '</h2><p class="klein">' + esc(k.t) + (k.dwz ? " · DWZ " + k.dwz : "") + "</p>";
        if (teams.length) h += "<p><b>" + T.sp + ":</b> " + teams.join(", ") + "</p>";
        if (k.e.length) {{
          h += '<table class="bretter sp-karte-tab"><tbody>' + k.e.map(function (e) {{
            var erg = e[6], cls = erg === "1" || erg === "+" ? "s" : erg === "0" || erg === "–" ? "n" : "r";
            return "<tr" + (e[7] ? ' class="lm" title="' + esc(T.lm) + '"' : "") + "><td>" + T.r + e[0] + "</td>" +
              '<td class="name">' + esc(e[2]) + '<br><span class="klein">' + esc(e[1]) + "</span></td>" +
              "<td>" + T.br + " " + esc(e[3]) + "</td>" +
              '<td class="name">' + esc(e[4]) + (e[5] ? ' <span class="dwz">' + e[5] + "</span>" : "") + "</td>" +
              '<td><span class="sk-erg ' + cls + '">' + esc(erg) + "</span></td></tr>";
          }}).join("") + "</tbody></table>";
        }} else h += '<p class="klein">' + T.keine + "</p>";
        if (f) {{
          var wo = Object.keys(f.wo).map(function (x) {{ return esc(x) + " " + f.wo[x] + "×"; }}).join(", ");
          h += '<p class="klein">' + (f.gesperrt ? "<b>" + T.fest + " " + esc(k.t) + "</b>: " : "") + f.n + T.hoeher + " (" + wo + ")" +
            (f.gesperrt ? "" : " – " + T.ab.replace("{{n}}", f.g + 1).replace("{{t}}", esc(k.t))) + "</p>";
        }}
        h += '<p class="sp-karte-prep">' + prep(k) + "</p>";
        box.innerHTML = h;
      }}
      function oeffnen(pid) {{
        box.innerHTML = '<p class="klein">…</p>';
        dlg.showModal();
        if (DATEN) return zeichnen(pid);
        laedt = laedt || fetch(dlg.dataset.url).then(function (r) {{ return r.json(); }});
        laedt.then(function (j) {{ DATEN = j; zeichnen(pid); }}).catch(function () {{ box.innerHTML = '<p class="klein">Nicht geladen.</p>'; laedt = null; }});
      }}
      document.addEventListener("click", function (e) {{
        var b = e.target.closest && e.target.closest(".sp-karte-knopf");
        if (!b) return;
        e.preventDefault(); e.stopPropagation();       // im aufklappbaren Spiel: nicht auf-/zuklappen
        if (SPERRE && !document.documentElement.classList.contains("ist-mitglied")) {{   // "Nur für Mitglieder" (sperre.py)
          box.innerHTML = SPERRE; dlg.showModal(); return;
        }}
        oeffnen(b.dataset.pid);
      }}, true);
      dlg.addEventListener("click", function (e) {{ if (e.target === dlg) dlg.close(); }});
    }})();
    </script>"""


def auf_ab_legende(d):
    """Kleine Erklärung der Platzfarben (nur die Stufen, die in dieser Liga vorkommen)."""
    teile = [(d.get("auf"), "l-auf", "Aufstieg"), (d.get("auf_evtl"), "l-auf-evtl", "evtl. Aufstieg"),
             (d.get("ab_evtl"), "l-ab-evtl", "evtl. Abstieg"), (d.get("ab"), "l-ab", "Abstieg")]
    spans = "".join(f'<span class="{k}">{t}</span>' for n, k, t in teile if n)
    return f'<p class="auf-ab-legende">{spans}</p>' if spans else ""


def brett_felder(b):
    """[Brett, Heim, Gast, Art, h, g, (DWZ H, DWZ G, Link H, Link G)] -> immer 10 Felder."""
    return (list(b) + [None] * 10)[:10]


_KARTEN = set()      # Spieler-IDs mit Spielerkarte für die gerade gebaute Mannschaftsseite


def karten_laden(d):
    """IDs der Spielerkarten dieser Liga (leer im Archiv / ohne Datei)."""
    global _KARTEN
    _KARTEN = set()
    if d.get("archiv") or not GEGNER_VERLINKEN:
        return
    try:
        with open(os.path.join(KARTEN_ORDNER, f'{d.get("liga")}.json'), encoding="utf-8") as f:
            _KARTEN = set(json.load(f))
    except (OSError, ValueError):
        pass


def spieler_id(url):
    m = re.search(r"zps=(\w+)&mglnr=(\d+)", url or "", re.I)
    return f"{m.group(1)}-{m.group(2)}" if m else None


def karten_knopf(text, url):
    """Fremder Spieler: Knopf für die Spielerkarte (ohne Karte: nur Text, kein Link zum Bezirk)."""
    pid = spieler_id(url)
    if pid and pid in _KARTEN:
        return f'<button type="button" class="sp-link sp-karte-knopf" data-pid="{pid}">{text}</button>'
    return text


def spieler_html(name, dwz, url, eigen, fett=False):
    """Name (eigene -> Spielerseite, Gegner -> Spielerkarte) + DWZ klein dahinter."""
    text = f"<strong>{esc(name)}</strong>" if fett else esc(name)
    seite = spielerseiten.seite(name) if eigen else None
    if seite in SPIELER_SEITEN:
        text = f'<a class="sp-link" href="{esc(WURZEL + seite)}">{text}</a>'
    elif not eigen and name.strip().lower() not in spielerseiten.KEIN_SPIELER:
        text = karten_knopf(text, url)
    if DWZ_AN_BRETTERN and dwz:
        text += f' <span class="dwz">{dwz}</span>'
    return text


def bretter_html(d, m):
    if not m.get("bretter"):
        return ""
    heim = m["h"] == d["eigen"]
    # ♞/DB beim Gegner (Daten aus seiner Meldeliste, sonst nur der Name)
    gegner_kader = {k["name"]: k for k in kader_von(d, m["g"] if heim else m["h"])}
    zeilen = []
    for b in m["bretter"]:
        brett, sp_h, sp_g, art, h, g, dh, dg, uh, ug = brett_felder(b)
        eigen, gegner = (sp_h, sp_g) if heim else (sp_g, sp_h)
        prep = ""
        if gegner and gegner.strip().lower() not in spielerseiten.KEIN_SPIELER:
            prep = vorbereitung_html(gegner_kader.get(gegner) or {"name": gegner})
        d_eigen, d_gegner, u_eigen, u_gegner = (dh, dg, uh, ug) if heim else (dg, dh, ug, uh)
        if art == "score":
            mein, sein = (h, g) if heim else (g, h)
            erg, cls = f"{zahl(mein)} – {zahl(sein)}", "s" if mein == 1 else "n" if mein == 0 else "u"
        elif art == "annulliert":
            erg, cls = "– / –", "n"
        else:
            gewonnen = (art == "forfeit_heim") == heim
            erg, cls = ("+ / –", "s") if gewonnen else ("– / +", "n")
        pid = partien.partie_id(d, m, brett)
        abspielen = (f' <a class="partie-link" href="#partien/{pid}" title="Partie nachspielen" '
                     f'aria-label="Partie nachspielen">▶</a>' if pid else "")
        zeilen.append(f'<tr><td>{brett}</td><td class="name">{spieler_html(eigen, d_eigen, u_eigen, True)}</td>'
                      f'<td><span class="erg erg-{cls} klein">{erg}</span>{abspielen}</td>'
                      f'<td class="name">{spieler_html(gegner, d_gegner, u_gegner, False)}</td>'
                      f'<td class="prep">{prep}</td></tr>')
    return f'<table class="bretter mit-prep"><tbody>{"".join(zeilen)}</tbody></table>'


def bretter_neutral_html(d, m):
    """Einzelergebnisse aus Heim-Sicht (für die Spieltags-Ansicht). Sieger fett."""
    if not m.get("bretter"):
        return ""
    zeilen = []
    for b in m["bretter"]:
        brett, sp_h, sp_g, art, h, g, dh, dg, uh, ug = brett_felder(b)
        if art == "score":
            erg = f"{zahl(h)} – {zahl(g)}"
            sieger = "h" if h > g else "g" if g > h else ""
        else:
            erg = {"forfeit_heim": "+ / –", "forfeit_gast": "– / +", "annulliert": "– / –"}.get(art, "")
            sieger = {"forfeit_heim": "h", "forfeit_gast": "g"}.get(art, "")
        links = spieler_html(sp_h, dh, uh, m["h"] == d["eigen"], sieger == "h")
        rechts = spieler_html(sp_g, dg, ug, m["g"] == d["eigen"], sieger == "g")
        zeilen.append(f'<tr><td>{brett}</td><td class="name">{links}</td>'
                      f'<td><span class="erg klein">{erg}</span></td>'
                      f'<td class="name rechts">{rechts}</td></tr>')
    return f'<table class="bretter"><tbody>{"".join(zeilen)}</tbody></table>'


def paarungen_html(d, runde):
    """Paarungen einer Runde; gespielte Wettkämpfe lassen sich aufklappen (Bretter mit Namen)."""
    teile = []
    for m in (m for m in d["matches"] if m["r"] == runde):
        cls = "paar eigen" if d["eigen"] in (m["h"], m["g"]) else "paar"
        if m.get("sf"):
            erg = "–"
        elif m["gesp"]:
            erg = f'{zahl(m["bh"])} : {zahl(m["bg"])}{gespielt_am(m)}'
        else:
            erg = termin_kurz(m)
        zeile = (f'<span class="p-h">{esc(name_von(d, m["h"]))}</span><span class="p-e">{erg}</span>'
                 f'<span class="p-g">{esc(name_von(d, m["g"]))}</span>')
        bretter = bretter_neutral_html(d, m) if m["gesp"] else ""
        teile.append(f'<details class="{cls}"><summary>{zeile}</summary>{bretter}</details>' if bretter
                     else f'<div class="{cls}"><div class="p-zeile">{zeile}</div></div>')
    hinweis = ('<p class="klein">Auf einen Wettkampf tippen, um die Einzelergebnisse zu sehen.</p>'
               if any(m.get("bretter") and m["gesp"] for m in d["matches"] if m["r"] == runde) else "")
    return f'{hinweis}<div class="paarungen">{"".join(teile)}</div>'


# ==========================================
# REITER
# ==========================================
def reiter_tabelle(d):
    runde = d.get("aktuelle_runde") or 0
    nach = f"nach Runde {runde} von {d['runden']}" if runde else "noch kein Spieltag gespielt"
    vorher = d["runden_tabellen"].get(str(runde - 1)) if runde > 1 else None
    delta = {r["tlnr"]: r["platz"] for r in vorher} if vorher else None
    hinweis = " · ▲▼ = Veränderung zum Spieltag davor" if delta else ""
    return f'<p class="klein">Tabelle {nach}{hinweis}</p>{tabelle_html(d, d["tabelle"], delta)}'


def start_runde(d, runden, heute=None):
    """Welche Runde der Reiter "Spieltage" zuerst zeigt: die letzte Runde, deren Spielwoche (ab Montag) begonnen hat.
    Sind dort schon alle Ergebnisse gemeldet, die nächste Runde. Ohne Termine vom Bezirk: die zuletzt gespielte Runde."""
    heute = heute or date.today()
    montag = heute - timedelta(days=heute.weekday())
    beste = None
    for r in range(1, runden + 1):
        tage = []
        for m in d["matches"]:
            if m["r"] == r and m.get("dt"):
                try:
                    tage.append(datetime.strptime(m["dt"][:10], "%Y-%m-%d").date())
                except ValueError:
                    pass
        if tage and min(tage) - timedelta(days=min(tage).weekday()) <= montag:
            beste = r
    beste = beste or d.get("aktuelle_runde") or 1
    # Sind in dieser Runde schon alle Ergebnisse da, gleich die nächste zeigen
    while beste < runden and runde_komplett(d, beste):
        beste += 1
    return beste


def runde_komplett(d, r):
    spiele = [m for m in d["matches"] if m["r"] == r and not m.get("sf")]
    return bool(spiele) and all(m["gesp"] for m in spiele)


def reiter_spieltage(d):
    runden = d["runden"] or max((m["r"] for m in d["matches"]), default=0)
    if not runden:
        return ""
    start = start_runde(d, runden)
    teile = []
    for r in range(1, runden + 1):
        tab = d["runden_tabellen"].get(str(r))
        vorher = d["runden_tabellen"].get(str(r - 1))
        delta = {x["tlnr"]: x["platz"] for x in vorher} if vorher else None
        tabelle = (f'<h3>Tabelle nach Runde {r}</h3>{tabelle_html(d, tab, delta)}' if tab
                   else '<p class="klein">Noch nicht gespielt.</p>')
        teile.append(f"""
        <div class="runde" data-runde="{r}"{"" if r == start else " data-zu"}>
          <h3>Runde {r}</h3>{paarungen_html(d, r)}{tabelle}
        </div>""")
    knoepfe = "".join(f'<button type="button" data-runde="{r}">{r}</button>' for r in range(1, runden + 1))
    return f"""
      <div class="runden-wahl" hidden><span class="klein">Runde:</span>{knoepfe}</div>
      {"".join(teile)}"""


WT_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]


def gespielt_am(m):
    """Unter dem Ergebnis klein: 'Di 08.12. 19:30' (ohne Datum vom Bezirk: nichts)."""
    dt = m.get("dt") or ""
    try:
        t = datetime.strptime(dt[:10], "%Y-%m-%d")
    except ValueError:
        return ""
    uhr = f" {dt[11:16]}" if len(dt) >= 16 else ""
    return f'<span class="p-am">{WT_KURZ[t.weekday()]} {t.day:02d}.{t.month:02d}.{uhr}</span>'


def termin_kurz(m):
    """Offene Paarung: 'Fr 11.12.' + Uhrzeit darunter statt 'offen' (ohne Datum vom Bezirk: 'offen')."""
    dt = m.get("dt") or ""
    try:
        t = datetime.strptime(dt[:10], "%Y-%m-%d")
    except ValueError:
        return '<span class="klein">offen</span>'
    uhr = f'<span class="p-uhr">{dt[11:16]}</span>' if len(dt) >= 16 else ""
    return (f'<span class="p-termin" title="{WT_KURZ[t.weekday()]} {t.day:02d}.{t.month:02d}.{t.year}'
            f'{" " + dt[11:16] + " Uhr" if uhr else ""}">{WT_KURZ[t.weekday()]} {t.day:02d}.{t.month:02d}.{uhr}</span>')


def spiel_datum(m):
    """'2026-11-24T19:30' -> 'Di 24.11.' + ' · 19:30' (vom Bezirk; fehlt bei Ligamanager-Ligen)."""
    dt = m.get("dt")
    if not dt:
        return '<span class="dat"></span>'
    try:
        t = datetime.strptime(dt[:10], "%Y-%m-%d")
    except ValueError:
        return '<span class="dat"></span>'
    zeit = f'<span class="uhr"> · {dt[11:16]}</span>' if len(dt) >= 16 else ""
    return (f'<span class="dat" title="{WT_KURZ[t.weekday()]} {t.day:02d}.{t.month:02d}.{t.year}{" " + dt[11:16] + " Uhr" if zeit else ""}">'
            f'{WT_KURZ[t.weekday()]} {t.day:02d}.{t.month:02d}.{zeit}</span>')


def reiter_spiele(d):
    teile = []
    # aktueller Tabellenplatz des Gegners (erst wenn schon gespielt wurde)
    platz = {r["tlnr"]: r["platz"] for r in d.get("tabelle") or []} if d.get("aktuelle_runde") else {}
    naechst = None if d.get("archiv") else naechstes_spiel(d)
    for m in eigene_spiele(d):
        if m.get("sf"):
            teile.append(f'<div class="spiel"><span class="rd">R{m["r"]}</span><span class="ha"></span>{spiel_datum(m)}<span class="geg">{KEIN_TEAM}</span></div>')
            continue
        heim, gegner, mein, sein, art = sicht(d, m)
        dwz = m.get("dg" if heim else "dh")
        gegner_nr = m["g"] if heim else m["h"]
        teile_info = []
        if gegner_nr in platz:
            teile_info.append(f'{platz[gegner_nr]}. Platz')
        if dwz:
            teile_info.append(f'Ø {dwz}')
        info = f'<span class="dwz">{" · ".join(teile_info)}</span>' if teile_info else ""
        name = team_knopf(d, gegner_nr) if not d.get("archiv") else esc(gegner)
        kopf = (f'<span class="rd">R{m["r"]}</span><span class="ha">{"H" if heim else "A"}</span>{spiel_datum(m)}'
                f'<span class="geg">{name}{info}</span>{ergebnis_badge(art, mein, sein)}')
        details = bretter_html(d, m) if m["gesp"] else ""
        if m is naechst:
            kopf = kopf.replace('<span class="geg">', '<span class="geg"><span class="naechst-marke">Nächstes Spiel</span>', 1)
        cls = "spiel naechst" if m is naechst else "spiel"
        teile.append(f'<details class="{cls}"><summary>{kopf}</summary>{details}</details>' if details
                     else f'<div class="{cls}">{kopf}</div>')
    wir = []
    if d.get("eigen") in platz:
        wir.append(f'{platz[d["eigen"]]}. Platz')
    w = dwz_schnitt(d, d.get("eigen"))
    if w:
        wir.append(f"Ø {w}")
    wir_html = (f'<p class="wir-zeile">Wir ({esc(d["kurz"])}): <strong>{" · ".join(wir)}</strong></p>' if wir else "")
    return (kalender_link(d) + '<p class="klein">Gespieltes Spiel antippen = Bretter (♞/DB = Partien der Gegner). '
            'Gegnername antippen = Spiellokal, Kader und – solange das Spiel offen ist – voraussichtliche Aufstellung.</p>'
            + wir_html + "".join(teile))


# Kalender-Abo (die .ics-Dateien schreibt build_site.py aus den Terminen; mit Gegner, Uhrzeit und Spiellokal)
KALENDER_ABO = "webcal://sg-afk.de/kalender/"


def kalender_link(d):
    datei = seite_datei(d)[:-5] + ".ics"
    if not os.path.exists(os.path.join("kalender", datei)):
        return ""
    return (f'<p class="kal-abo"><a href="{KALENDER_ABO}{datei}">Spiele im Handy-Kalender abonnieren</a> '
            f'<span class="klein">– mit Uhrzeit und Spiellokal, aktualisiert sich selbst</span></p>')


def reiter_spieler(d):
    if not d.get("spieler"):
        return ""
    zeilen = []
    for s in d["spieler"]:
        proz = f'{round(100 * s["pkt"] / s["sp"])} %' if s["sp"] else "–"
        kl = " ".join(f'{n}× kampfl. {z}' for n, z in ((s["kl_plus"], "+"), (s["kl_minus"], "–")) if n)
        bretter = ", ".join(map(str, s["bretter"])) or "–"
        zeilen.append(f'<tr><td class="name">{spieler_html(s["name"], None, None, True)}</td><td>{s["sp"]}</td>'
                      f'<td>{zahl(s["pkt"])}</td><td>{proz}</td><td class="neben">{bretter}</td>'
                      f'<td class="neben klein">{kl}</td></tr>')
    return f"""
      <div class="tab-wrap"><table class="liga-tab spieler">
        <thead><tr><th class="name">Spieler</th><th title="gespielte Partien">Sp</th><th>Pkt</th><th>%</th>
          <th class="neben">Brett</th><th class="neben"></th></tr></thead>
        <tbody>{"".join(zeilen)}</tbody>
      </table></div>
      <p class="klein">Nur gespielte Partien; kampflose Bretter stehen extra.</p>"""


def verlauf_svg(punkte, n_teams, n_runden):
    """punkte: [(runde, platz)] -> Liniendiagramm, Platz 1 oben."""
    B, H, L, R, O, U = 640, 240, 34, 14, 14, 30
    x = lambda r: L + (r - 1) * (B - L - R) / max(n_runden - 1, 1)
    y = lambda p: O + (p - 1) * (H - O - U) / max(n_teams - 1, 1)
    gitter = "".join(
        f'<line x1="{L}" x2="{B - R}" y1="{y(p):.1f}" y2="{y(p):.1f}" class="g"/>'
        f'<text x="{L - 8}" y="{y(p) + 4:.1f}" text-anchor="end">{p}</text>'
        for p in range(1, n_teams + 1))
    achse = "".join(f'<text x="{x(r):.1f}" y="{H - 8}" text-anchor="middle">R{r}</text>'
                    for r in range(1, n_runden + 1))
    linie = " ".join(f"{x(r):.1f},{y(p):.1f}" for r, p in punkte)
    kreise = "".join(f'<circle cx="{x(r):.1f}" cy="{y(p):.1f}" r="5"><title>Runde {r}: Platz {p}</title></circle>'
                     for r, p in punkte)
    return (f'<svg class="verlauf" viewBox="0 0 {B} {H}" role="img" aria-label="Platzierung nach jeder Runde">'
            f'{gitter}{achse}<polyline points="{linie}"/>{kreise}</svg>')


def reiter_verlauf(d):
    zeilen, punkte = [], []
    for r in range(1, (d.get("aktuelle_runde") or 0) + 1):
        tab = d["runden_tabellen"].get(str(r))
        zeile = eigene_zeile(d, tab) if tab else None
        if not zeile:
            continue
        punkte.append((r, zeile["platz"]))
        m = next((m for m in eigene_spiele(d) if m["r"] == r), None)
        if m and m.get("sf"):
            spiel = KEIN_TEAM
        elif m:
            _, _, mein, sein, art = sicht(d, m)
            spiel = f'{spiel_text(d, m)} {ergebnis_badge(art, mein, sein)}'
        else:
            spiel = "–"
        zeilen.append(f'<tr><td>{r}</td><td class="name">{spiel}</td><td>{zeile["mp"]}</td>'
                      f'<td>{bp(zeile["bp"])}</td><td><strong>{zeile["platz"]}</strong></td></tr>')
    if not punkte:
        return '<p class="klein">Noch kein Spieltag gespielt.</p>'
    return f"""
      {verlauf_svg(punkte, len(d["tabelle"]), d["runden"] or punkte[-1][0])}
      <div class="tab-wrap"><table class="liga-tab">
        <thead><tr><th>R</th><th class="name">Spiel</th><th title="Mannschaftspunkte gesamt">MP</th>
          <th title="Brettpunkte gesamt">BP</th><th>Platz</th></tr></thead>
        <tbody>{"".join(zeilen)}</tbody>
      </table></div>"""


def json_fuer_script(d):
    daten = {k: d.get(k) for k in ("key", "kurz", "bretter", "eigen", "teams", "tabelle", "auf", "ab", "auf_evtl", "ab_evtl")}
    daten["matches"] = [{k: v for k, v in m.items() if k != "bretter"} for m in d["matches"]]
    daten["dezimal"] = DEZIMAL
    return json.dumps(daten, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def reiter_rechner(d):
    if not any(not m["gesp"] and not m.get("sf") for m in d["matches"]):
        return ""
    return f"""
      <div class="rechner" data-key="{esc(d["key"])}"><noscript>Der Rechner braucht JavaScript.</noscript></div>
      <script type="application/json" id="liga-{esc(d["key"])}">{json_fuer_script(d)}</script>"""


def platz_status(d, platz):
    """Endstatus nach Platz: ('auf'|'auf-evtl'|'ab'|'ab-evtl'|'', Text)."""
    n = len(d.get("tabelle") or [])
    auf, ab = d.get("auf") or 0, d.get("ab") or 0
    auf_e, ab_e = d.get("auf_evtl") or 0, d.get("ab_evtl") or 0
    if not platz or not n:
        return "", ""
    if platz <= auf:
        return "auf", "Aufstieg ↑"
    if platz <= auf + auf_e:
        return "auf-evtl", "evtl. Aufstieg"
    if platz > n - ab:
        return "ab", "Abstieg ↓"
    if platz > n - ab - ab_e:
        return "ab-evtl", "evtl. Abstieg"
    return "", ""


def saison_leiste(saisons):
    """[(Text, href, aktiv)] -> Knöpfe zum Wechseln der Saison (leer bei nur einer Saison)."""
    if not saisons or len(saisons) < 2:
        return ""
    aktiv = ' aria-current="page"'
    knoepfe = "".join(f'<a href="{esc(h)}"{aktiv if a else ""}>{esc(t)}</a>' for t, h, a in saisons)
    return f'<nav class="saisons" aria-label="Saison">{knoepfe}</nav>'


def geschichte_link(d):
    """Kleiner Link unter den Saison-Knöpfen zu allen Platzierungen in der Geschichte."""
    url = d.get("geschichte_url")
    return f'<p class="klein saisons-link"><a href="{esc(url)}">Alle Platzierungen in der Geschichte →</a></p>' if url else ""


def archiv_banner(d):
    if not d.get("archiv"):
        return ""
    aktuell = d.get("aktuell_url")
    link = f' <a href="{esc(aktuell)}">Zur aktuellen Saison →</a>' if aktuell else ""
    return f'<p class="archiv-hinweis">{esc(ARCHIV_HINWEIS.format(saison=d.get("saison_text", "")))}{link}</p>'


def reiter_saisons(d):
    """d["historie"] = [{saison, klasse, href, tabelle-d}] (setzt build_site.py), neueste zuerst."""
    zeilen = []
    for h in d.get("historie") or []:
        x = h["d"]
        z = eigene_zeile(x)
        laufend = not x.get("archiv")
        platz = f'{z["platz"]}. von {len(x["tabelle"])}' if z and x.get("aktuelle_runde") else "–"
        cls, text = ("", "läuft") if laufend else platz_status(x, z["platz"] if z else None)
        status = f'<span class="status s-{cls}">{text}</span>' if text else ""
        zeilen.append(f'<tr><td><a href="{esc(h["href"])}">{esc(h["saison"])}</a></td>'
                      f'<td class="name">{esc(x.get("klasse", ""))}</td><td>{platz}</td><td>{status}</td></tr>')
    if len(zeilen) < 2:
        return ""
    return f"""
      <div class="tab-wrap"><table class="liga-tab">
        <thead><tr><th>Saison</th><th class="name">Klasse</th><th>Platz</th><th></th></tr></thead>
        <tbody>{"".join(zeilen)}</tbody>
      </table></div>"""


REITER_FUNKTIONEN = {
    "tabelle": reiter_tabelle, "spieltage": reiter_spieltage, "spiele": reiter_spiele,
    "spieler": reiter_spieler, "verlauf": reiter_verlauf, "rechner": reiter_rechner,
    "saisons": reiter_saisons, "aufstellung": reiter_aufstellung, "gegner": reiter_gegner,
    "partien": partien.reiter_partien,
    "prognose": prognose.reiter_prognose,
}


# ==========================================
# SEITEN
# ==========================================
def mf_zeile(d):
    """'Mannschaftsführer: Name' unter der Überschrift (aus vorstand.py, nur aktuelle Saison)."""
    wer = [] if d.get("archiv") else vorstand.mannschaftsfuehrer(d["kurz"])
    if not wer:
        return ""
    def person(w):
        pfad = spielerseiten.seite(w)
        return f'<a href="{esc(WURZEL + pfad)}">{esc(w)}</a>' if (pfad in SPIELER_SEITEN) else esc(w)
    return f'<p class="team-mf">Mannschaftsführer: {" &amp; ".join(person(w) for w in wer)}</p>'


PDF_ORDNER = os.path.join(DATEN_ORDNER, "pdf")   # mannschaft_pdf.py legt die PDFs dort ab


def pdf_leiste(d):
    """Knopf "PDF" auf der Team-Seite: Saison, Tabellenentwicklung, einzelne Spieltage (nur vorhandene Dateien)."""
    if d.get("archiv"):
        return ""
    s = d["kurz"].lower().replace(" ", "-")
    def da(name):
        return os.path.exists(os.path.join(PDF_ORDNER, name))
    links = []
    for name, text, info in ((f"{s}-saison.pdf", "Ganze Saison", "Tabelle, Verlauf, Spiele, Bilanz, Brettbeste, Spielplan"),
                             (f"{s}-verlauf.pdf", "Tabellenentwicklung", "Platzverlauf und Tabelle nach jedem Spieltag")):
        if da(name):
            links.append(f'<a href="{WURZEL}{DATEN_ORDNER}/pdf/{name}" target="_blank" rel="noopener" '
                         f'data-goatcounter-click="pdf-{name[:-4]}"><b>{text}</b><span>{info}</span></a>')
    runden = [r for r in range(1, (d.get("runden") or 0) + 1) if da(f"{s}-runde-{r}.pdf")]
    if runden:
        knoepfe = "".join(f'<a class="pdf-r" href="{WURZEL}{DATEN_ORDNER}/pdf/{s}-runde-{r}.pdf" target="_blank" rel="noopener" '
                          f'data-goatcounter-click="pdf-{s}-runde-{r}">{r}</a>'
                          for r in runden)
        links.append(f'<div class="pdf-runden"><b>Spieltag</b><span>Unser Kampf, alle Paarungen, Tabelle danach</span>'
                     f'<div>{knoepfe}</div></div>')
    if not links:
        return ""
    return (f'<details class="pdf-menue"><summary>PDF</summary><div class="pdf-liste">{"".join(links)}'
            f'<p class="klein">Zum Drucken oder Weiterschicken – mit QR-Code zu dieser Seite.</p></div></details>')


def team_seite(d):
    """Rückgabe: (Titel, Dateiname, content, styles, Beschreibung)"""
    karten_laden(d)
    zeile = eigene_zeile(d)
    platz = f'Platz {zeile["platz"]} von {len(d["tabelle"])}' if zeile and d.get("aktuelle_runde") else ""
    reiter = [(key, titel, REITER_FUNKTIONEN[key](d)) for key, titel in REITER if key in REITER_FUNKTIONEN
              and not (d.get("archiv") and key in NICHT_IM_ARCHIV)]
    reiter = [r for r in reiter if r[2]]
    knoepfe = "".join(f'<a href="#p-{k}" data-reiter="{k}">{esc(t)}</a>' for k, t, _ in reiter)
    gesperrt = {"prognose": "Die Prognose", "rechner": "Den Tabellenrechner"}
    panels = "".join(f'<section class="panel" id="p-{k}" data-reiter="{k}"><h2 class="panel-titel">{esc(t)}</h2>'
                     f'{sperre.box(inhalt, gesperrt[k]) if k in gesperrt and sperre.an(k) else inhalt}</section>'
                     for k, t, inhalt in reiter)
    links = [f'<a href="{esc(d["url_liga"])}" target="_blank" rel="noopener">Liga beim {esc(d.get("quelle", "Schachbezirk"))} ↗</a>']
    content = f"""
    <p class="zurueck"><a href="{esc(d.get("zurueck_url", "mannschaften.html"))}">← {esc(d.get("zurueck_text", "Alle Mannschaften"))}</a></p>
    <div class="team-kopf">
      <h1>{esc(d["kurz"])} <span class="team-klasse">{esc(d.get("klasse", ""))}</span></h1>
      <span class="team-platz">{platz} {pdf_leiste(d)}</span>
    </div>
    {mf_zeile(d)}
    {archiv_banner(d)}
    {saison_leiste(d.get("saisons"))}
    {geschichte_link(d)}
    <nav class="reiter" aria-label="Bereiche">{knoepfe}</nav>
    {panels}
    <p class="klein quelle">Wertung nach Turnierordnung §15 selbst berechnet (MP, BP, Mannschaftssiege,
      Gewinnpartien; Gleichstand = geteilter Platz). {" · ".join(links)}
      {f"<br>Letzte Änderung: {stand_text(d.get('stand'))}" if d.get("stand") else ""}</p>
    {aufstellungen_dialog(d)}
    {spielerkarte_dialog(d)}
    {TEAM_JS}{RECHNER_JS if "rechner" in [k for k, _, _ in reiter] else ""}
    """
    beschreibung = f"{d['kurz']} ({d.get('klasse', '')}): Tabelle, Spieltage, Ergebnisse und Statistik."
    titel = f"{d['kurz']} {d['saison_text']}" if d.get("archiv") else d["kurz"]
    return titel, seite_datei(d), content, STYLES, beschreibung


def karte_html(d):
    zeile = eigene_zeile(d)
    letztes, naechstes = letztes_spiel(d), naechstes_spiel(d)
    zeilen = []
    if zeile and d.get("aktuelle_runde"):
        cls, text = platz_status(d, zeile["platz"]) if d.get("archiv") else ("", "")
        status = f' <span class="status s-{cls}">{text}</span>' if text else ""
        zeilen.append(f'<p class="k-platz"><strong>Platz {zeile["platz"]}</strong> von {len(d["tabelle"])}'
                      f' · {zeile["mp"]} MP · {bp(zeile["bp"])} BP{status}</p>')
    if letztes:
        _, _, mein, sein, art = sicht(d, letztes)
        zeilen.append(f'<p>Zuletzt: {spiel_text(d, letztes)} {ergebnis_badge(art, mein, sein)}</p>')
    if naechstes:
        zeilen.append(f'<p>Nächstes Spiel (R{naechstes["r"]}): {spiel_text(d, naechstes)}</p>')
    return f"""
      <a class="card team-karte team-{seite_datei(d)[:-5]}" href="{seite_datei(d)}">
        <h3>{esc(d["kurz"])} <span class="team-klasse">{esc(d.get("klasse", ""))}</span></h3>
        {"".join(zeilen)}
        <span class="k-mehr">{"Tabelle, Spieltage →" if d.get("archiv") else "Tabelle, Spieltage, Rechner →"}</span>
      </a>"""


def extra_karte_html(k):
    if isinstance(k, str):          # fertiges HTML (z. B. Jugend-Karte aus jugend.py)
        return k
    inhalt = f'<p>{esc(k["text"])}</p>'
    if k.get("url"):
        inhalt += f'<a class="btn" href="{esc(k["url"])}" target="_blank" rel="noopener">Ergebnisse öffnen</a>'
    return f"""
      <div class="card team-karte">
        <h3>{esc(k["name"])} <span class="team-klasse">{esc(k.get("klasse", ""))}</span></h3>
        {inhalt}
      </div>"""


def uebersicht_seite(teams, saisons=None, archiv=None):
    """mannschaften.html (archiv = {'saison_text', 'aktuell_url'} für alte Saisons): Rückgabe (content, styles)"""
    stand = max((d.get("stand", "") for d in teams), default="")
    extra = "" if archiv else "".join(extra_karte_html(k) for k in EXTRA_KARTEN)
    karten = "".join(karte_html(d) for d in teams) + extra
    text = ("Endstand dieser Saison. Klick auf eine Mannschaft für Tabelle, Spieltage, Ergebnisse und Spieler."
            if archiv else
            f'Klick auf eine Mannschaft für Tabelle, Spieltage, Ergebnisse, Spielerstatistik und den '
            f'Tabellenrechner. Wann wir spielen, steht im <a href="termine.html">Spielplan</a>.')
    content = f"""
    <div class="team-kopf"><h1>Unsere Mannschaften{f" {esc(archiv['saison_text'])}" if archiv else ""}</h1></div>
    {archiv_banner({**archiv, "archiv": True}) if archiv else ""}
    {saison_leiste(saisons)}
    <p>{text}</p>
    <div class="grid-3 team-grid">{karten}</div>
    <p class="klein quelle">Wertung nach Turnierordnung §15 selbst berechnet.
      {f"Letzte Änderung: {stand_text(stand)}." if stand else ""}</p>
    """
    return content, STYLES


def ticker_html(teams):
    """Startseite: letztes Ergebnis je Mannschaft (leer, wenn noch nichts gespielt)."""
    karten = []
    for d in teams:
        m = letztes_spiel(d)
        if not m:
            continue
        heim, gegner, mein, sein, art = sicht(d, m)
        zeile = eigene_zeile(d)
        platz = f' · Platz {zeile["platz"]}' if zeile else ""
        karten.append(f"""
        <a class="tick tick-{art} team-{seite_datei(d)[:-5]}" href="{seite_datei(d)}">
          <span class="tick-team">{esc(d["kurz"])}</span>
          <span class="tick-erg">{zahl(mein)} : {zahl(sein)}</span>
          <span class="tick-geg">{"vs." if heim else "bei"} {esc(gegner)}</span>
          <span class="tick-info">Runde {m["r"]}{platz}</span>
        </a>""")
    if not karten:
        return ""
    return f"""
    <section>
      <div class="section-head">
        <h2>{TICKER_TITEL}</h2>
        <a href="mannschaften.html">Alle Mannschaften →</a>
      </div>
      <div class="ticker">{"".join(karten)}</div>
    </section>"""


# ==========================================
# CSS / JS
# ==========================================
TICKER_CSS = """
      .ticker { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.8rem; }
      .tick { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.6rem; padding: 0.7rem 0.9rem; border-radius: 6px; background: var(--soft); border-left: 4px solid #95a5a6; color: inherit; text-decoration: none; }
      .tick:hover { box-shadow: 0 3px 10px rgba(0,0,0,0.12); }
      .tick-s { border-left-color: #1e8449; } .tick-u { border-left-color: #b9770e; } .tick-n { border-left-color: #c0392b; }
      .tick-team { font-weight: bold; color: var(--navy); }
      .tick-erg { font-weight: bold; font-size: 1.1rem; text-align: right; }
      .tick-geg, .tick-info { grid-column: 1 / -1; font-size: 0.9rem; color: #555; }
      .tick-info { font-size: 0.8rem; }
"""

STYLES = """<style>
      .klein { font-size: 0.85rem; color: #555; }
      .team-grid .team-karte { display: flex; flex-direction: column; color: inherit; text-decoration: none; }
      a.team-karte:hover { border-color: var(--link); box-shadow: 0 3px 10px rgba(0,0,0,0.1); }
      .team-karte h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.6rem; margin-bottom: 0.4rem; }
      .team-karte p { margin: 0.3rem 0; }
      .k-mehr { margin-top: auto; padding-top: 0.6rem; font-weight: bold; color: var(--link); font-size: 0.9rem; }
      .team-klasse { font-size: 0.8rem; font-weight: bold; background: #dcebf7; color: #1b4f7a; border-radius: 999px; padding: 0.05rem 0.65rem; vertical-align: middle; }

      .partie-link { margin-left: .35rem; text-decoration: none; font-size: .8rem; color: var(--accent); }
      .zurueck { margin: 0 0 0.5rem; } .zurueck a { text-decoration: none; font-weight: bold; }
      .team-kopf { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem 1rem; }
      .team-kopf h1 { margin: 0; color: var(--navy); display: flex; align-items: center; gap: 0.6rem; }
      .team-platz { font-weight: bold; color: var(--navy); font-size: 1.1rem; }
      .team-mf { margin: -.3rem 0 .8rem; color: var(--muted); }
      .team-platz { display: inline-flex; align-items: center; gap: .8rem; }
      .pdf-menue { position: relative; font-size: .95rem; }
      .pdf-menue summary { list-style: none; cursor: pointer; padding: .3rem .8rem; border: 1.5px solid var(--head); border-radius: 999px; font-weight: bold; color: var(--head); }
      .pdf-menue summary::-webkit-details-marker { display: none; }
      .pdf-menue summary::after { content: " ▾"; }
      .pdf-menue[open] summary { background: var(--head); color: var(--bg); }
      .pdf-liste { position: absolute; right: 0; top: calc(100% + .4rem); z-index: 30; width: min(320px, 85vw); background: var(--surface);
                   border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.15); padding: .4rem; font-weight: normal; }
      .pdf-liste > a, .pdf-runden { display: flex; flex-direction: column; padding: .55rem .7rem; border-radius: 8px; text-decoration: none; color: inherit; }
      .pdf-liste > a:hover { background: var(--soft); }
      .pdf-liste b { color: var(--head); } .pdf-liste span { font-size: .82rem; color: var(--muted); }
      .pdf-runden div { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .4rem; }
      .pdf-r { min-width: 2rem; text-align: center; padding: .25rem .4rem; border-radius: 6px; background: var(--soft); font-weight: bold; text-decoration: none; color: var(--head); }
      .pdf-r:hover { background: var(--head); color: var(--bg); }
      .pdf-liste .klein { margin: .3rem .7rem .2rem; }

      /* Reiter in einer Zeile; wenn der Platz nicht reicht, seitlich wischen statt umbrechen */
      .reiter { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; position: relative;
                gap: 0.3rem; margin: 1rem 0 1.2rem; border-bottom: 3px solid var(--navy); }
      .reiter::-webkit-scrollbar { display: none; }
      .reiter a { flex: 0 0 auto; white-space: nowrap; padding: 0.5rem 0.9rem; border-radius: 6px 6px 0 0; text-decoration: none; font-weight: bold; color: var(--navy); background: var(--soft); }
      .reiter a:hover { background: #dcebf7; }
      .reiter a[aria-current="true"] { background: var(--navy); color: #fff; }
      .js .panel-titel { display: none; }
      .panel { scroll-margin-top: 5rem; }
      .panel-titel { color: var(--navy); margin-top: 2rem; }
      .panel h3 { color: var(--navy); margin: 1.2rem 0 0.5rem; font-size: 1.1rem; }

      .tab-wrap { overflow-x: auto; }
      .liga-tab { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
      .liga-tab th, .liga-tab td { padding: 0.4rem 0.5rem; text-align: center; border-bottom: 1px solid var(--border); }
      .liga-tab th { background: var(--navy); color: #fff; }
      .liga-tab .name { text-align: left; }
      .liga-tab .rechts { text-align: right; }
      .liga-tab tr.eigen td { background: #dcebf7; font-weight: bold; }
      .liga-tab tr.auf td:first-child { box-shadow: inset 4px 0 #1e8449; }
      .liga-tab tr.ab td:first-child { box-shadow: inset 4px 0 #c0392b; }
      .liga-tab tr.trenn td { border-top: 2px dashed #888; }
      .paarungen { border-top: 1px solid var(--border); }
      .paar { border-bottom: 1px solid var(--border); }
      .paar > summary { list-style: none; cursor: pointer; }
      .paar > summary::-webkit-details-marker { display: none; }
      .paar > summary, .p-zeile { display: grid; grid-template-columns: 1fr 6.5rem 1fr 1rem; align-items: center; gap: 0.5rem; padding: 0.45rem 0.5rem; }
      .p-zeile::after { content: ""; }
      .paar > summary::after { content: "▸"; color: #888; text-align: right; }
      .paar[open] > summary::after { content: "▾"; }
      .paar > summary:hover { background: var(--soft); }
      .paar.eigen > summary, .paar.eigen .p-zeile { background: #dcebf7; font-weight: bold; }
      .p-e { text-align: center; font-weight: bold; white-space: nowrap; }
      .kal-abo { margin: 0 0 0.8rem; }
      .kal-abo a { font-weight: 600; }
      .p-termin { display: inline-block; font-weight: normal; font-size: 0.88rem; line-height: 1.25; color: var(--muted, #888); }
      .p-uhr { display: block; font-size: 0.8rem; }
      .p-am { display: block; font-weight: normal; font-size: 0.78rem; color: var(--muted, #888); white-space: nowrap; }
      .p-g { text-align: right; }
      .paar .bretter { margin: 0.2rem 0 0.6rem; }
      .bretter td.rechts { text-align: right; }
      @media (max-width: 600px) { .paar > summary, .p-zeile { grid-template-columns: 1fr 5rem 1fr 0.8rem; gap: 0.3rem; font-size: 0.9rem; } }
      .delta { font-size: 0.8rem; font-weight: bold; }
      .delta.hoch { color: #1e8449; } .delta.runter { color: #c0392b; }
      @media (max-width: 600px) {
        .neben { display: none; }
        .liga-tab { font-size: 0.85rem; }
        .liga-tab th, .liga-tab td { padding: 0.35rem 0.3rem; }
        .reiter a { padding: 0.4rem 0.6rem; font-size: 0.9rem; }
      }

      .runden-wahl { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin-bottom: 0.5rem; }
      .runden-wahl button { font: inherit; min-width: 2.4rem; cursor: pointer; border: 1px solid var(--border); background: var(--soft); border-radius: 6px; padding: 0.25rem 0.5rem; }
      .runden-wahl button[aria-pressed="true"] { background: var(--navy); color: #fff; border-color: var(--navy); }
      .js .runde[data-zu] { display: none; }

      .spiel { border-top: 1px solid var(--border); padding: 0.35rem 0; }
      .spiel > summary { cursor: pointer; list-style: none; }
      .spiel > summary::-webkit-details-marker { display: none; }
      .spiel > summary, div.spiel { display: flex; align-items: center; gap: 0.6rem; }
      details.spiel > summary::after { content: "▸"; color: #888; margin-left: 0.2rem; }
      details.spiel[open] > summary::after { content: "▾"; }
      .rd { width: 2.2rem; font-weight: bold; color: #555; }
      .ha { width: 1.4rem; font-size: 0.8rem; font-weight: bold; color: #777; }
      .geg { flex: 1; }
      .auf-dialog .lok { border: 1px solid var(--line); border-radius: 10px; padding: 0.7rem 0.9rem; margin: 0 0 1rem;
        display: grid; grid-template-columns: 1fr auto; gap: 0.2rem 1rem; align-items: start; }
      .auf-dialog .lok-kopf { grid-column: 1 / -1; font-size: 0.78rem; text-transform: uppercase; letter-spacing: .06em; color: #888; }
      .auf-dialog .lok-text { line-height: 1.45; }
      .auf-dialog .lok-heim { grid-column: 1; font-size: 0.88rem; color: #888; }
      .auf-dialog .lok-karte { grid-column: 2; grid-row: 2 / span 2; align-self: center; white-space: nowrap; font-weight: 600;
        padding: 0.45rem 0.8rem; border-radius: 8px; border: 1px solid var(--line); text-decoration: none; }
      @media (max-width: 600px) { .auf-dialog .lok { grid-template-columns: 1fr; } .auf-dialog .lok-karte { grid-column: 1; grid-row: auto; justify-self: start; margin-top: .4rem; } }
      .spiel .dat { width: 8.2rem; flex-shrink: 0; font-size: 0.85rem; color: #888; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .spiel .dat:empty { width: 0; margin-left: -0.6rem; }
      @media (max-width: 600px) {
        .spiel > summary, div.spiel { display: grid; grid-template-columns: 2rem 1.1rem minmax(0, 1fr) auto auto; column-gap: 0.45rem; }
        .spiel .rd { grid-area: 1 / 1 / 3 / 2; } .spiel .ha { grid-area: 1 / 2 / 3 / 3; }
        .spiel .geg { grid-area: 1 / 3; } .spiel .dat { grid-area: 2 / 3; width: auto; margin: 0; font-size: 0.76rem; }
        .spiel .dat:empty { display: none; }
        .spiel .erg { grid-area: 1 / 4 / 3 / 5; } details.spiel > summary::after { grid-area: 1 / 5 / 3 / 6; }
      }
      .dwz { margin-left: 0.5rem; font-size: 0.8rem; color: #777; }
      .bretter .dwz { margin-left: 0.25rem; font-size: 0.75rem; font-weight: normal; white-space: nowrap; }
      a.sp-link { color: inherit; text-decoration: none; border-bottom: 1px dotted #999; }
      a.sp-link:hover { color: var(--link); border-bottom-color: var(--link); }

      .erg { display: inline-block; min-width: 3.6rem; text-align: center; border-radius: 999px; padding: 0.05rem 0.6rem; font-weight: bold; font-size: 0.9rem; background: #e3e6ea; color: #333; white-space: nowrap; }
      .erg.klein { min-width: 3rem; font-size: 0.8rem; }
      .erg-s { background: #d4efdf; color: #145a32; }
      .erg-u { background: #fdebd0; color: #7e5109; }
      .erg-n { background: #fadbd8; color: #922b21; }
      .erg-offen { background: transparent; color: #888; font-weight: normal; }

      .bretter { width: 100%; border-collapse: collapse; font-size: 0.9rem; margin: 0.4rem 0 0.6rem; }
      .bretter td { padding: 0.2rem 0.4rem; text-align: center; }
      .bretter td.name { text-align: left; }
      .bretter td:first-child { width: 2rem; color: #777; }

      .verlauf { width: 100%; max-width: 720px; height: auto; display: block; margin: 0 0 1rem; font-size: 12px; }
      .verlauf .g { stroke: #e3e6ea; }
      .verlauf text { fill: #666; }
      .verlauf polyline { fill: none; stroke: var(--link); stroke-width: 3; }
      .verlauf circle { fill: #fff; stroke: var(--link); stroke-width: 3; }

      .quelle { margin-top: 2rem; }

      .team-knopf { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; text-align: left; border-bottom: 1px dotted #999; }
      .team-knopf:hover { color: var(--link); border-bottom-color: var(--link); }
      .dwz-schnitt { margin-left: 0.3rem; font-size: 0.85em; font-weight: normal; color: var(--muted, #888); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .auf-dialog { width: min(1240px, 97vw); max-height: 88vh; padding: 1rem 1.2rem 1.2rem; border: 1px solid var(--border); border-radius: 12px; background: var(--surface, #fff); color: inherit; box-shadow: 0 10px 40px rgba(0,0,0,0.35); }
      .auf-dialog::backdrop { background: rgba(10, 18, 35, 0.6); }
      .auf-dialog h2 { margin: 0 2rem 0.6rem 0; color: var(--navy); font-size: 1.3rem; }
      .auf-dialog form { position: sticky; top: 0; float: right; z-index: 1; }
      .auf-zu { font: inherit; font-size: 1.1rem; cursor: pointer; border: 1px solid var(--border); background: var(--soft); border-radius: 999px; width: 2.2rem; height: 2.2rem; }
      .aufst td, .aufst th { white-space: nowrap; }
      .aufst .rd-erg { min-width: 1.6rem; color: var(--navy); }
      .aufst .rd-erg.kl { color: #888; }
      .aufst tr.ersatz td { color: #777; font-style: italic; }
      .aufst tr.geg-zeile th { padding-top: 0; font-size: 0.66rem; font-weight: normal; line-height: 1.15; vertical-align: top; }
      .aufst th.rd-geg { white-space: nowrap; cursor: help; position: relative; }
      .auf-dialog .aufst { width: 100%; }
      .aufst th.neben, .aufst td.neben { text-align: center; }
      .aufst th.rd-geg.offen { font-style: italic; color: rgba(255,255,255,0.6); }
      .aufst th.rd-geg:focus { outline: none; }
      .aufst th.rd-geg:focus::after { content: attr(data-tip); position: absolute; top: 100%; left: 50%; transform: translateX(-50%);
                  z-index: 3; white-space: nowrap; background: var(--navy); color: #fff; font-size: 0.75rem; font-style: normal;
                  padding: 0.2rem 0.5rem; border-radius: 4px; opacity: 1; }
      .aufst .gg-uns { background: rgba(230, 160, 20, 0.16); }
      [data-theme="dark"] .aufst .gg-uns { background: rgba(230, 160, 20, 0.2); }
      [data-theme="dark"] .aufst thead th.gg-uns { background: #e6a014; color: #1a252f; }
      .aufst .rd-k-erg { display: block; margin-top: 0.15rem; font-size: 0.78rem; font-weight: bold; font-style: normal; white-space: nowrap; }
      .aufst thead th.gg-uns, .aufst thead th.rd-geg.gg-uns { background: #e6a014; color: #1a252f; }
      .aufst tfoot td { border-top: 2px solid var(--border); font-weight: bold; }
      .aufst .rd-mk { display: inline-block; font-size: 0.7rem; padding: 0 0.25rem; border-radius: 4px; }
      .titel { font-size: 0.7rem; font-weight: bold; color: #b9770e; }
      .chance { display: inline-block; min-width: 3.4rem; padding: 0 0.4rem; border-radius: 999px; font-size: 0.8rem; font-weight: bold;
                background: linear-gradient(90deg, rgba(46,125,79,0.35) var(--p), rgba(127,127,127,0.15) var(--p)); }
      a.vorb { text-decoration: none; font-size: 0.85rem; margin-left: 0.25rem; color: var(--link); }
      .prep-legende { margin: 0 0 0.3rem; }
      .vorb-zeichen { color: var(--link); font-weight: bold; }
      .vorb-db-z { font-size: 0.62rem; letter-spacing: 0.03em; border: 1px solid currentColor; border-radius: 4px; padding: 0 0.22rem; vertical-align: 0.1em; }
      a.vorb:hover { opacity: 1; }
      a.vorb-db { font-size: 0.62rem; font-weight: bold; letter-spacing: 0.03em; border: 1px solid currentColor;
                  border-radius: 4px; padding: 0 0.22rem; vertical-align: 0.1em; position: relative; }
      a.vorb-db.kopiert::after { content: "Name kopiert ✓"; position: absolute; left: 50%; bottom: 135%; transform: translateX(-50%);
                  white-space: nowrap; background: #2e7d4f; color: #fff; font-size: 0.75rem; padding: 0.15rem 0.45rem; border-radius: 4px; }
      .chance.neu { background: rgba(127,127,127,0.15); font-weight: normal; font-style: italic; }
      .vorschau { padding: 0.3rem 0 0.6rem; }
      .varianten { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.4rem 1.2rem; }
      .variante .v-kopf { display: flex; justify-content: space-between; gap: 0.5rem; margin: 0.4rem 0 0; border-bottom: 2px solid var(--border); }
      .variante tr.anders td { background: rgba(230, 160, 20, 0.16); font-weight: bold; }
      .variante tr.anders td:first-child { box-shadow: inset 4px 0 #e6a014; }
      .variante .fuer { display: block; font-size: 0.78rem; font-weight: normal; color: #c98a0a; }
      @media (max-width: 600px) { .auf-dialog { padding: 0.8rem 0.5rem; width: 98vw; } .chance { min-width: 2.8rem; padding: 0 0.25rem; } }
      .vorschau p { margin: 0.3rem 0; }

      .erwartet { border: 1px solid var(--border); border-radius: 10px; padding: 0.6rem 0.9rem; margin: 0 0 1rem; }
      .erwartet .ew-kopf { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.2rem 1rem; margin: 0 0 0.3rem; }
      .erwartet .bretter { margin: 0.2rem 0 0.4rem; }
      .erwartet p.klein { margin: 0.3rem 0 0; }
      .bretter.mit-prep td.prep { white-space: nowrap; width: 1%; padding-left: 0.2rem; }
      .bretter.mit-prep td.prep a.vorb:first-child { margin-left: 0; }
      .spiel.naechst { border: 2px solid #e6a014; border-radius: 10px; padding-left: 0.4rem; padding-right: 0.4rem; margin: 0.2rem -0.4rem; }
      .naechst-marke { display: block; font-size: 0.68rem; font-weight: bold; text-transform: uppercase; letter-spacing: .05em; color: #c98a0a; }
      button.sp-link { background: none; border: 0; border-bottom: 1px dotted #999; padding: 0; font: inherit; color: inherit; cursor: pointer; text-align: left; }
      button.sp-link:hover { color: var(--link); border-bottom-color: var(--link); }
      .sp-karte-dlg { width: min(640px, 96vw); max-height: 88vh; padding: 1rem 1.2rem 1.2rem; border: 1px solid var(--border); border-radius: 12px;
        background: var(--surface, #fff); color: inherit; box-shadow: 0 10px 40px rgba(0,0,0,0.35); }
      .sp-karte-dlg::backdrop { background: rgba(0,0,0,0.45); }
      .sp-karte-dlg h2 { margin: 0 2.2rem 0.2rem 0; font-size: 1.25rem; }
      .sp-karte-dlg .klein { margin: 0.2rem 0 0.6rem; }
      .sp-karte-tab td { vertical-align: top; }
      .sp-karte-tab td:first-child, .sp-karte-tab td:nth-child(3) { white-space: nowrap; color: #888; font-size: 0.85rem; }
      .sp-karte-tab tr.lm td { opacity: 0.75; font-style: italic; }
      .sk-erg { display: inline-block; min-width: 1.8rem; text-align: center; border-radius: 6px; font-weight: bold; font-size: 0.85rem; padding: 0.05rem 0.3rem; }
      .sk-erg.s { background: rgba(47,154,92,.2); color: #2f9a5c; } .sk-erg.n { background: rgba(200,50,50,.18); color: #d04444; }
      .sk-erg.r { background: rgba(230,160,20,.2); color: #c98a0a; }
      .sp-karte-prep a.vorb { font-size: 0.95rem; margin-right: 0.6rem; }
      .fest-tag { display: inline-block; font-size: 0.7rem; font-weight: bold; padding: 0 0.35rem; margin-left: 0.3rem;
        border-radius: 4px; background: rgba(128,128,128,.18); color: #888; white-space: nowrap; vertical-align: 0.1em; }
      .fest-tag.knapp { background: rgba(230,160,20,.2); color: #c98a0a; }
      .fest-tag.gesperrt { background: rgba(200,50,50,.2); color: #d04444; }
      button.fest-knopf { border: 0; font: inherit; cursor: pointer; }
      button.fest-knopf:hover { filter: brightness(1.25); text-decoration: underline; }
      .fest-pop { max-width: min(560px, 92vw); padding: 1rem 1.2rem; border-radius: 12px; border: 1px solid rgba(128,128,128,.35);
        background: var(--surface); color: var(--text); border-color: var(--line); box-shadow: 0 12px 40px rgba(0,0,0,.45); text-align: left; }
      .fest-pop::backdrop { background: rgba(0,0,0,.35); }
      .fest-pop-tab { width: 100%; border-collapse: collapse; margin: .6rem 0; font-size: .9rem; }
      .fest-pop-tab td { padding: .3rem .5rem; border-top: 1px solid var(--line); white-space: nowrap; }
      .fest-pop-tab td:nth-child(2), .fest-pop-tab td:nth-child(4) { white-space: normal; }
      .fest-pop-tab td { text-align: left; vertical-align: top; }
      .fest-zu { float: right; cursor: pointer; font: inherit; font-size: .85rem; padding: .25rem .8rem; border-radius: 8px;
        border: 1px solid var(--line); background: var(--soft, #e4edf8); color: var(--soft-text, inherit); }
      .wir-zeile { margin: 0.2rem 0 0.4rem; font-size: 0.92rem; }
      .erwartet td.prep { white-space: nowrap; width: 1%; text-align: left; padding-left: 0; }
      .erwartet td.prep a.vorb:first-child { margin-left: 0; }
      .erwartet .varianten { grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); }
      .erwartet td.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 11rem; }
      .erwartet .fuer { white-space: normal; }

      .g-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 0.7rem; margin-top: 0.6rem; }
      .team-knopf.g-kachel { display: flex; flex-direction: column; gap: 0.25rem; align-items: flex-start; border: 1px solid var(--border);
        border-radius: 10px; padding: 0.7rem 0.9rem; background: var(--soft); }
      .team-knopf.g-kachel:hover { border-color: var(--link); color: inherit; }
      .team-knopf.g-naechst { border: 2px solid #e6a014; }
      .g-marke { font-size: 0.72rem; font-weight: bold; text-transform: uppercase; letter-spacing: .05em; color: #c98a0a; }
      .g-name { font-weight: bold; font-size: 1.02rem; }
      .g-info { font-size: 0.85rem; color: #888; }
      .g-gegen { font-size: 0.85rem; display: flex; flex-wrap: wrap; gap: 0.2rem 0.6rem; align-items: center; }
      .g-gegen .dat { color: inherit; }

      .saisons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin: 0.6rem 0 0.2rem; }
      .saisons span { margin-right: 0.3rem; }
      .saisons a { padding: 0.15rem 0.6rem; border-radius: 999px; border: 1px solid var(--border); text-decoration: none; font-size: 0.85rem; color: var(--navy); background: var(--soft); }
      .saisons a:hover { border-color: var(--link); }
      .saisons-link { margin: .1rem 0 .6rem; }
      .saisons a[aria-current="page"] { background: var(--navy); color: #fff; border-color: var(--navy); font-weight: bold; }
      .archiv-hinweis { margin: 0.6rem 0; padding: 0.5rem 0.8rem; border-left: 4px solid #b9770e; background: #fdf2e0; color: #6e4a07; border-radius: 4px; font-size: 0.9rem; }
      .archiv-hinweis a { font-weight: bold; }
      .status { display: inline-block; font-size: 0.75rem; font-weight: bold; border-radius: 999px; padding: 0 0.5rem; margin-left: 0.3rem; background: #e3e6ea; color: #444; }
      .status.s-auf, .status.s-auf-evtl { background: #d4efdf; color: #145a32; }
      .status.s-ab, .status.s-ab-evtl { background: #fadbd8; color: #922b21; }

      .rechner .r-runde { margin: 0.5rem 0 0.2rem; font-weight: bold; cursor: pointer; }
      .rechner .r-runde-box { border-top: 1px solid var(--border); }
      .rechner .r-spiel { display: grid; grid-template-columns: 1fr auto 1fr; gap: 0.5rem; align-items: center; padding: 0.25rem 0; border-top: 1px solid var(--border); }
      .rechner .r-spiel.eigen { background: #eef5fb; }
      .rechner .r-spiel span:last-child { text-align: right; }
      .rechner select { font: inherit; padding: 0.15rem 0.3rem; }
      .rechner .r-knoepfe { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; }
      .rechner button { font: inherit; cursor: pointer; border: 1px solid var(--border); background: var(--soft); border-radius: 6px; padding: 0.3rem 0.8rem; }
      .rechner button:hover { border-color: var(--link); }
      .rechner .r-tabelle { margin: 0.5rem 0 1rem; }
      @media (max-width: 600px) { .rechner .r-spiel { grid-template-columns: 1fr; } .rechner .r-spiel span:last-child { text-align: left; } }
</style>"""


# Reiter + Spieltag-Auswahl (ohne JavaScript ist einfach alles untereinander sichtbar)
TEAM_JS = r"""<script>
(function () {
  document.documentElement.classList.add("js");
  var links = document.querySelectorAll(".reiter a[data-reiter]");
  var panels = document.querySelectorAll(".panel");
  // Adresse "#spieler" (ohne passendes Element -> der Browser springt nicht nach unten)
  function zeige(id) {
    id = (id || "").replace(/^p-/, "").split("/")[0];   // "#partien/123" -> Reiter "partien"
    var gibts = false;
    panels.forEach(function (p) { if (p.dataset.reiter === id) gibts = true; });
    if (!gibts && panels.length) id = panels[0].dataset.reiter;
    panels.forEach(function (p) { p.hidden = p.dataset.reiter !== id; });
    links.forEach(function (a) { a.setAttribute("aria-current", a.dataset.reiter === id ? "true" : "false"); });
    // aktiven Reiter in den sichtbaren Bereich wischen (schmale Bildschirme)
    var akt = document.querySelector('.reiter a[aria-current="true"]');
    if (akt) { var r = akt.parentNode; r.scrollLeft = akt.offsetLeft - (r.clientWidth - akt.offsetWidth) / 2; }
  }
  links.forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      history.replaceState(null, "", "#" + a.dataset.reiter);
      zeige(a.dataset.reiter);
    });
  });
  zeige(location.hash.slice(1));
  window.addEventListener("hashchange", function () { zeige(location.hash.slice(1)); });

  var wahl = document.querySelector(".runden-wahl");
  if (wahl) {
    wahl.hidden = false;
    var runden = document.querySelectorAll(".runde[data-runde]");
    function runde(r) {
      runden.forEach(function (x) { if (x.dataset.runde === r) x.removeAttribute("data-zu"); else x.setAttribute("data-zu", ""); });
      wahl.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.runde === r ? "true" : "false"); });
    }
    wahl.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { runde(b.dataset.runde); }); });
    var offen = document.querySelector(".runde:not([data-zu])");
    runde(offen ? offen.dataset.runde : "1");
  }
})();
</script>"""


# Gleiche Rechnung wie chess_league.py (_tabellen_zeilen / _plaetze), nur im Browser.
RECHNER_JS = r"""<script>
(function () {
  var DEZ = ".";
  function zahl(x, fest) { var t = (fest || x % 1) ? x.toFixed(1) : String(x); return t.replace(".", DEZ); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // §15: 2 MP bei mehr als der Hälfte der ERZIELBAREN Brettpunkte (= Bretterzahl), 1 MP bei genau der Hälfte
  function tabelle(d, sim) {
    var stats = {}, reihe = {};
    d.tabelle.forEach(function (r, i) { reihe[r.tlnr] = i; });
    d.matches.forEach(function (m) {
      [m.h, m.g].forEach(function (t) {
        if (t != null && !stats[t]) stats[t] = { tlnr: t, sp: 0, mp: 0, bp: 0, siege: 0, gp: 0 };
      });
    });
    d.matches.forEach(function (m, i) {
      var e = m.gesp ? m : sim[i];
      if (!e) return;
      var erzielbar = d.bretter || (e.bh + e.bg), half = erzielbar / 2;
      [[m.h, e.bh, e.wh], [m.g, e.bg, e.wg]].forEach(function (s) {
        if (s[0] == null) return;
        var r = stats[s[0]];
        r.sp++; r.bp += s[1]; r.gp += s[2];
        if (erzielbar > 0) {
          if (s[1] > half) { r.mp += 2; r.siege++; }
          else if (s[1] === half) r.mp += 1;
        }
      });
    });
    var rows = Object.keys(stats).map(function (k) { return stats[k]; });
    rows.sort(function (a, b) {
      return (b.mp - a.mp) || (b.bp - a.bp) || (b.siege - a.siege) || (b.gp - a.gp)
        || ((reihe[a.tlnr] == null ? 999 : reihe[a.tlnr]) - (reihe[b.tlnr] == null ? 999 : reihe[b.tlnr]));
    });
    var platz = [];
    rows.forEach(function (r, i) {
      var p = rows[i - 1];
      platz.push(i && r.mp === p.mp && r.bp === p.bp && r.siege === p.siege && r.gp === p.gp ? platz[i - 1] : i + 1);
    });
    rows.forEach(function (r, i) { r.platz = platz[i]; });
    return rows;
  }

  // Ergebnis -> Gewinnpartien wie im Python-Rechner: maximal viele Siege, Rest Remis
  function ergebnis(bh, bg) {
    var wh = Math.floor(bh), remis = Math.round(2 * (bh - wh));
    return { bh: bh, bg: bg, wh: wh, wg: Math.round(bg - remis / 2) };
  }

  function zeichneTabelle(d, ziel, rows) {
    var alt = {};
    d.tabelle.forEach(function (r) { alt[r.tlnr] = r.platz; });
    ziel.textContent = "";
    var wrap = el("div", "tab-wrap"), t = el("table", "liga-tab"), kopf = el("tr");
    var spalten = [["Rg", ""], ["", ""], ["Mannschaft", "name"], ["Sp", ""], ["MP", ""], ["BP", ""], ["Siege", "neben"], ["GewP", "neben"]];
    spalten.forEach(function (h) { kopf.appendChild(el("th", h[1], h[0])); });
    var thead = el("thead"); thead.appendChild(kopf); t.appendChild(thead);
    var tb = el("tbody"), n = rows.length;
    rows.forEach(function (r, i) {
      var tr = el("tr");
      if (r.tlnr === d.eigen) tr.className = "eigen";
      if (d.auf && i < d.auf) tr.classList.add("auf");
      if (d.ab && i >= n - d.ab) tr.classList.add("ab");
      var au = d.auf || 0, ab = d.ab || 0;
      if (d.auf_evtl && i >= au && i < au + d.auf_evtl) tr.classList.add("auf-evtl");
      if (d.ab_evtl && i >= n - ab - d.ab_evtl && i < n - ab) tr.classList.add("ab-evtl");
      var diff = (alt[r.tlnr] || r.platz) - r.platz;
      var dz = el("span", "delta " + (diff > 0 ? "hoch" : diff < 0 ? "runter" : ""), diff > 0 ? "▲" + diff : diff < 0 ? "▼" + (-diff) : "");
      var cells = [String(r.platz), dz, d.teams[r.tlnr] || ("Team " + r.tlnr), r.sp, r.mp, zahl(r.bp, true), r.siege, r.gp];
      cells.forEach(function (c, j) {
        var td = el("td", spalten[j][1]);
        if (c instanceof Node) td.appendChild(c); else td.textContent = c;
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb); wrap.appendChild(t); ziel.appendChild(wrap);
  }

  document.querySelectorAll(".rechner[data-key]").forEach(function (box) {
    var quelle = document.getElementById("liga-" + box.dataset.key);
    if (!quelle) return;
    var d = JSON.parse(quelle.textContent), sim = {}, selects = [];
    DEZ = d.dezimal || ".";
    var B = d.bretter || 8, hoch = Math.floor(B / 2) + 1;
    box.textContent = "";
    box.appendChild(el("p", "klein", "Trag Ergebnisse für offene Spiele ein – die Tabelle rechnet sofort neu (▲▼ = Veränderung zum echten Stand). Nichts wird gespeichert."));

    var knoepfe = el("div", "r-knoepfe");
    function knopf(text, fn) { var b = el("button", "", text); b.type = "button"; b.onclick = fn; knoepfe.appendChild(b); }
    box.appendChild(knoepfe);

    var liste = el("div"), ausgabe = el("div", "r-tabelle");
    var runden = {};
    d.matches.forEach(function (m, i) { if (!m.gesp && !m.sf) (runden[m.r] = runden[m.r] || []).push(i); });

    var optionen = [["", "–"]];
    for (var x = B; x >= 0; x -= 0.5) optionen.push([String(x), zahl(x) + " : " + zahl(B - x)]);

    Object.keys(runden).sort(function (a, b) { return a - b; }).forEach(function (r, nr) {
      var det = el("details", "r-runde-box"), sum = el("summary", "r-runde", "Runde " + r);
      det.appendChild(sum);
      if (nr === 0) det.open = true;        // nächste offene Runde aufgeklappt
      liste.appendChild(det);
      runden[r].forEach(function (i) {
        var m = d.matches[i], z = el("div", "r-spiel" + ((m.h === d.eigen || m.g === d.eigen) ? " eigen" : ""));
        z.appendChild(el("span", "", d.teams[m.h]));
        var s = el("select");
        s.setAttribute("aria-label", "Ergebnis " + d.teams[m.h] + " gegen " + d.teams[m.g]);
        optionen.forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; s.appendChild(op); });
        s.onchange = function () {
          if (s.value === "") delete sim[i]; else { var bh = parseFloat(s.value); sim[i] = ergebnis(bh, B - bh); }
          neu();
        };
        selects.push([s, i]);
        z.appendChild(s);
        z.appendChild(el("span", "", d.teams[m.g]));
        det.appendChild(z);
      });
    });

    function setze(i, bh) {
      selects.forEach(function (p) { if (p[1] === i) p[0].value = bh == null ? "" : String(bh); });
      if (bh == null) delete sim[i]; else sim[i] = ergebnis(bh, B - bh);
    }
    knopf(d.kurz + " gewinnt alles knapp", function () {
      d.matches.forEach(function (m, i) {
        if (m.gesp || m.sf) return;
        if (m.h === d.eigen) setze(i, hoch); else if (m.g === d.eigen) setze(i, B - hoch);
      });
      neu();
    });
    knopf("Alle offenen Remis", function () {
      selects.forEach(function (p) { setze(p[1], B / 2); }); neu();
    });
    knopf("Zurücksetzen", function () { selects.forEach(function (p) { setze(p[1], null); }); neu(); });

    box.appendChild(ausgabe);
    box.appendChild(liste);
    function neu() {
      var n = Object.keys(sim).length;
      zeichneTabelle(d, ausgabe, tabelle(d, sim));
      var info = el("p", "klein", n ? n + " Ergebnis(se) eingetragen." : "Noch nichts eingetragen – das ist der echte Stand.");
      ausgabe.insertBefore(info, ausgabe.firstChild);
    }
    neu();
  });

  // fürs Testen (node): window.__ligaTabelle(d, sim)
  window.__ligaTabelle = tabelle;
})();
</script>"""
