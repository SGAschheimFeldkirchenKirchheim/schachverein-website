#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Austrittserklärung",
  untertitel: "Am PC ausfüllen oder ausdrucken – mit Unterschrift zurück an den Vorstand.",
)

Hiermit erkläre ich meinen Austritt aus der *#verein*.

#klein[Nach § 7 der Satzung wird der Austritt zum *Ende des laufenden Monats* wirksam, in dem er beim Vorstand eingeht.
Bereits gezahlte Beiträge werden nicht anteilig erstattet. Bei Mitgliedern unter 18 Jahren muss eine erziehungsberechtigte
Person mit unterschreiben.]

#abschnitt("1", "Mitglied")
#zeile((1fr, 1fr), feld("vorname", "Vorname"), feld("nachname", "Nachname"))
#zeile((1fr, 2fr), feld("geburtsdatum", "Geburtsdatum", hinweis: "TT.MM.JJJJ"), feld("email", "E-Mail", hinweis: "für die Bestätigung"))
#zeile((2.2fr, 0.8fr, 1.6fr), feld("strasse", "Straße, Hausnummer"), feld("plz", "PLZ"), feld("ort", "Ort"))

#abschnitt("2", "Zeitpunkt")
#auswahl("zeitpunkt", "Austritt zum", (("naechstmoeglich", "nächstmöglichen Termin (Ende dieses Monats)"), ("datum", "Ende des Monats:")), nebeneinander: false)
#zeile((1fr, 2fr), feld("austritt_monat", "Monat/Jahr", hinweis: "z. B. 06/2027"), [])

#abschnitt("3", "Freiwillig")
#feld("grund", "Möchtest du uns sagen, warum? Das hilft uns, besser zu werden.", zeilen: 3)
#v(0.4em)
#kaestchen("kontakt_ok", [Ihr dürft mich weiterhin zu Vereinsturnieren und Veranstaltungen einladen (E-Mail oben).])

#unterschrift("unterschrift_mitglied", wer: [Unterschrift Mitglied])
#unterschrift("unterschrift_eltern", wer: [Unterschrift Erziehungsberechtigte/r – nur bei Mitgliedern unter 18], ort-name: "eltern_ort_datum")

#v(0.6em)
#block(stroke: 0.5pt + grau.lighten(40%), inset: 6pt, radius: 2pt, width: 100%)[
  #klein[*Nur vom Verein auszufüllen:*]
  #zeile((1fr, 1fr, 1fr), feld("intern_eingang", "Eingegangen am"), feld("intern_wirksam", "Wirksam zum"), feld("intern_bestaetigt", "Bestätigt am / von"))
]
