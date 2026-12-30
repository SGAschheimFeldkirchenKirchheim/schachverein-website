"""
Jugend-Seite (jugend.html) und die Jugend-Karte auf der Mannschaften-Übersicht.

Alles, was sich pro Saison ändert, steht oben unter EINSTELLUNGEN.
Die Termine kommen automatisch aus der Spalte "Jugend" in termine/termine.typ,
Jugendberichte aus allen Berichten mit der Zeile  #kategorie[Jugend].
build_site.py ruft seite() und mannschaften_karte() auf.
"""

import html
import os
import re

# ==========================================
# EINSTELLUNGEN
# ==========================================
SAISON = "2026/27"

TRAINING = {
    "tag": "Jeden Freitag",
    "zeit": "18:00 – 19:30 Uhr",
    "ort": "Gymnasium Kirchheim, Heimstettner Str. 20, 85551 Kirchheim",
}

ANSPRECHPARTNER = {
    "name": "Anton Mai",
    "rolle": "Jugendleiter",
    "mail": "anton.mai92@yahoo.de",   # leer = Kontakt über das Kontaktformular
}

# Anzahl Kinder & Jugendliche im Verein. Die Datei schreibt das DWZ-Skript (GetDWZTypst/main.py).
# Fehlt sie, entfällt der Satz einfach.
JUGEND_DATEI = "daten/jugend_anzahl.txt"

# Spalte in termine/termine.typ, aus der die Jugendtermine kommen
TERMINE_SPALTE = "Jugend"
TERMINE_ANZAHL = 8             # wie viele kommende Termine angezeigt werden

# Jugendmannschaften der Saison (Reihenfolge = Anzeige)
#   name:   Anzeigename auf der Karte
#   liga:   Wettbewerb / Spielklasse
#   ebene:  Kurzinfo darunter (z. B. Veranstalter)
#   termin: Regex auf den Text in der Jugend-Spalte -> "Nächster Termin" auf der Karte
#   url:    Tabelle/Ergebnisse (öffnet in neuem Tab); "" = ohne Link
#   kurz:   optional: Name des Teams im Tabellenrechner (config.json "name", z. B. "U20 II").
#           Liefert der Tabellenrechner dazu Daten, verlinkt die Karte auf die eigene Teamseite
#           (Tabelle, Spieltage, Spieler, ...) statt auf url.
#   aktiv:  False = Karte ausblenden (z. B. Team noch nicht gemeldet)
TEAMS = [
    {
        "name": "U20 I",
        "liga": "U20 Landesliga Süd",
        "ebene": "Bayerische Jugendligen",
        "termin": r"Landesliga Süd",
        "url": "https://ligamanager.schachbund-bayern.de/bsj/2026-2027/u20-landesliga-sued-2610/spielplan",
        "aktiv": True,
    },
    {
        "name": "U20 II",
        "liga": "1. Jugend-Bezirksliga",
        "ebene": "Münchner U20-Mannschaftsmeisterschaft",
        "termin": r"U20 MMM,\s*1\.\s*Liga",
        "url": "https://www.schachbezirk-muenchen.de/mm-u20.html",
        "aktiv": True,
    },
    {
        "name": "U20 III",
        "liga": "Jugend-Bezirksliga (ab 2. Liga)",
        "ebene": "Münchner U20-Mannschaftsmeisterschaft",
        "termin": r"U20 MMM,\s*Ab 2\.\s*Liga",
        "url": "https://www.schachbezirk-muenchen.de/mm-u20.html",
        "aktiv": False,        # auf True setzen, sobald gemeldet
    },
    {
        "name": "U16",
        "liga": "2. Liga",
        "ebene": "Münchner U16-Mannschaftsmeisterschaft",
        "termin": r"U16",
        "url": "https://www.schachbezirk-muenchen.de/mm-u16-u14.html",
        "aktiv": True,
    },
    {
        "name": "U14",
        "liga": "3. Liga",
        "ebene": "Münchner U14-Mannschaftsmeisterschaft",
        "termin": r"U14",
        "url": "https://www.schachbezirk-muenchen.de/mm-u16-u14.html",
        "aktiv": True,
    },
]

