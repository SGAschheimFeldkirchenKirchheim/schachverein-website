"""SG AFK – "Nur für Mitglieder" (Vorhang)

Gesperrte Bereiche stehen weiter im HTML, werden für Nicht-Angemeldete aber verschwommen mit einem Schloss
angezeigt ("Anmelden / Registrieren"). Angemeldet = <html class="ist-mitglied"> (setzt templates/base.html
sofort beim Laden, wenn eine Sitzung gespeichert ist; konto.js nimmt sie wieder weg, wenn sie ungültig ist).
Kein echter Schutz: wer den Quelltext liest, sieht die Daten trotzdem.
"""
import html
import json

# ---------- Einstellungen ----------
SPERREN = {
    "termine": False,     # termine.html + "Diese Woche" auf der Startseite
    "berichte": 0,       # die N neuesten Berichte (0 = keine, alle öffentlich); ältere sind öffentlich
    "blitz": False,       # Blitzjahreswertung (alle Jahre)
    "prognose": False,    # Reiter "Prognose" der Mannschaften
    "rechner": False,     # Reiter "Tabellenrechner"
    "prep": False,        # Gegnervorbereitung: voraussichtliche Aufstellung, ♞/DB, Spielerkarten
}
# (Titel, Erklärung) – im Anmelde-Fenster (Registrieren), in der FAQ und auf der Spielerseite.
# Gesperrte Bereiche erscheinen nur, wenn sie oben auf True/Zahl stehen.
VORTEILE = [v for an_, v in [
    (SPERREN["prep"], ("Gegnervorbereitung", "voraussichtliche Aufstellung, Spielerkarten, Partien der Gegner (♞/DB)")),
    (SPERREN["prognose"] or SPERREN["rechner"], ("Prognose & Tabellenrechner", "wer steigt auf, wer ab – und was wäre, wenn …")),
    (SPERREN["termine"], ("Alle Termine", "Spielplan, Vereinsabende, Turniere – auch als Kalender-Abo")),
    (SPERREN["berichte"], ("Berichte zuerst lesen", f"die {SPERREN['berichte']} neuesten Berichte nur für Mitglieder")),
    (SPERREN["blitz"], ("Blitzjahreswertung", "Punkte, Platzierungen, alle Jahre")),
] if an_] + [
    ("Dein Brett live", "bei Vereinsturnieren siehst du sofort Brett, Farbe und Gegner"),
    ("Eigenes Profil", "Foto, Text, Lichess/Chess.com und der Haken „verifiziert“"),
    ("Berichte schreiben", "direkt auf der Website, mit Partien und Bildern"),
    ("Listen, Umfragen, Terminfinder", "mitmachen und selbst anlegen"),
    ("AFK on Tour", "deine Turniere eintragen"),
    ("Mail-Benachrichtigungen", "neue Berichte, Ergebnisse, Termine"),
    ("Ränge", "z. B. Spielleiter oder Jugendleiter auf deiner Spielerseite"),
]
FAQ_ANKER = "vorteile"   # faq.html#vorteile
# -----------------------------------


def an(was):
    return bool(SPERREN.get(was))


def berichte_anzahl():
    return int(SPERREN.get("berichte") or 0)


def box(inhalt, was="Diesen Bereich", klein=False):
    """Inhalt hinter den Vorhang. was = Satzanfang ("Die Termine", "Die Prognose" …)."""
    k = " klein" if klein else ""
    return (f'<div class="ms-sperre{k}"><div class="ms-inhalt">{inhalt}</div>'
            f'<div class="ms-schloss"><div class="ms-karte"><p class="ms-titel">🔒 Nur für Mitglieder</p>'
            f'<p>{html.escape(was)} sehen angemeldete Vereinsmitglieder. Registrieren dauert eine Minute.</p>'
            f'<p class="ms-knoepfe"><button type="button" class="kt-btn ms-login" data-ans="reg">Registrieren</button>'
            f'<button type="button" class="kt-btn leise ms-login" data-ans="login">Anmelden</button></p></div></div></div>')


def vorteile_liste(klasse="ms-vorteile"):
    return (f'<ul class="{klasse}">' + "".join(
        f'<li><b>{html.escape(t)}</b> – {html.escape(z)}</li>' for t, z in VORTEILE) + "</ul>")


def vorteile_json():
    return json.dumps([[t, z] for t, z in VORTEILE], ensure_ascii=False)


# Gemeinsames CSS (in design.css nicht nötig: render_page hängt es an jede Seite an)
CSS = """<style>
  .ms-sperre { position: relative; }
  .ms-schloss { display: none; }
  html:not(.ist-mitglied) .ms-inhalt { filter: blur(6px); pointer-events: none; user-select: none; max-height: 26rem; overflow: hidden;
    -webkit-mask-image: linear-gradient(#000 55%, transparent); mask-image: linear-gradient(#000 55%, transparent); }
  html:not(.ist-mitglied) .ms-sperre.klein .ms-inhalt { max-height: 11rem; }
  html:not(.ist-mitglied) .ms-sperre { min-height: 15rem; }
  html:not(.ist-mitglied) .ms-sperre.klein { min-height: 11rem; }
  html:not(.ist-mitglied) .ms-schloss { display: flex; position: absolute; inset: 0; align-items: flex-start; justify-content: center; padding: 2.5rem 1rem 0; z-index: 2; }
  html:not(.ist-mitglied) .ms-sperre.klein .ms-schloss { padding-top: .8rem; }
  .ms-karte { background: var(--surface, #fff); color: var(--text, inherit); border: 1px solid var(--border); border-radius: 14px; padding: 1.1rem 1.4rem;
    box-shadow: 0 8px 30px rgba(0,0,0,.18); max-width: 26rem; text-align: center; }
  .ms-karte p { margin: .3rem 0; }
  .ms-titel { font-weight: 700; font-size: 1.1rem; }
  .ms-knoepfe { display: flex; gap: .5rem; justify-content: center; flex-wrap: wrap; margin-top: .7rem !important; }
  .ms-sperre.klein .ms-karte { padding: .7rem 1rem; font-size: .92rem; }
  /* einzelne Zellen (♞/DB): nur ein Schloss */
  html:not(.ist-mitglied) .ms-zelle > * { display: none !important; }
  html:not(.ist-mitglied) .ms-zelle::after { content: "🔒"; opacity: .45; font-size: .8em; }
  html:not(.ist-mitglied) .ms-weg { display: none !important; }
  html.ist-mitglied .ms-gast { display: none !important; }
  .ms-schild { font-size: .78rem; font-weight: 700; padding: .1rem .5rem; border-radius: 999px; background: #e8a33d; color: #1c2d52; white-space: nowrap; }
  html.ist-mitglied .ms-schild { display: none; }
  .ms-vorteile { margin: .6rem 0; padding-left: 1.2rem; display: grid; gap: .3rem; }
</style>"""
