"""SG AFK – DWZ-Liste aller Mitglieder (dwz-liste.html)

Daten: DSB-Vereinsliste, die der Build ohnehin lädt (build_site.dsb_liste). Ist der Schachbund nicht
erreichbar, wird der letzte Stand aus DATEI genommen. Namen verlinken auf die Spielerseite, die Veränderung
kommt aus der eigenen DWZ-Aufzeichnung (spieler/dwz_verlauf.json).
"""
import datetime
import html
import json
import os

# ---------- Einstellungen ----------
SEITE = "dwz-liste.html"
TITEL = "DWZ-Liste"
DATEI = "dwz_liste.json"         # letzter Stand vom Schachbund (mit committen)
DSB_LINK = "https://www.schachbund.de/dwz-vereine/22061.html"
OHNE_DWZ_ZEIGEN = True           # Mitglieder ohne DWZ unten mit "–"
ELO_ZEIGEN = True
INDEX_ZEIGEN = True              # Anzahl ausgewerteter Turniere (DWZ-Index)
# -----------------------------------

esc = html.escape


def _int(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


def laden(dsb):
    """dsb = Liste vom Schachbund (oder [] bei Fehler) -> (Einträge, Stand-Datum, frisch?)."""
    if dsb:
        eintraege = [{"vorname": p.get("vorname") or "", "nachname": p.get("nachname") or "",
                      "dwz": _int(p.get("dwz")), "index": _int(p.get("dwz_index") or p.get("index")),
                      "elo": _int(p.get("elo"))} for p in dsb]
        stand = datetime.date.today().isoformat()
        with open(DATEI, "w", encoding="utf-8") as f:
            json.dump({"stand": stand, "spieler": eintraege}, f, ensure_ascii=False, indent=0)
        return eintraege, stand, True
    try:
        with open(DATEI, encoding="utf-8") as f:
            d = json.load(f)
        return d.get("spieler", []), d.get("stand", ""), False
    except (OSError, ValueError):
        return [], "", False


def _veraenderung(punkte):
    """[[datum, dwz], ...] -> (Differenz, Datum der letzten Änderung) oder (None, None)."""
    if not punkte or len(punkte) < 2:
        return None, None
    (_, alt), (wann, neu) = punkte[-2], punkte[-1]
    if alt is None or neu is None:
        return None, None
    return neu - alt, wann


def bauen(dsb, render_page, seite_von, verlauf):
    """seite_von(vorname, nachname) -> (Pfad der Spielerseite oder "", slug); verlauf = {slug: [[datum, dwz], ...]}."""
    eintraege, stand, frisch = laden(dsb)
    if not eintraege:
        print("DWZ-Liste: keine Daten (Schachbund nicht erreichbar und kein gespeicherter Stand).")
        return 0
    zeilen = []
    for e in eintraege:
        if e["dwz"] is None and not OHNE_DWZ_ZEIGEN:
            continue
        name = f'{e["vorname"]} {e["nachname"]}'.strip()
        pfad, sl = seite_von(e["vorname"], e["nachname"])
        diff, wann = _veraenderung(verlauf.get(sl)) if sl else (None, None)
        zeilen.append((e, name, pfad, diff, wann))
    zeilen.sort(key=lambda z: (z[0]["dwz"] is None, -(z[0]["dwz"] or 0), z[0]["nachname"].lower()))
    mit = [z[0]["dwz"] for z in zeilen if z[0]["dwz"]]
    schnitt = round(sum(mit) / len(mit)) if mit else None

    def zelle(wert, sortwert=None):
        sw = wert if sortwert is None else sortwert
        return f'<td data-s="{"" if sw is None else sw}">{"–" if wert is None else wert}</td>'

    rows = []
    platz = 0
    for e, name, pfad, diff, wann in zeilen:
        if e["dwz"]:
            platz += 1
        link = f'<a href="{esc(pfad)}">{esc(name)}</a>' if pfad else esc(name)
        if diff:
            d = datetime.date.fromisoformat(wann).strftime("%d.%m.%Y") if wann else ""
            pfeil = f'<span class="dl-{"plus" if diff > 0 else "minus"}" title="seit {d}">{diff:+d}</span>'
        else:
            pfeil = ""
        rows.append(f'<tr><td data-s="{platz if e["dwz"] else ""}">{platz if e["dwz"] else ""}</td>'
                    f'<td class="dl-name" data-s="{esc(e["nachname"].lower() + " " + e["vorname"].lower(), quote=True)}">{link}</td>'
                    f'{zelle(e["dwz"])}'
                    f'<td data-s="{diff if diff is not None else 0}">{pfeil}</td>'
                    + (zelle(e["index"]) if INDEX_ZEIGEN else "")
                    + (zelle(e["elo"]) if ELO_ZEIGEN else "") + "</tr>")
    kopf = ('<th data-typ="zahl" data-start="auf" aria-sort="ascending">#</th><th data-typ="text" data-start="auf">Name</th>'
            '<th data-typ="zahl">DWZ</th><th data-typ="zahl" title="Veränderung bei der letzten Auswertung">±</th>'
            + ('<th data-typ="zahl" title="Anzahl ausgewerteter Turniere">Index</th>' if INDEX_ZEIGEN else "")
            + ('<th data-typ="zahl">Elo</th>' if ELO_ZEIGEN else ""))
    stand_txt = datetime.date.fromisoformat(stand).strftime("%d.%m.%Y") if stand else "?"
    content = f"""
    <a href="mannschaften.html" class="dl-zurueck">← Mannschaften</a>
    <h1>{esc(TITEL)}</h1>
    <p class="lead">Alle {len(eintraege)} Mitglieder mit ihrer aktuellen DWZ – {len(mit)} mit Wertung{f", Ø {schnitt}" if schnitt else ""}.
      Spaltenkopf anklicken zum Sortieren.</p>
    <p class="dl-stand">Stand: {stand_txt}{"" if frisch else " (Schachbund gerade nicht erreichbar – letzter Stand)"} ·
      <a href="{esc(DSB_LINK)}" target="_blank" rel="noopener">Offizielle Liste beim Schachbund ↗</a></p>
    <div class="table-responsive"><table class="dl-tab"><thead><tr>{kopf}</tr></thead><tbody>
      {"".join(rows)}
    </tbody></table></div>
    {SKRIPT}"""
    render_page(TITEL, content, SEITE, extra_styles=CSS,
                description=f"DWZ-Liste der SG Aschheim/Feldkirchen/Kirchheim – {len(eintraege)} Mitglieder, Stand {stand_txt}.")
    print(f"DWZ-Liste: {len(eintraege)} Mitglieder{'' if frisch else ' (letzter Stand)'}")
    return len(eintraege)


CSS = """<style>
  .dl-zurueck { text-decoration: none; }
  .dl-stand { color: #6b7280; font-size: .92rem; }
  .dl-tab { width: 100%; max-width: 820px; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .dl-tab th, .dl-tab td { padding: .45rem .6rem; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
  .dl-tab th.dl-name, .dl-tab td.dl-name, .dl-tab th:nth-child(2) { text-align: left; }
  .dl-tab thead th { background: var(--accent, #1c2d52); color: #fff; cursor: pointer; user-select: none; position: sticky; top: 0; }
  .dl-tab thead th[aria-sort="ascending"]::after { content: " ▲"; font-size: .7em; }
  .dl-tab thead th[aria-sort="descending"]::after { content: " ▼"; font-size: .7em; }
  .dl-tab tbody tr:nth-child(even) > * { background: var(--soft); }
  .dl-tab td:first-child { color: #6b7280; }
  .dl-tab a { color: inherit; text-decoration: none; border-bottom: 1px dotted currentColor; }
  .dl-plus { color: #15803d; font-weight: 600; }
  .dl-minus { color: #b91c1c; font-weight: 600; }
</style>"""

SKRIPT = """<script>
(function () {
  var tab = document.querySelector(".dl-tab"); if (!tab) return;
  var ths = tab.querySelectorAll("thead th"), body = tab.tBodies[0];
  [].forEach.call(ths, function (th, i) {
    th.addEventListener("click", function () {
      var jetzt = th.getAttribute("aria-sort");                         // nochmal klicken = umdrehen
      var auf = jetzt ? jetzt !== "ascending" : th.dataset.start === "auf"; // DWZ/Elo zuerst absteigend
      [].forEach.call(ths, function (x) { x.removeAttribute("aria-sort"); });
      th.setAttribute("aria-sort", auf ? "ascending" : "descending");
      var zeilen = [].slice.call(body.rows);
      zeilen.sort(function (a, b) {
        var x = a.cells[i].dataset.s, y = b.cells[i].dataset.s;
        if (x === "" || y === "") return (x === "") - (y === "");            // ohne Wert immer unten
        var r = th.dataset.typ === "text" ? x.localeCompare(y, "de") : (+x) - (+y);
        return auf ? r : -r;
      });
      zeilen.forEach(function (z) { body.appendChild(z); });
    });
  });
})();
</script>"""