# Erfolge (neueste zuerst): kommen automatisch aus der Geschichte (Titel, Platz 1, erstmals höhere Liga).
# ERFOLGE_EXTRA: zusätzliche Erfolge von Hand, z. B. Einzelerfolge: ("2022/23", "Fabian Müller 6. der Bayerischen U16-Meisterschaft")
ERFOLGE = []
ERFOLGE_EXTRA = []
ERFOLGE_SICHTBAR = 5      # so viele sofort, der Rest klappt auf

# Fragen von Eltern (Frage, Antwort als HTML). {beitrag} = Jahresbeitrag Kinder aus build_site.BEITRAEGE
FAQ = [
    ("Braucht mein Kind Vorkenntnisse?",
     "Nein. Die Regeln lernen Einsteiger im Training. Fortgeschrittene trainieren auf ihrem Niveau weiter."),
    ("Muss man sich anmelden?",
     "Eine Pflicht ist es nicht – und Anmelden heißt auch nicht Mitglied werden. Eine kurze Nachricht vorher hilft uns aber sehr: "
     "Dann wissen wir, dass Ihr Kind kommt, können uns Zeit nehmen und schauen, auf welchem Stand es ist und in welcher Gruppe "
     "es am besten mitspielt. Ein Satz genügt („Hallo, wir kommen am Freitag vorbei“) – per "
     '<a href="mailto:anton.mai92@yahoo.de">Mail an unseren Jugendleiter</a> oder über das <a href="kontakt.html">Kontaktformular</a>.'),
    ("Wie oft kann man schnuppern?",
     "Bis zu dreimal kostenlos und unverbindlich. Danach entscheiden Sie, ob Ihr Kind Mitglied werden möchte."),
    ("Was kostet es?",
     "Schnuppern ist kostenlos und unverbindlich. Die Mitgliedschaft kostet für Kinder und Schüler {beitrag} im Jahr "
     '(<a href="mitgliederantrag.pdf" download>Mitgliedsantrag als PDF</a>).'),
    ("Muss mein Kind Mannschaft spielen?",
     "Nein, das ist freiwillig. Wer Lust auf Wettkämpfe hat, kann in einer unserer Jugendmannschaften "
     "oder bei Jugendturnieren mitspielen."),
]

# Weiterführende Links
LINKS = [
    ("Münchner Schachjugend", "https://www.schachbezirk-muenchen.de/jugend.html"),
    ("Bayerische Schachjugend", "https://bayerische-schachjugend.de/"),
]


# ==========================================
# HILFSFUNKTIONEN
# ==========================================
def esc(x):
    return html.escape(str(x if x is not None else ""))


def plain(s):
    return re.sub(r"<[^>]+>", "", s or "").strip()


def jugend_anzahl():
    try:
        with open(JUGEND_DATEI, encoding="utf-8") as f:
            wert = int(f.read().strip())
        return wert if wert > 0 else None
    except (OSError, ValueError):
        return None


def aktive_teams():
    return [t for t in TEAMS if t.get("aktiv", True)]


def naechster_termin(team, termine):
    if not team.get("termin"):
        return None
    rx = re.compile(team["termin"], re.I)
    return next((t for t in termine if rx.search(plain(t["title"]))), None)


# ==========================================
# BAUSTEINE
# ==========================================
def team_karte(t, termine, liga_seiten=None):
    nt = naechster_termin(t, termine)
    nt_text = f'Nächster Termin: <strong>{nt["when"]}</strong>' if nt else "Termine folgen"
    inner = f"""
        <h3>{esc(t["name"])} <span class="team-klasse">{esc(t["liga"])}</span></h3>
        <p>{esc(t.get("ebene", ""))}</p>
        <p>{nt_text}</p>
        <p translate="no">{esc(plain(nt["title"])) if nt else ""}</p>"""
    seite_intern = (liga_seiten or {}).get(t.get("kurz") or t["name"])
    if seite_intern:
        return f"""
      <a class="card team-karte team-jugend" href="{esc(seite_intern)}">{inner}
        <span class="k-mehr">Tabelle, Spieltage, Spieler →</span>
      </a>"""
    if t.get("url"):
        return f"""
      <a class="card team-karte team-jugend" href="{esc(t["url"])}" target="_blank" rel="noopener">{inner}
        <span class="k-mehr">Ergebnisse ↗</span>
      </a>"""
    return f"""
      <div class="card team-karte team-jugend">{inner}
        <span class="k-mehr"></span>
      </div>"""


