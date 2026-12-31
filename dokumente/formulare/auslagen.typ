#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Auslagen und Fahrtkosten",
  untertitel: "Erstattung von Ausgaben für den Verein – Belege bitte beilegen (Foto oder Scan genügt).",
  zurueck: "kasse@sg-afk.de",
)

#abschnitt("1", "Wer bekommt das Geld?")
#zeile((1fr, 1fr), feld("name", "Vor- und Nachname"), feld("email", "E-Mail"))
#zeile((2.2fr, 1fr), feld("iban", "IBAN"), feld("kontoinhaber", "Kontoinhaber/in", hinweis: "falls abweichend"))

#abschnitt("2", "Wofür?")
#zeile((2fr, 1fr), feld("anlass", "Anlass (z. B. Mannschaftskampf AFK 2 in Haar, Material Jugendtraining)"), feld("vorher_ok", "Vorher abgesprochen mit", hinweis: "falls ja"))

#abschnitt("3", "Auslagen")
#grid(columns: (1.1fr, 4fr, 1.2fr), column-gutter: 0.9em, row-gutter: 0.15em, align: bottom,
  klein[Datum], klein[Was (Beleg Nr.)], klein[Betrag in €],
  ..range(1, 7).map(i => (
    [#form.textbox(name: "a" + str(i) + "_datum")],
    [#form.textbox(name: "a" + str(i) + "_was")],
    [#form.textbox(name: "a" + str(i) + "_betrag")],
  )).flatten(),
)

#abschnitt("4", "Fahrtkosten")
#klein[Nur für Fahrten im Auftrag des Vereins, die nicht anders erstattet werden. Kilometersatz laut Beschluss des Vorstands.]
#grid(columns: (1.1fr, 3fr, 0.8fr, 0.9fr, 1.2fr), column-gutter: 0.9em, row-gutter: 0.15em, align: bottom,
  klein[Datum], klein[Strecke (von – nach – zurück)], klein[km], klein[€ pro km], klein[Betrag in €],
  ..range(1, 4).map(i => (
    [#form.textbox(name: "f" + str(i) + "_datum")],
    [#form.textbox(name: "f" + str(i) + "_strecke")],
    [#form.textbox(name: "f" + str(i) + "_km")],
    [#form.textbox(name: "f" + str(i) + "_satz")],
    [#form.textbox(name: "f" + str(i) + "_betrag")],
  )).flatten(),
)

#v(0.6em)
#align(right, box(width: 6cm, feld("summe", "Summe gesamt in €")))
#kaestchen("spende", [Ich verzichte auf die Erstattung und spende den Betrag dem Verein (Zuwendungsbestätigung auf Wunsch).])

#unterschrift("unterschrift", wer: [Unterschrift – ich versichere, dass die Angaben stimmen])

#v(0.6em)
#block(stroke: 0.5pt + grau.lighten(40%), inset: 6pt, radius: 2pt, width: 100%)[
  #klein[*Nur vom Verein auszufüllen:*]
  #zeile((1fr, 1fr, 1fr), feld("intern_geprueft", "Sachlich geprüft von"), feld("intern_angewiesen", "Angewiesen am"), feld("intern_buchung", "Buchungsnummer"))
]
