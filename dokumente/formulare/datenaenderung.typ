#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Änderung meiner Daten",
  untertitel: "Neue Adresse, neues Konto, andere Mitgliedschaft? Nur ausfüllen, was sich ändert.",
)

#abschnitt("1", "Wer bist du?")
#zeile((1fr, 1fr, 1fr), feld("vorname", "Vorname"), feld("nachname", "Nachname"), feld("geburtsdatum", "Geburtsdatum", hinweis: "TT.MM.JJJJ"))
#zeile((1fr, 2fr), feld("gueltig_ab", "Gültig ab", hinweis: "leer = sofort"), [])

#abschnitt("2", "Neue Anschrift und Kontakt")
#zeile((2.2fr, 0.8fr, 1.6fr), feld("strasse", "Straße, Hausnummer"), feld("plz", "PLZ"), feld("ort", "Ort"))
#zeile((1.4fr, 1fr), feld("email", "E-Mail"), feld("telefon", "Telefon / Handy"))

#abschnitt("3", "Neue Bankverbindung (SEPA-Lastschriftmandat)")
#klein[Mit der neuen Bankverbindung ermächtige ich die #verein, die Beiträge künftig von diesem Konto mittels Lastschrift
einzuziehen, und weise mein Kreditinstitut an, die Lastschriften einzulösen. Ich kann innerhalb von acht Wochen, beginnend mit dem
Belastungsdatum, die Erstattung des belasteten Betrages verlangen. Es gelten die mit meinem Kreditinstitut vereinbarten Bedingungen.
Das bisherige Mandat endet mit dem Wechsel; die Mandatsreferenz bleibt gleich.]
#zeile((1fr,), feld("kontoinhaber", "Kontoinhaber/in"))
#zeile((2.2fr, 1fr), feld("iban", "IBAN"), feld("bic", "BIC", hinweis: "nur bei Konten im Ausland"))

#abschnitt("4", "Mitgliedschaft ändern")
#zeile((1fr, 1fr),
  auswahl("mitgliedschaft", "Art der Mitgliedschaft künftig", (("aktiv", "aktiv"), ("passiv", "passiv"))),
  auswahl("beitrag", "Beitrag künftig", (("erwachsen", "Erwachsene"), ("ermaessigt", "Schüler/Studenten (Nachweis beilegen)")), nebeneinander: false),
)
#zeile((1.3fr, 1fr, 1fr),
  block(inset: (bottom: 0.3em), kaestchen("foerdermitglied", [Fördermitglied])),
  feld("foerderbetrag", "Förderbeitrag pro Monat in €", hinweis: "0 = beenden"),
  [],
)

#abschnitt("5", "Sonstiges")
#feld("sonstiges", "Was sich sonst noch ändert (z. B. Namensänderung, Fotos nicht mehr veröffentlichen)", zeilen: 2)

#unterschrift("unterschrift_mitglied", wer: [Unterschrift Mitglied (bei unter 18: Erziehungsberechtigte/r)])
#unterschrift("unterschrift_kontoinhaber", wer: [Unterschrift Kontoinhaber/in – nur bei neuem Konto, wenn nicht das Mitglied selbst], ort-name: "konto_ort_datum")
