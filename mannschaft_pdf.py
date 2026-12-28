"""
Mannschafts-PDFs (Typst): je Mannschaft
  <slug>-saison.pdf    ganze Saison (Tabelle, Verlauf, Kreuztabelle, Spielplan, Aufstellungen, Bilanz, Brettbeste)
  <slug>-verlauf.pdf   nur Tabellenentwicklung (eine Seite)
  <slug>-runde-N.pdf   ein Spieltag (unser Kampf, alle Paarungen, Tabelle danach)

Daten: mannschaften/*.json (Tabellenrechner) -> mannschaften/pdf/<slug>.json -> dokumente/mannschaft.typ.
build_site.py ruft alle_bauen() auf. QR-Codes liegen fest in mannschaften/qr/<slug>.png (qr_erzeugen()).
"""

import json
import os
import subprocess
from datetime import datetime

import liga
import spieler as sp

# ==========================================
# EINSTELLUNGEN
# ==========================================
ORDNER = os.path.join("mannschaften", "pdf")
QR_ORDNER = os.path.join("mannschaften", "qr")
VORLAGE = os.path.join("dokumente", "mannschaft.typ")
WEBSITE = "https://mein-afk.net/"
ARTEN = ("saison", "verlauf", "spieltag")   # Eintrag löschen = diese PDFs werden nicht mehr gebaut
BRETTBESTE_JE_BRETT = 3                     # Brettbeste der Liga: so viele Spieler je Brett
BRETTBESTE_MIN_PARTIEN = 2                  # ... mit mindestens so vielen Partien
MELDENUMMERN = False                        # True = Meldenummer des Bezirks hinter jedem Spieler (wie beim Bezirk)

MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August",
          "September", "Oktober", "November", "Dezember"]
TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]


def slug(d):
    return d["kurz"].lower().replace(" ", "-")


def _dt(iso):
    try:
        return datetime.fromisoformat(iso)
    except (TypeError, ValueError):
        return None


def datum_kurz(iso):
    t = _dt(iso)
    return f"{TAGE[t.weekday()]} {t:%d.%m.%Y}" if t else ""


def uhrzeit(iso):
    t = _dt(iso)
    return f"{t:%H:%M}" if t and (t.hour or t.minute) else ""


def mglnr(url):
    import re
    m = re.search(r"mglnr=(\d+)", url or "")
    return m.group(1) if m else ""


def zahl(x):
    return liga.zahl(x) if x is not None else ""


# ==========================================
# AUFBEREITUNG
# ==========================================
def kurzname(d, tlnr):
    """'SG Schwabing München Nord 1' -> 'Schwabing 1'; eigene Mannschaft -> 'AFK 1'."""
    if tlnr == d["eigen"]:
        return d["kurz"]
    return liga.gegner_kuerzel(liga.name_von(d, tlnr), True)


def _tabelle(d, zeilen, vorher=None):
    alt = {z["tlnr"]: z["platz"] for z in (vorher or [])}
    n = len(zeilen)
    aus = []
    for z in zeilen:
        status, _ = liga.platz_status(d, z["platz"])
        aus.append({
            "platz": z["platz"], "tlnr": z["tlnr"], "name": liga.name_von(d, z["tlnr"]), "kurz": kurzname(d, z["tlnr"]),
            "sp": z.get("sp", 0), "mp": z.get("mp", 0), "bp": liga.bp(z.get("bp", 0)),
            "siege": z.get("siege", 0), "gp": z.get("gp", 0), "status": status,
            "eigen": z["tlnr"] == d["eigen"],
            "delta": (alt[z["tlnr"]] - z["platz"]) if z["tlnr"] in alt else None,
            "geteilt": sum(1 for y in zeilen if y["platz"] == z["platz"]) > 1,
        })
    return aus, n


def _bretter(d, m):
    """Bretter eines Kampfes, aus Heim-Sicht."""
    aus = []
    for b in m.get("bretter") or []:
        nr, nh, ng, art, ph, pg, dh, dg, uh, ug = (list(b) + [None] * 10)[:10]
        erg = {"forfeit_heim": "+ : −", "forfeit_gast": "− : +", "annulliert": "− : −"}.get(art) \
            or f"{halb(ph)} : {halb(pg)}"
        aus.append({"brett": nr, "heim": nh or "", "gast": ng or "", "erg": erg,
                    "dh": dh or "", "dg": dg or "", "mh": mglnr(uh) if MELDENUMMERN else "",
                    "mg": mglnr(ug) if MELDENUMMERN else "", "kampflos": art != "score",
                    "ph": ph, "pg": pg})
    return aus


