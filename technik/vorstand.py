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

# Mannschaft (wie "kurz" auf der Website) -> Mannschaftsführer (mehrere: als Liste)
JUGEND_MF = ["Andreas Schwarz", "Anton Mai"]
MANNSCHAFTSFUEHRER = {
    "AFK 1": "Pierre Tassell",
    "AFK 2": "Korbinian Ruff",
    "AFK 3": "Korbinian Ruff",
    "AFK 4": "Tobias Felser",
    "AFK 5": "Bastian Fischer",
    "AFK 6": "Andreas Schwarz",
    "Senioren": "Andreas Schwarz",
    "U20 I": JUGEND_MF,
    "U20 II": JUGEND_MF,
    "U16": JUGEND_MF,
    "U14": JUGEND_MF,
}
MF_MAIL = "spielleiter@sg-afk.de"    # Kontakt zu den Mannschaftsführern ("" = keiner)

FARBE_AMT = "#1c2d52"                # Abzeichen auf der Spielerseite
FARBE_MF = "#0f766e"
# ==========================================

esc = html.escape


def _norm(name):
    return " ".join(str(name or "").lower().split())


def namen(wer):
    """Eintrag aus MANNSCHAFTSFUEHRER -> Liste von Namen."""
    return [w for w in (wer if isinstance(wer, (list, tuple)) else [wer]) if w]


def abzeichen(name):
    """Abzeichen für die Spielerseite: [{'name', 'farbe'}]."""
    n = _norm(name)
    out = [{"name": amt, "farbe": FARBE_AMT} for amt, wer, _ in AEMTER if _norm(wer) == n]
    teams = [k for k, wer in MANNSCHAFTSFUEHRER.items() if n in (_norm(w) for w in namen(wer))]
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
    """-> Liste der Mannschaftsführer (leer, wenn keiner eingetragen)."""
    return namen(MANNSCHAFTSFUEHRER.get(kurz))


def _person(name, link_fn):
    pfad = link_fn(name) if link_fn else None
    return f'<a href="{esc(pfad)}">{esc(name)}</a>' if pfad else esc(name)


MAIL_ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" '
             'fill="none" stroke="currentColor" stroke-width="2"/><path d="m4 7 8 6 8-6" fill="none" '
             'stroke="currentColor" stroke-width="2"/></svg>')


def _kuerzel(name):
    return "".join(w[0] for w in str(name).split()[:2]).upper()


def kontakt_vorstand_html(link_fn=None, foto_fn=None):
    """Personenkarten 'Vorstand & Ämter' für die Kontaktseite.
    link_fn(name) -> Spielerseite oder None; foto_fn(name) -> Bildpfad oder None (sonst Kürzel)."""
    karten = []
    for amt, wer, mail in AEMTER:
        foto = foto_fn(wer) if foto_fn else None
        av = f'<img src="{esc(foto)}" alt="">' if foto else esc(_kuerzel(wer))
        m = (f'<a class="pk-m" href="mailto:{esc(mail)}" title="{esc(mail)}" aria-label="Mail an {esc(wer)} ({esc(amt)})">'
             f'{MAIL_ICON}</a>') if mail else ""
        karten.append(f'<div class="pk"><div class="pk-av" aria-hidden="true">{av}</div>'
                      f'<div class="pk-t"><div class="pk-amt">{esc(amt)}</div><div class="pk-n">{_person(wer, link_fn)}</div></div>{m}</div>')
    return ('<h2 class="kv-h2" id="h-vorstand">Vorstand &amp; Ämter</h2>\n'
            '<div class="pk-grid">\n  ' + "\n  ".join(karten) + "\n</div>")


def kontakt_mf_html(link_fn=None, seite_fn=None):
    """Marken 'Mannschaftsführer' für die Kontaktseite. seite_fn(kurz) -> Mannschaftsseite oder None."""
    chips = []
    for kurz, wer in MANNSCHAFTSFUEHRER.items():
        team = seite_fn(kurz) if seite_fn else None
        t = (f'<a class="mf-team" href="{esc(team)}">{esc(kurz)}</a>' if team
             else f'<span class="mf-team">{esc(kurz)}</span>')
        personen = " &amp; ".join(_person(w, link_fn) for w in namen(wer))
        chips.append(f'<span class="mf-chip">{t}<span class="mf-name">{personen}</span></span>')
    mail = (f'<p class="mf-hinweis">Fragen zu Aufstellung und Spieltagen: <a href="mailto:{esc(MF_MAIL)}">{esc(MF_MAIL)}</a></p>'
            if MF_MAIL else "")
    return ('<h2 class="kv-h2" id="h-mf">Mannschaftsführer</h2>\n'
            f'<div class="mf-reihe">{"".join(chips)}</div>\n{mail}')


def spielerseite_wenn_da(pfad_fn, bekannte=()):
    """Hilfsfunktion: link_fn, die nur verlinkt, wenn die Spielerseite existiert."""
    def f(name):
        p = pfad_fn(name)
        return p if (p in bekannte or os.path.exists(p)) else None
    return f
