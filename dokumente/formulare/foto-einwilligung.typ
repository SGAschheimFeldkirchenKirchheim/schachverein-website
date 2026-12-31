#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Foto-Einwilligung",
  untertitel: "Für Mitglieder: Dürfen Fotos von dir (bzw. deinem Kind) veröffentlicht werden?",
)

Bei Turnieren, Mannschaftskämpfen und Vereinsabenden entstehen Fotos. Wir zeigen sie gern auf sg-afk.de und in
Vereinsberichten – aber nur mit deinem Einverständnis. Ergebnisse, Tabellen und Partien veröffentlichen der Schachbezirk
und die Turnierveranstalter unabhängig davon.

#abschnitt("1", "Mitglied")
#zeile((1fr, 1fr, 1fr), feld("vorname", "Vorname"), feld("nachname", "Nachname"), feld("geburtsdatum", "Geburtsdatum", hinweis: "TT.MM.JJJJ"))

#abschnitt("2", "Fotos")
#auswahl("fotos", "Bitte eins auswählen", (
  ("ja", [*Ja* – Fotos, auf denen ich bzw. mein Kind zu sehen bin, dürfen auf der Vereinswebsite und in Berichten erscheinen.]),
  ("nein", [*Nein* – bitte keine Fotos von mir bzw. meinem Kind veröffentlichen.]),
), nebeneinander: false)
#v(0.3em)
#kaestchen("name_ok", [Mein Name darf bei Fotos und in Berichten genannt werden (z. B. „Max Muster gewinnt den Neujahrsblitz“).])

#v(0.4em)
#klein[Die Einwilligung ist freiwillig und kann jederzeit formlos widerrufen werden (E-Mail an vorstand\@sg-afk.de genügt).
Bereits gedruckte Berichte lassen sich nicht zurückholen; Fotos auf der Website nehmen wir nach einem Widerruf herunter.]

#unterschrift("unterschrift_mitglied", wer: [Unterschrift Mitglied – bei unter 18-Jährigen: Erziehungsberechtigte/r])