def halb(x):
    if x is None:
        return ""
    return {0: "0", 0.5: "½", 1: "1"}.get(x, zahl(x))


def _kampf(d, m):
    heim, gegner, mein, sein, art = liga.sicht(d, m)
    h, g = liga.name_von(d, m["h"]), liga.name_von(d, m["g"])
    lok = (d.get("lokale") or {}).get(str(m["h"]), {}) or {}
    return {
        "runde": m["r"], "datum": datum_kurz(m.get("dt")), "zeit": uhrzeit(m.get("dt")),
        "heim": h, "gast": g, "heim_kurz": kurzname(d, m["h"]), "gast_kurz": kurzname(d, m["g"]), "gesp": bool(m.get("gesp")),
        "bh": liga.bp(m["bh"]) if m.get("gesp") else "", "bg": liga.bp(m["bg"]) if m.get("gesp") else "",
        "dh": m.get("dh") or "", "dg": m.get("dg") or "",
        "eigen": d["eigen"] in (m["h"], m["g"]), "wir_heim": m["h"] == d["eigen"],
        "art": art or "", "lokal": lok.get("zeilen") or [],
        "bretter": _bretter(d, m),
    }


def _spielerbilanz(d):
    """Eigene Spieler: Partien, Punkte, Bretter, Gegner-Schnitt, Leistung (ohne kampflose)."""
    kader = {k["name"]: k for k in d.get("kader") or []}
    s = {}
    for m in d["matches"]:
        if not m.get("gesp") or d["eigen"] not in (m["h"], m["g"]):
            continue
        heim = m["h"] == d["eigen"]
        for b in m.get("bretter") or []:
            nr, nh, ng, art, ph, pg, dh, dg = b[:8]
            name, pkt, gdwz = (nh, ph, dg) if heim else (ng, pg, dh)
            if not name:
                continue
            e = s.setdefault(name, {"name": name, "partien": 0, "pkt": 0.0, "bretter": set(),
                                    "gegner": [], "gpkt": [], "runden": {}})
            e["runden"][m["r"]] = halb(pkt) if art == "score" else ("+" if pkt else "−")
            e["partien"] += 1
            e["pkt"] += pkt or 0
            e["bretter"].add(nr)
            if art == "score" and gdwz:
                e["gegner"].append(gdwz)
                e["gpkt"].append(pkt or 0)
    aus = []
    for e in s.values():
        k = kader.get(e["name"], {})
        n = len(e["gegner"])
        niveau = round(sum(e["gegner"]) / n) if n else None
        lst = sp.leistung(niveau, sum(e["gpkt"]), n) if n else None
        aus.append({
            "name": e["name"], "nr": k.get("nr", ""), "stamm": bool(k.get("stamm")), "dwz": k.get("dwz") or "",
            "mgl": mglnr(k.get("url")) if MELDENUMMERN else "",
            "partien": e["partien"], "pkt": zahl(e["pkt"]),
            "proz": int(100 * e["pkt"] / e["partien"] + 0.5) if e["partien"] else 0,
            "bretter": ", ".join(str(x) for x in sorted(e["bretter"])),
            "niveau": niveau or "", "leistung": lst or "",
            "runden": {str(r): v for r, v in e["runden"].items()},
            "_sort": (k.get("nr") or 999),
        })
    aus.sort(key=lambda x: x["_sort"])
    for x in aus:
        x.pop("_sort")
    return aus