def termin_zeile(ev):
    return f"""
        <a class="event-card" href="termine.html" data-date="{ev["date"].isoformat()}">
          <div class="ev-date">{ev["when"]}</div>
          <div class="ev-title" translate="no">{ev["title"]}</div>
          <div class="ev-teams"></div>
        </a>"""


def bericht_karte(r):
    return f"""
        <div class="card news-card">
          <h3 translate="no">{r["title"]}</h3>
          <p class="news-meta">{r["meta"]}</p>
          <p class="news-snippet">{r["snippet"]}</p>
          <a href="berichte/{r["filename"]}">Weiterlesen →</a>
        </div>"""


def kontakt_html():
    a = ANSPRECHPARTNER
    weg = (f'<a href="mailto:{esc(a["mail"])}">{esc(a["mail"])}</a>' if a.get("mail")
           else '<a href="kontakt.html">über das Kontaktformular</a>')
    return f'<p><strong>{esc(a["name"])}</strong><br>{esc(a["rolle"])}</p><p>Erreichbar {weg}.</p>'


# ==========================================
# SEITEN
# ==========================================
def faq_html(beitrag):
    if not FAQ:
        return ""
    eintraege = "".join(f"<details class='jugend-faq'><summary>{esc(f)}</summary><p>{a.format(beitrag=esc(beitrag))}</p></details>"
                        for f, a in FAQ)
    return f"""
    <section>
      <div class="section-head"><h2>Fragen von Eltern</h2></div>
      {eintraege}
    </section>"""


def seite(termine, berichte, beitrag="", liga_seiten=None):
    """jugend.html. termine: kommende Termine der Jugend-Spalte, berichte: Jugendberichte.
    Rückgabe (content, styles)."""
    teams = aktive_teams()
    karten = "".join(team_karte(t, termine, liga_seiten) for t in teams)

    termine_html = (f'<div class="events-grid jugend-termine">{"".join(termin_zeile(e) for e in termine[:TERMINE_ANZAHL])}</div>'
                    '<p class="klein"><a href="termine.html">Ganzer Spielplan →</a> · '
                    '<a href="kalender/jugend.ics">Jugendtermine als Kalender abonnieren</a></p>'
                    if termine else "<p>Aktuell stehen keine Jugendtermine an.</p>")

    berichte_html = ""
    if berichte:
        berichte_html = f"""
    <section>
      <div class="section-head"><h2>Berichte aus der Jugend</h2><a href="berichte.html">Alle Berichte →</a></div>
      <div class="grid jugend-berichte">{"".join(bericht_karte(r) for r in berichte[:3])}</div>
    </section>"""

    erfolge_html = ""
    if ERFOLGE:
        def li(e):
            s, t = e[0], e[1]
            gold = len(e) > 2 and e[2]
            return f'<li><b>{esc(s)}</b><span{" class=gold" if gold else ""}>{esc(t)}</span></li>'
        sofort = "".join(li(e) for e in ERFOLGE[:ERFOLGE_SICHTBAR])
        rest = "".join(li(e) for e in ERFOLGE[ERFOLGE_SICHTBAR:])
        mehr = (f'<details class="jugend-mehr"><summary>Alle Erfolge ({len(ERFOLGE)})</summary><ul class="jugend-erfolge">{rest}</ul></details>'
                if rest else "")
        erfolge_html = f"""
      <div class="card jugend-box">
        <h3>Erfolge</h3>
        <ul class="jugend-erfolge">{sofort}</ul>{mehr}
        <p class="klein" style="margin-top:.6rem"><a href="geschichte.html#u20">Mehr in der Geschichte →</a></p>
      </div>"""

    links_html = "".join(f'<li><a href="{esc(u)}" target="_blank" rel="noopener">{esc(n)} ↗</a></li>'
                         for n, u in LINKS)

    anzahl = jugend_anzahl()
    anzahl_satz = f" Über {anzahl // 10 * 10} Kinder und Jugendliche spielen schon bei uns." if anzahl and anzahl >= 10 else ""
    content = f"""
    <h1>Jugend</h1>
    <p class="jugend-intro">Schach für Kinder und Jugendliche: Bei uns lernen Einsteiger die Regeln,
      und Fortgeschrittene spielen in unseren Jugendmannschaften um Punkte.{anzahl_satz}
      Schnuppern ist kostenlos (bis zu dreimal) – sag uns am besten kurz vorher Bescheid.</p>

    <section>
      <div class="section-head"><h2>Jugendmannschaften {esc(SAISON)}</h2></div>
      <div class="grid-3 team-grid">{karten}</div>
    </section>

    <div class="jugend-boxen">
      <div class="card jugend-box jugend-training">
        <h3>Jugendtraining</h3>
        <p><strong>{esc(TRAINING["tag"])}, {esc(TRAINING["zeit"])}</strong></p>
        <p><a href="spielort.html">{esc(TRAINING["ort"])}</a> – <a href="spielort.html">Anfahrt &amp; Lageplan</a></p>
        <p><a class="btn" href="ueber-uns.html#neu-hier">Zum Schnuppern vorbeikommen →</a></p>
      </div>
      <div class="card jugend-box">
        <h3>Ansprechpartner</h3>
        {kontakt_html()}
      </div>
      {erfolge_html}
    </div>


    <section>
      <div class="section-head"><h2>Nächste Jugendtermine</h2></div>
      {termine_html}
    </section>
    {berichte_html}
    {faq_html(beitrag)}

    <section>
      <div class="section-head"><h2>Weitere Infos</h2></div>
      <ul class="jugend-links">{links_html}</ul>
    </section>
    """
    return content, STYLES


