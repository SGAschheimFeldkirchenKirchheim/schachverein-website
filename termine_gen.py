"""SG AFK – termine/termine.typ aus den Termin-Daten bauen (beim Website-Build)

Quelle: termine/termine_db.json (lädt das Termine-Programm hoch; später das Apps Script).
Dazu kommen die Mannschaftsspiele automatisch aus dem Bezirks-Spielplan (mannschaften/*.json):
"R5 auswärts gegen Forstenried 1" mit Link auf das Team-Fenster des Gegners. Verlegte Spiele wandern
mit. Von Hand eingetragene "MMM Runde 5" / "MSMM Runde 3" in diesen Spalten werden dadurch ersetzt.
Gibt es termine_db.json nicht, bleibt termine.typ wie es ist.
"""
import json
import os
import re
from urllib.parse import quote
from datetime import date, datetime

# ---------- Einstellungen ----------
DB_DATEI = os.path.join("termine", "termine_db.json")
TYP_DATEI = os.path.join("termine", "termine.typ")
SPALTEN = ["Verein", "AFK 1", "AFK 2", "AFK 3", "AFK 4", "AFK 5", "AFK 6", "Senioren", "Jugend"]
AUTO_SPALTEN = {"AFK 1": "AFK 1", "AFK 2": "AFK 2", "AFK 3": "AFK 3", "AFK 4": "AFK 4",   # Mannschaft (kurz) -> Spalte
                "AFK 5": "AFK 5", "AFK 6": "AFK 6", "Senioren": "Senioren"}
AUTO_TEXT = "{gegner}"                     # Zellentext; davor steht ein kleines Etikett H (Heim, grün) / A (auswärts)
ORT_TEXT = {True: "H", False: "A"}         # Runde + Heim/auswärts stehen im Tooltip des Etiketts
GEGNER_IMMER_MIT_NUMMER = True             # "Bayern 6" statt "Bayern" (sonst nur, wenn der Verein mehrfach in der Liga ist)
HAND_MMM = re.compile(r"^\s*(MMM|MSMM)\s+Runde\s+\d+(\s*[+/&-]\s*\d+)?\s*$", re.I)   # wird durch die Automatik ersetzt
SITE_URL = "https://mein-afk.net/"
DATUM_UMBRUCH = True                       # PDF: Uhrzeit in eine eigene Zeile ("12.03. Fr" / "19:30 Uhr"); Website bleibt einzeilig
NORMAL_TAG, NORMAL_ZEIT = "Fr", "19:30"     # Spielabend fett, Abweichungen orange (#abw in package.typ)
ABWEICHUNG_SPALTEN = ["AFK 1", "AFK 2", "AFK 3", "AFK 4", "AFK 5", "AFK 6", "Senioren"]
SPLIT_RICHTUNG = "untereinander"
ORT_ZEIGEN = False                         # True = Ort aus der Verwaltung hinter den Titel schreiben (" · Ort")
SPIELORT_URL = "https://mein-afk.net/spielort.html"   # Ort = unser Spielort -> auf die Spielort-Seite statt Google Maps
ORT_ALS_KARTENLINK = False                 # True = ohne eigenen Link auf Google Maps (Ort) verlinken
FILE_MARKER = "// AUTO-GENERATED: termine_db (Website-Build, termine_gen.py)"
# -----------------------------------

WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
MONATE = {1: "Januar", 2: "Februar", 3: "März", 4: "April", 5: "Mai", 6: "Juni", 7: "Juli",
          8: "August", 9: "September", 10: "Oktober", 11: "November", 12: "Dezember"}
TYPST_SPECIAL = re.compile(r"([\\\[\]#@$*_`<~])")


def escape_typst(text):
    return TYPST_SPECIAL.sub(r"\\\1", text or "").replace("//", "/\\/")


def escape_typst_string(text):
    return text.replace("\\", "\\\\").replace('"', '\\"')


def _datum(t):
    try:
        return datetime.strptime(t.get("datum_sort", ""), "%Y%m%d").date()
    except ValueError:
        return None