def _brettbeste(d):
    """Je Brett die besten Spieler der ganzen Liga (Punkte, dann Prozent, dann Leistung)."""
    s = {}
    for m in d["matches"]:
        if not m.get("gesp"):
            continue
        for b in m.get("bretter") or []:
            nr, nh, ng, art, ph, pg, dh, dg = b[:8]
            for name, team, pkt, gdwz, eigen_dwz in ((nh, m["h"], ph, dg, dh), (ng, m["g"], pg, dh, dg)):
                if not name or art == "annulliert":
                    continue
                e = s.setdefault((nr, name, team), {"pkt": 0.0, "n": 0, "g": [], "gp": [], "dwz": eigen_dwz})
                e["pkt"] += pkt or 0
                e["n"] += 1
                if art == "score" and gdwz:
                    e["g"].append(gdwz)
                    e["gp"].append(pkt or 0)
    bretter = {}
    for (nr, name, team), e in s.items():
        if e["n"] < BRETTBESTE_MIN_PARTIEN:
            continue
        niveau = round(sum(e["g"]) / len(e["g"])) if e["g"] else None
        bretter.setdefault(nr, []).append({
            "name": name, "team": liga.name_von(d, team), "eigen": team == d["eigen"], "dwz": e["dwz"] or "",
            "pkt": zahl(e["pkt"]), "n": e["n"], "proz": int(100 * e["pkt"] / e["n"] + 0.5),
            "leistung": (sp.leistung(niveau, sum(e["gp"]), len(e["g"])) if niveau else None) or "",
            "_k": (-e["pkt"], -e["pkt"] / e["n"]),
        })
    aus = []
    for nr in sorted(bretter):
        liste = sorted(bretter[nr], key=lambda x: x["_k"])[:BRETTBESTE_JE_BRETT]
        for x in liste:
            x.pop("_k")
        aus.append({"brett": nr, "spieler": liste})
    return aus


def _kreuztabelle(d):
    reihenfolge = [z["tlnr"] for z in d["tabelle"]]
    zellen = {}
    for m in d["matches"]:
        if m.get("gesp"):
            zellen[(m["h"], m["g"])] = liga.bp(m["bh"])
            zellen[(m["g"], m["h"])] = liga.bp(m["bg"])
    return {
        "teams": [{"platz": z["platz"], "name": liga.name_von(d, z["tlnr"]), "eigen": z["tlnr"] == d["eigen"],
                   "mp": z["mp"], "bp": liga.bp(z["bp"])} for z in d["tabelle"]],
        "zellen": [[("X" if a == b else zellen.get((a, b), "")) for b in reihenfolge] for a in reihenfolge],
    }


def _verlauf(d):
    """Platz jeder Mannschaft nach jeder Runde."""
    rt = d.get("runden_tabellen") or {}
    runden = sorted(int(r) for r in rt)
    linien = []
    for tl in sorted(d["teams"], key=int):
        tl = int(tl)
        punkte = []
        for r in runden:
            z = next((x for x in rt[str(r)] if x["tlnr"] == tl), None)
            punkte.append(z["platz"] if z else None)
        linien.append({"name": liga.name_von(d, tl), "kurz": kurzname(d, tl), "eigen": tl == d["eigen"], "plaetze": punkte,
                       "jetzt": punkte[-1] if punkte else None})
    linien.sort(key=lambda x: (x["jetzt"] or 99))
    return {"runden": runden, "linien": linien}


def eigen_finden(d):
    """Manche Ligen (Jugend-Turniere) liefern keine eigene Nummer: dann über den Vereinsnamen suchen."""
    if d.get("eigen") is not None:
        return d
    import re
    for tl, name in d["teams"].items():
        if re.search(r"Aschh|Feldkirchen|Kirchheim|\bAFK\b", name):
            return dict(d, eigen=int(tl))
    return d


def daten(d):
    d = eigen_finden(d)
    s = slug(d)
    rt = d.get("runden_tabellen") or {}
    runden = sorted(int(r) for r in rt)
    tabellen = []
    for i, r in enumerate(runden):
        vorher = rt[str(runden[i - 1])] if i else None
        zeilen, _ = _tabelle(d, rt[str(r)], vorher)
        tabellen.append({"runde": r, "zeilen": zeilen})
    letzte = rt[str(runden[-2])] if len(runden) > 1 else None
    tabelle, n = _tabelle(d, d["tabelle"], letzte)
    kaempfe = [_kampf(d, m) for m in d["matches"]]
    qr = os.path.join(QR_ORDNER, f"{s}.png")
    zeile = liga.eigene_zeile(d)
    stand = _dt(d.get("stand"))
    return {
        "slug": s, "kurz": d["kurz"], "klasse": d.get("klasse", ""),
        "saison": f'{d.get("saison_jahr", "")}/{str(int(d.get("saison_jahr", 0)) + 1)[-2:]}' if d.get("saison_jahr") else "",
        "eigen_name": liga.name_von(d, d["eigen"]), "aktuelle_runde": d.get("aktuelle_runde") or 0,
        "runden": d.get("runden") or 0, "bretter": d.get("bretter") or 0, "n_teams": n,
        "platz": zeile["platz"] if zeile else None,
        "auf": d.get("auf") or 0, "ab": d.get("ab") or 0, "auf_evtl": d.get("auf_evtl") or 0, "ab_evtl": d.get("ab_evtl") or 0,
        "stand": f"{stand.day}. {MONATE[stand.month - 1]} {stand.year}" if stand else "",
        "url": f"{WEBSITE}{liga.seite_datei(d)}", "qr": "/" + qr.replace(os.sep, "/") if os.path.exists(qr) else "",
        "mf": liga.vorstand.MANNSCHAFTSFUEHRER.get(d["kurz"], "") if hasattr(liga.vorstand, "MANNSCHAFTSFUEHRER") else "",
        "tabelle": tabelle, "tabellen": tabellen, "kaempfe": kaempfe,
        "spieler": _spielerbilanz(d), "brettbeste": _brettbeste(d),
        "kreuz": _kreuztabelle(d), "verlauf": _verlauf(d),
        "meldenummern": MELDENUMMERN,
    }


