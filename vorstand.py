"""
Vorstand, Ämter und Mannschaftsführer – an EINER Stelle pflegen.

Erscheint automatisch auf
  - der Kontaktseite (Platzhalter <!-- VORSTAND --> und <!-- MANNSCHAFTSFUEHRER --> in seiten/kontakt.html),
  - den Spielerseiten (Abzeichen unter dem Namen, wie die Ränge aus der Verwaltung),
  - den Mannschaftsseiten AFK 1-6 ("Mannschaftsführer: …").
Namen genau so schreiben wie in der DSB-Mitgliederliste (Vor- und Nachname), dann wird automatisch
auf die Spielerseite verlinkt (jedes DSB-Mitglied hat eine, ALLE_MITGLIEDER_SEITE in spieler.py).
"""

import html
import os

# ==========================================
# EINSTELLUNGEN
# ==========================================
# (Amt, Name, Kontakt-Mail oder "")
AEMTER = [
    ("1. Vorstand", "Andreas Schwarz", "vorstand@sg-afk.de"),
    ("2. Vorstand", "Ronny Damaske", "ronnson74@yahoo.de"),
    ("Spielleiter", "Pierre Tassell", "spielleiter@sg-afk.de"),
    ("2. Spielleiter", "Korbinian Ruff", "spielleiter@sg-afk.de"),
    ("1. Kassenwart", "Frederik Prause", "kasse@sg-afk.de"),
    ("2. Kassenwart", "Arthur Krumm", "kasse@sg-afk.de"),
    ("Jugendleiter", "Anton Mai", "anton.mai92@yahoo.de"),
    ("Pressewart / Schriftführer", "Peter Esser", "peteresser@aol.com"),
]

# Mannschaft (wie "kurz" auf der Website) -> Mannschaftsführer
MANNSCHAFTSFUEHRER = {
    "AFK 1": "Pierre Tassell",
    "AFK 2": "Korbinian Ruff",
    "AFK 3": "Korbinian Ruff",
    "AFK 4": "Tobias Felser",
    "AFK 5": "Bastian Fischer",
    "AFK 6": "Andreas Schwarz",
}
MF_MAIL = "spielleiter@sg-afk.de"    # Kontakt zu den Mannschaftsführern ("" = keiner)

FARBE_AMT = "#1c2d52"                # Abzeichen auf der Spielerseite
FARBE_MF = "#0f766e"
# ==========================================

esc = html.escape


def _norm(name):
    return " ".join(str(name or "").lower().split())


def abzeichen(name):
    """Abzeichen für die Spielerseite: [{'name', 'farbe'}]."""
    n = _norm(name)
    out = [{"name": amt, "farbe": FARBE_AMT} for amt, wer, _ in AEMTER if _norm(wer) == n]
    teams = [k for k, wer in MANNSCHAFTSFUEHRER.items() if _norm(wer) == n]
    if teams:
        if len(teams) == 1:
            text = teams[0]
        elif all(t.startswith("AFK ") for t in teams):
            nummern = [t.split()[-1] for t in teams]
            text = "AFK " + ", ".join(nummern[:-1]) + " & " + nummern[-1]
        else:
            text = ", ".join(teams)
        out.append({"name": f"Mannschaftsführer {text}", "farbe": FARBE_MF})
    return out


def mannschaftsfuehrer(kurz):
    return MANNSCHAFTSFUEHRER.get(kurz, "")


def _person(name, link_fn):
    pfad = link_fn(name) if link_fn else None
    return f'<a href="{esc(pfad)}">{esc(name)}</a>' if pfad else esc(name)


def kontakt_vorstand_html(link_fn=None):
    """Karte 'Vorstand & Ämter' für die Kontaktseite. link_fn(name) -> Pfad der Spielerseite oder None."""
    zeilen = []
    for amt, wer, mail in AEMTER:
        m = f'<br><a href="mailto:{esc(mail)}">{esc(mail)}</a>' if mail else ""
        zeilen.append(f'<p><strong>{esc(amt)}:</strong> {_person(wer, link_fn)}{m}</p>')
    return ('<section class="kontakt-card" aria-labelledby="h-vorstand">\n'
            '      <h2 id="h-vorstand">Vorstand &amp; Ämter</h2>\n      ' + "\n      ".join(zeilen) + "\n    </section>")


def kontakt_mf_html(link_fn=None, seite_fn=None):
    """Karte 'Mannschaftsführer' für die Kontaktseite. seite_fn(kurz) -> Mannschaftsseite oder None."""
    zeilen = []
    for kurz, wer in MANNSCHAFTSFUEHRER.items():
        team = seite_fn(kurz) if seite_fn else None
        t = f'<a href="{esc(team)}">{esc(kurz)}</a>' if team else esc(kurz)
        zeilen.append(f"<li><strong>{t}:</strong> {_person(wer, link_fn)}</li>")
    mail = (f'<p>Fragen zu Aufstellung und Spieltagen: <a href="mailto:{esc(MF_MAIL)}">{esc(MF_MAIL)}</a></p>'
            if MF_MAIL else "")
    return ('<section class="kontakt-card" aria-labelledby="h-mf">\n'
            '      <h2 id="h-mf">Mannschaftsführer</h2>\n'
            f'      <ul class="kontakt-mf">{"".join(zeilen)}</ul>\n      {mail}\n    </section>')


def spielerseite_wenn_da(pfad_fn, bekannte=()):
    """Hilfsfunktion: link_fn, die nur verlinkt, wenn die Spielerseite existiert."""
    def f(name):
        p = pfad_fn(name)
        return p if (p in bekannte or os.path.exists(p)) else None
    return f