def mmm_termine(teams, liga):
    """Eigene Spiele mit Termin vom Bezirk -> Einträge im Format von termine_db.json."""
    aus = []
    for d in teams:
        spalte = AUTO_SPALTEN.get(d.get("kurz"))
        if not spalte:
            continue
        for m in liga.eigene_spiele(d):
            dt = m.get("dt") or ""
            try:
                tag = datetime.strptime(dt[:10], "%Y-%m-%d").date()
            except ValueError:
                continue
            heim = m["h"] == d["eigen"]
            gegner_nr = m["g"] if heim else m["h"]
            gegner = liga.gegner_kuerzel(liga.name_von(d, gegner_nr), mit_nummer=GEGNER_IMMER_MIT_NUMMER or liga.mit_nummer_noetig(d, gegner_nr))
            aus.append({
                "datum_sort": tag.strftime("%Y%m%d"), "datum": tag.strftime("%d.%m."), "wochentag": WOCHENTAGE[tag.weekday()],
                "monat_idx": tag.month, "jahr": tag.year, "uhrzeit": dt[11:16] if len(dt) >= 16 else "",
                spalte: AUTO_TEXT.format(r=m.get("r"), gegner=gegner),
                "teil_extra": {spalte: {"ha": ORT_TEXT[heim], "r": m.get("r")}},
                "links": {spalte: f"{SITE_URL}{liga.seite_datei(d)}#spiele/gegner-{gegner_nr}"},
                "auto": True,
            })
    return aus


def _dm(s):
    return f"{s[6:8]}.{s[4:6]}." if len(s or "") == 8 else (s or "")


def mit_zusaetzen(t):
    """Felder aus der Verwaltung (bis, Ort, abgesagt/verschoben) in Text/Link der Spalten einarbeiten."""
    t = dict(t)
    t["links"] = dict(t.get("links") or {})
    t["teil_extra"] = {}
    for s in SPALTEN:
        if not t.get(s):
            continue
        text = t[s] + (f" (bis {_dm(t['bis'])})" if t.get("bis") else "") + (f" · {t['ort']}" if ORT_ZEIGEN and t.get("ort") else "")
        if ORT_ALS_KARTENLINK and t.get("ort") and not t["links"].get(s):
            t["links"][s] = (SPIELORT_URL if any(w in t["ort"] for w in ("Heimstettner", "Gymnasium Kirchheim", "GyKi"))
                             else "https://www.google.com/maps/search/?api=1&query=" + quote(t["ort"]))
        extra = {}
        if t.get("status") == "abgesagt":
            extra = {"strike": True, "zusatz": " (abgesagt)"}
        elif t.get("status") == "verschoben":
            extra = {"strike": True, "zusatz": f" (verschoben{' auf ' + t['neu'] if t.get('neu') else ''})"}
        if extra:
            t["links"].pop(s, None)          # abgesagt: kein Link mehr
        t[s] = text
        t["teil_extra"][s] = extra
    return t


def mit_automatik(db, teams, liga):
    """Hand-Einträge "MMM Runde N" in den Automatik-Spalten raus, automatische Spiele rein."""
    auto = mmm_termine(teams, liga)
    abgedeckt = {s for t in auto for s in SPALTEN if t.get(s)}      # nur Spalten mit echten Bezirksdaten ersetzen
    neu = []
    for t in db:
        t = dict(t)
        t["links"] = dict(t.get("links") or {})
        for s in abgedeckt:
            if t.get(s) and HAND_MMM.match(t[s]):
                t.pop(s)
                t["links"].pop(s, None)
        if any(t.get(s) for s in SPALTEN):
            neu.append(t)
    return [mit_zusaetzen(t) for t in neu] + auto


# ---------- Typst (wie im Termine-Programm) ----------
def merge_gleiche_termine(termine):
    merged, reihenfolge = {}, []
    for t in termine:
        key = (t.get("datum_sort", "00000000"), t.get("uhrzeit") or "")
        if key not in merged:
            merged[key] = {"datum": t.get("datum", ""), "wochentag": t.get("wochentag", ""), "uhrzeit": t.get("uhrzeit", ""), "teile": {}}
            reihenfolge.append(key)
        ziel, links, extras = merged[key], t.get("links") or {}, t.get("teil_extra") or {}
        for col in SPALTEN:
            wert = t.get(col)
            if not wert:
                continue
            teile = ziel["teile"].setdefault(col, [])
            link = links.get(col, "")
            da = next((p for p in teile if p["text"] == wert), None)
            if da is None:
                teile.append(dict({"text": wert, "link": link}, **extras.get(col, {})))
            elif not da["link"] and link:
                da["link"] = link
    return [merged[k] for k in reihenfolge]


# Etikett H/A für Mannschaftsspiele (die Website macht daraus <span class="ha">)
HA_TYPST = ('#let ha(x, r) = box(fill: if x == "H" { rgb("#2e9e5b") } else { luma(150) }, inset: (x: 3pt, y: 1pt), radius: 2pt,'
            ' text(size: 7pt, weight: "bold", fill: white, x))\n')