# ==========================================
# BAUEN
# ==========================================
def qr_erzeugen(teams, ueberschreiben=False):
    """Einmalig lokal (pip install segno): QR-Codes der Team-Seiten nach mannschaften/qr/."""
    import segno
    os.makedirs(QR_ORDNER, exist_ok=True)
    for d in teams:
        ziel = os.path.join(QR_ORDNER, f"{slug(d)}.png")
        if ueberschreiben or not os.path.exists(ziel):
            segno.make(f"{WEBSITE}{liga.seite_datei(d)}", error="m").save(ziel, scale=8, border=2, dark="#1c2d52")


def _typst(art, datei, ziel, runde=None):
    befehl = ["typst", "compile", "--root", ".", "--input", f"daten=/{datei.replace(os.sep, '/')}",
              "--input", f"art={art}", VORLAGE, ziel]
    if runde is not None:   # vor die beiden Dateinamen am Ende
        befehl[-2:-2] = ["--input", f"runde={runde}"]
    try:
        r = subprocess.run(befehl, capture_output=True, text=True)
    except OSError as e:          # Typst nicht installiert (z. B. lokal): dann eben keine PDFs
        print(f"Hinweis: Typst fehlt ({e}) – Mannschafts-PDFs werden nur auf GitHub gebaut.")
        raise
    if r.returncode:
        print(f"Hinweis: {ziel} nicht erstellt: {r.stderr.strip()[:300]}")
        return False
    return True


def bauen(d):
    """-> {art: [Dateinamen]} der erzeugten PDFs (relativ zur Website-Wurzel)."""
    os.makedirs(ORDNER, exist_ok=True)
    x = daten(d)
    datei = os.path.join(ORDNER, f"{x['slug']}.json")
    with open(datei, "w", encoding="utf-8") as f:
        json.dump(x, f, ensure_ascii=False, indent=1)
    fertig = {}
    if "saison" in ARTEN and _typst("saison", datei, os.path.join(ORDNER, f"{x['slug']}-saison.pdf")):
        fertig["saison"] = [f"{x['slug']}-saison.pdf"]
    if "verlauf" in ARTEN and x["verlauf"]["runden"] and _typst("verlauf", datei, os.path.join(ORDNER, f"{x['slug']}-verlauf.pdf")):
        fertig["verlauf"] = [f"{x['slug']}-verlauf.pdf"]
    if "spieltag" in ARTEN:
        for r in sorted({k["runde"] for k in x["kaempfe"] if k["eigen"] and k["gesp"]}):
            if _typst("spieltag", datei, os.path.join(ORDNER, f"{x['slug']}-runde-{r}.pdf"), runde=r):
                fertig.setdefault("spieltag", []).append(f"{x['slug']}-runde-{r}.pdf")
    return fertig


def alle_bauen(teams=None):
    teams = teams if teams is not None else liga.lade_teams()
    ergebnis = {}
    for d in teams:
        if d.get("archiv"):
            continue
        try:
            ergebnis[slug(d)] = bauen(d)
        except OSError:
            break
    return ergebnis


if __name__ == "__main__":
    import sys
    t = liga.lade_teams()
    if "qr" in sys.argv:
        qr_erzeugen(t, ueberschreiben=True)
    nur = [a for a in sys.argv[1:] if a != "qr"]
    print(alle_bauen([d for d in t if not nur or slug(d) in nur]))
