#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Aufnahmeantrag",
  untertitel: "Am PC ausfüllen (Adobe Reader, Edge, Chrome) oder ausdrucken – unterschreiben nicht vergessen.",
)

Ich beantrage die Mitgliedschaft in der *#verein* und erkenne die Satzung
(sg-afk.de/dokumente/verein/satzung.pdf) an. Über die Aufnahme entscheidet die Vorstandschaft (§ 5 der Satzung).

#abschnitt("1", "Mitgliedschaft")
#zeile((1fr, 1fr),
  auswahl("mitgliedschaft", "Art der Mitgliedschaft", (("aktiv", "aktives Mitglied"), ("passiv", "passives Mitglied"))),
  auswahl("beitrag", "Beitrag", (("erwachsen", "Erwachsene (75 € im Jahr)"), ("ermaessigt", "Kinder, Schüler, Studenten (24 € im Jahr)")), nebeneinander: false),
)
#zeile((1.3fr, 1fr, 1fr),
  block(inset: (bottom: 0.3em), kaestchen("foerdermitglied", [zusätzlich Fördermitglied])),
  feld("foerderbetrag", "Förderbeitrag pro Monat in €"),
  feld("eintritt", "Eintritt zum", hinweis: "leer = sofort"),
)
#klein[Schüler und Studenten über 18: bitte einen Nachweis beilegen (Schüler- oder Studentenausweis).]

#abschnitt("2", "Persönliche Daten")
#zeile((1fr, 1fr, 1.25fr), feld("vorname", "Vorname"), feld("nachname", "Nachname"),
  auswahl("geschlecht", "Geschlecht", (("m", "männlich"), ("w", "weiblich"), ("d", "divers")), spalten-abstand: 0.8em))
#zeile((1fr, 1fr, 1fr), feld("geburtsdatum", "Geburtsdatum", hinweis: "TT.MM.JJJJ"), feld("geburtsort", "Geburtsort"), feld("staatsangehoerigkeit", "Staatsangehörigkeit", wert: "deutsch"))
#zeile((2.2fr, 0.8fr, 1.6fr), feld("strasse", "Straße, Hausnummer"), feld("plz", "PLZ"), feld("ort", "Ort"))
#zeile((1.4fr, 1fr), feld("email", "E-Mail"), feld("telefon", "Telefon / Handy"))
#zeile((1.4fr, 1fr), feld("alter_verein", "Bisheriger Schachverein", hinweis: "falls vorhanden"), feld("dwz", "DWZ / Elo / FIDE-ID", hinweis: "falls vorhanden"))

#abschnitt("3", "Bei Kindern und Jugendlichen unter 18: Erziehungsberechtigte")
#zeile((1.4fr, 1fr), feld("eltern_name", "Name der/des Erziehungsberechtigten"), feld("eltern_telefon", "Telefon"))
#zeile((1.4fr, 1fr), feld("eltern_email", "E-Mail"), feld("eltern_anschrift", "Anschrift", hinweis: "nur wenn abweichend"))

#pagebreak()
#abschnitt("4", "SEPA-Lastschriftmandat")
#klein[Ich ermächtige die #verein, den Mitgliedsbeitrag (und ggf. den Förderbeitrag) von meinem Konto mittels Lastschrift
einzuziehen. Zugleich weise ich mein Kreditinstitut an, die von der SG AFK auf mein Konto gezogenen Lastschriften einzulösen.
Hinweis: Ich kann innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrages verlangen.
Es gelten dabei die mit meinem Kreditinstitut vereinbarten Bedingungen. Gläubiger-Identifikationsnummer und Mandatsreferenz
teilt der Verein vor der ersten Abbuchung mit.]
#zeile((1fr,), feld("kontoinhaber", "Kontoinhaber/in", hinweis: "falls abweichend vom Mitglied"))
#zeile((2.2fr, 1fr), feld("iban", "IBAN"), feld("bic", "BIC", hinweis: "nur bei Konten im Ausland"))

#abschnitt("5", "Einwilligungen")
#kaestchen("datenschutz", [Ich habe die Datenschutzhinweise (sg-afk.de/impressum.html) gelesen. Meine Daten werden zur Mitgliederverwaltung
  gespeichert und, soweit für den Spielbetrieb nötig, an den Schachbezirk München, den Bayerischen und den Deutschen
  Schachbund weitergegeben (Spielberechtigung, DWZ). *(Pflicht)*])
#v(0.3em)
#kaestchen("fotos", [Ich bin einverstanden, dass Fotos von Turnieren und Vereinsabenden, auf denen ich (bei Minderjährigen: mein Kind)
  zu sehen bin, auf der Vereinswebsite und in Vereinsberichten veröffentlicht werden. *(freiwillig, jederzeit widerrufbar)*])

#unterschrift("unterschrift_mitglied", wer: [Unterschrift Mitglied])
#unterschrift("unterschrift_eltern", wer: [Unterschrift Erziehungsberechtigte/r – nur bei Mitgliedern unter 18], ort-name: "eltern_ort_datum")
#unterschrift("unterschrift_kontoinhaber", wer: [Unterschrift Kontoinhaber/in – nur wenn nicht das Mitglied selbst], ort-name: "konto_ort_datum")
#v(0.6em)
#block(stroke: 0.5pt + grau.lighten(40%), inset: 6pt, radius: 2pt, width: 100%)[
  #klein[*Nur vom Verein auszufüllen:*]
  #zeile((1fr, 1fr, 1fr), feld("intern_aufgenommen", "Aufgenommen am"), feld("intern_mitgliedsnr", "Mitgliedsnummer"), feld("intern_mandat", "Mandatsreferenz"))
]