def teil_inhalt(teil):
    c = escape_typst(teil["text"])
    if teil.get("ha"):                             # Mannschaftsspiel: Etikett H/A + Gegner, Link ohne Unterstrich
        c = f'#ha("{teil["ha"]}", "{teil.get("r") or ""}") {c}'
        return f'#link("{escape_typst_string(teil["link"])}")[{c}]' if teil["link"] else c
    if teil.get("strike"):                         # abgesagt / verschoben: durchgestrichen + Hinweis, ohne Link
        return f"#strike[{c}]{escape_typst(teil.get('zusatz', ''))}"
    return f'#link("{escape_typst_string(teil["link"])}")[#underline[{c}]]' if teil["link"] else c


def baue_zelle(teile, fill=""):
    if not teile:
        return "[]"
    f = f"fill: {fill}, " if fill else ""
    if len(teile) == 1:
        c = teil_inhalt(teile[0])
        return f"table.cell({f[:-2]})[{c}]" if fill else f"[{c}]"
    zellen = [f"grid.cell(inset: 5pt)[{teil_inhalt(t)}]" for t in teile]
    spalten = "1fr" if SPLIT_RICHTUNG == "untereinander" else ", ".join(["1fr"] * len(teile))
    return f"table.cell({f}inset: 0pt)[#grid(columns: ({spalten},), align: center + horizon, {', '.join(zellen)})]"


def termin_zelle(t):
    datum, wt, zeit = t.get("datum", ""), t.get("wochentag", ""), t.get("uhrzeit") or ""
    spiel = any(t["teile"].get(c) for c in ABWEICHUNG_SPALTEN)
    tag_txt = f"#abw[{escape_typst(wt)}]" if spiel and wt != NORMAL_TAG else escape_typst(wt)
    zeit_txt = (f"#abw[{escape_typst(zeit)}]" if spiel and zeit != NORMAL_ZEIT else escape_typst(zeit)) if zeit else ""
    inhalt = f"{escape_typst(datum)} {tag_txt}" + ((f" \\ {zeit_txt}~Uhr" if DATUM_UMBRUCH else f", {zeit_txt} Uhr") if zeit else "")
    return f"[#strong[{inhalt}]]" if spiel and wt == NORMAL_TAG and zeit == NORMAL_ZEIT else f"[{inhalt}]"


def typst(termine, heute):
    cols = ["Termin"] + SPALTEN
    monate = sorted({(d.year, d.month) for t in termine if (d := _datum(t)) and (d.year, d.month) >= (heute.year, heute.month)})
    out = [FILE_MARKER, '#import "package.typ": *\n', HA_TYPST, "#align(center)[", "#table(", "  align: center + horizon,",
           f"  columns: {len(cols)},", "  stroke: 1pt + black,",
           "  table.header(\n    " + ", ".join(f"[* {escape_typst(c)} *]" for c in cols) + "\n  ),"]
    for jahr, mon in monate:
        im_monat = [t for t in termine if (d := _datum(t)) and (d.year, d.month) == (jahr, mon) and d >= heute]
        if not im_monat:
            continue
        name = MONATE[mon] + (f" {jahr}" if (jahr, mon) >= (heute.year + 1, heute.month) else "")
        out.append(f'  table.cell(colspan: {len(cols)}, fill: DeepSkyBlue)[#align(center)[#strong("{escape_typst(name)}")]],')
        im_monat.sort(key=lambda x: (x.get("datum_sort", ""), x.get("uhrzeit") or "00:00"))
        for t in merge_gleiche_termine(im_monat):
            out.append("  " + ", ".join(termin_zelle(t) if c == "Termin" else
                                          baue_zelle(t["teile"].get(c, []), "VereinFarbe" if c == "Verein" else "")
                                          for c in cols) + ",")
    out += [")", "]"]
    return "\n".join(out) + "\n"


def erzeugen(teams, liga, heute=None):
    """termine.typ neu schreiben (nur wenn sich etwas geändert hat). -> Anzahl Termine oder None."""
    if not os.path.exists(DB_DATEI):
        return None
    with open(DB_DATEI, encoding="utf-8") as f:
        db = json.load(f)
    heute = heute or date.today()
    termine = mit_automatik(db, teams, liga)
    code = typst(termine, heute)
    alt = open(TYP_DATEI, encoding="utf-8").read() if os.path.exists(TYP_DATEI) else ""
    if code != alt:
        with open(TYP_DATEI, "w", encoding="utf-8", newline="\n") as f:
            f.write(code)
    n_auto = sum(1 for t in termine if t.get("auto") and (_datum(t) or heute) >= heute)
    print(f"Termine: {len(termine)} Einträge, davon {n_auto} kommende Mannschaftsspiele automatisch"
          + ("" if code != alt else " (unverändert)"))
    return len(termine)
