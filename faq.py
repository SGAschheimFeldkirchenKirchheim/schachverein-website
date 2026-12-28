"""
FAQ-Seite (faq.html): häufige Fragen, aufklappbar und nach Themen gruppiert.

Fragen hier unter FRAGEN pflegen: (Thema, [(Frage, Antwort-HTML), ...]).
Platzhalter in Antworten:
  {beitraege}  Liste der Jahresbeiträge (aus build_site.BEITRAEGE)
  {spielort}   Adresse des Spielorts (aus build_site.SPIELORT, ohne Gebäudenamen)
build_site.py ruft seite() auf.
"""

import html

import sperre

# ==========================================
# FRAGEN
# ==========================================
FRAGEN = [
    ("Vorbeikommen", [
        ("Muss ich mich anmelden?",
         "Eine Pflicht ist es nicht – und Anmelden heißt auch nicht Mitglied werden. Eine kurze Nachricht vorher hilft uns aber "
         "sehr: Dann wissen wir, dass jemand kommt, können uns Zeit für dich nehmen und schauen, auf welchem Stand du bist "
         "(bei Kindern: in welcher Gruppe sie am besten mitspielen). Ein Satz genügt („Hallo, ich komme am Freitag vorbei“) – "
         'über das <a href="kontakt.html">Kontaktformular</a> oder an '
         '<a href="mailto:spielleiter@sg-afk.de">spielleiter@sg-afk.de</a>.'),
        ("Brauche ich Vorkenntnisse?",
         "Nein. Einsteiger sind genauso willkommen wie Turnierspieler. Die Regeln bringen wir dir gern bei."),
        ("Kostet das Schnuppern etwas?",
         "Nein. Du kannst bis zu dreimal kostenlos und unverbindlich schnuppern. Danach entscheidest du, ob du Mitglied werden möchtest."),
        ("Was muss ich mitbringen?",
         "Nichts. Bretter, Figuren und Uhren sind vor Ort."),
        ("Wann und wo spielt ihr?",
         "Jeden Freitag im Gymnasium Kirchheim (GyKi), {spielort} – Neubau, Eingang Mensa "
         '(<a href="spielort.html">Anfahrt &amp; Lageplan</a>). Die Jugend trainiert von 18:00 bis 19:30 Uhr, '
         "Erwachsene spielen ab 19:30 Uhr mit Open End. Das GyKi ist eine Schachschule und unser Spielort. "
         '<a href="ueber-uns.html#neu-hier">So kommst du vorbei →</a>'),
        ("Findet der Spielabend auch in den Ferien statt?",
         'Meistens ja. Fällt ein Abend aus, steht das oben auf der <a href="index.html">Startseite</a>, '
         'direkt über den nächsten Terminen.'),
    ]),
    ("Mitgliedschaft", [
        ("Was kostet die Mitgliedschaft?",
         "Der Jahresbeitrag beträgt: {beitraege}"),
        ("Wie werde ich Mitglied?",
         'Mitgliedsantrag <a href="mitgliederantrag.pdf" download>als PDF herunterladen</a>, ausfüllen und am Spielabend '
         'abgeben oder an <a href="mailto:info@sg-afk.de">info@sg-afk.de</a> schicken.'),
    ]),
    ("Website & Konto", [
        ("Warum soll ich mich auf der Website registrieren?",
         "Mit einem kostenlosen Konto siehst du alles, was nur für Mitglieder ist, und kannst selbst mitmachen:"
         "{vorteile}"
         '<p><button type="button" class="kt-btn ms-login" data-ans="reg">Jetzt registrieren</button></p>'),
        ("Wer kann sich registrieren?",
         "Alle Vereinsmitglieder – Name und Geburtsdatum werden mit der Mitgliederliste abgeglichen, dann schaltet ein Admin "
         "das Konto frei. Unter 18 gibt es ein Jugend-Konto: alles lesen, aber kein öffentliches Profil. Unter 16 schalten "
         'wir erst frei, wenn die Eltern zugestimmt haben (kurz beim Training Bescheid geben oder an '
         '<a href="mailto:info@sg-afk.de">info@sg-afk.de</a>).'),
    ]),
    ("Spielbetrieb", [
        ("Muss ich Mannschaft spielen?",
         "Nein, das ist freiwillig. Wer Lust hat, kann in einer unserer "
         '<a href="mannschaften.html">Mannschaften</a> mitspielen, bei den '
         '<a href="senioren.html">Senioren</a> oder in der <a href="jugend.html">Jugend</a>.'),
        ("Was bedeuten MMM und MSMM?",
         "MMM ist die Münchner Mannschaftsmeisterschaft, MSMM die Münchner Senioren-Mannschaftsmeisterschaft. "
         "In diesen Ligen spielen unsere Mannschaften."),
        ("Was ist die DWZ?",
         "Die Deutsche Wertungszahl misst die Spielstärke. Sie entsteht automatisch, sobald du gewertete "
         'Turnier- oder Mannschaftspartien spielst. <a href="https://www.schachbund.de/dwz.html" target="_blank" '
         'rel="noopener">Mehr beim Deutschen Schachbund ↗</a>'),
        ("Gibt es Turniere im Verein?",
         'Ja, z. B. die Blitzjahreswertung, die Vereinsmeisterschaft und das Oberlandquartett. '
         '<a href="turniere.html">Zu den Turnieren →</a>'),
    ]),
    ("Kinder & Jugendliche", [
        ("Gibt es ein Jugendtraining?",
         'Ja, jeden Freitag von 18:00 bis 19:30 Uhr. Alles für Eltern steht auf der '
         '<a href="jugend.html">Jugendseite</a>.'),
    ]),
]


# ==========================================
# SEITE
# ==========================================
def esc(x):
    return html.escape(str(x if x is not None else ""))


def seite(beitraege=(), spielort=""):
    """faq.html. beitraege: [(wer, preis), ...]. Rückgabe (content, styles)."""
    b_html = "<ul>" + "".join(f"<li>{wer}: <strong>{preis}</strong></li>" for wer, preis in beitraege) + "</ul>"
    gruppen = []
    for thema, fragen in FRAGEN:
        eintraege = "".join(
            f'<details class="faq-eintrag"><summary>{esc(f)}</summary>'
            f'<div class="faq-antwort">{a.format(beitraege=b_html, spielort=esc(spielort), vorteile=sperre.vorteile_liste())}</div></details>'
            for f, a in fragen)
        anker = f' id="{sperre.FAQ_ANKER}"' if thema == "Website & Konto" else ""
        gruppen.append(f'<section class="faq-gruppe"{anker}><h2>{esc(thema)}</h2>{eintraege}</section>')

    content = f"""
    <h1>Häufige Fragen</h1>
    <p>Deine Frage ist nicht dabei? <a href="kontakt.html">Schreib uns</a> oder komm einfach freitags vorbei.</p>
    {"".join(gruppen)}
    """
    return content, ""