def mannschaften_karte(termine):
    """Karte für mannschaften.html, die auf die Jugendseite verweist (HTML-String)."""
    teams = aktive_teams()
    ligen = " · ".join(t["liga"] for t in teams[:2])
    rest = " · ".join(t["name"] for t in teams[2:])
    nt = termine[0] if termine else None
    return f"""
      <a class="card team-karte team-jugend" href="jugend.html">
        <h3>Jugend <span class="team-klasse">{len(teams)} Teams</span></h3>
        <p>{esc(ligen)}</p>
        <p>{esc(rest)}</p>
        <p>{f'Nächster Termin: {nt["when"]}' if nt else ""}</p>
        <span class="k-mehr">Zur Jugendseite →</span>
      </a>"""


STYLES = """<style>
      .klein { font-size: 0.85rem; color: var(--muted); }
      .jugend-intro { max-width: 50rem; font-size: 1.05rem; }
      .jugend-boxen { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; margin: 1.5rem 0 2rem; }
      .jugend-box { padding: 1.1rem 1.3rem; border-top: 4px solid var(--jugend); }
      .jugend-box h3 { margin-top: 0; }
      .jugend-box p { margin: 0.35rem 0; }
      .jugend-erfolge { list-style: none; padding: 0; margin: .4rem 0 0; }
      .jugend-erfolge li { display: grid; grid-template-columns: 4.6rem 1fr; gap: .5rem; padding: .3rem 0; border-bottom: 1px solid var(--line, #eee); }
      .jugend-erfolge li:last-child { border-bottom: 0; }
      .jugend-erfolge b { font-variant-numeric: tabular-nums; color: var(--muted); font-weight: 600; }
      .jugend-erfolge .gold { font-weight: 600; }
      .jugend-mehr summary { cursor: pointer; color: var(--link-c); margin-top: .4rem; }
      .jugend-box ul { padding-left: 1.2rem; margin: 0.3rem 0 0; }
      .jugend-training .btn { display: inline-block; margin-top: 0.5rem; text-decoration: none; padding: 0.5rem 1rem; }
      section { margin-top: 2rem; }
      .section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
      .team-grid .team-karte { color: inherit; text-decoration: none; }
      .k-mehr { font-weight: bold; color: var(--link); font-size: 0.9rem; }
      .team-klasse { font-size: 0.8rem; font-weight: bold; border-radius: 999px; padding: 0.05rem 0.65rem; vertical-align: middle; }
      a.team-karte:hover { border-color: var(--link); }
      .jugend-termine > .event-card:first-child { border-top-width: 1px; border-radius: var(--radius) var(--radius) 0 0; }
      .jugend-termine > .event-card:last-child { border-radius: 0 0 var(--radius) var(--radius); }
      .jugend-termine > .event-card:only-child { border-radius: var(--radius); }
      .jugend-termine > .event-card { border-left-color: var(--jugend); color: inherit; text-decoration: none; }
      .jugend-berichte { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
      .jugend-links { padding-left: 1.2rem; }
      .jugend-faq { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem 1rem; margin-bottom: 0.5rem; }
      .jugend-faq summary { cursor: pointer; font-weight: 600; color: var(--head); }
      .jugend-faq p { margin: 0.6rem 0 0.2rem; }
    </style>"""
