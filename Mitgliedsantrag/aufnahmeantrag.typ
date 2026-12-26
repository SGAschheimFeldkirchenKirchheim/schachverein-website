// Aufnahmeantrag SG AFK – alle Felder in einem gemeinsamen Raster, damit Beschriftungen und Linien untereinander stehen.

#let checkbox(label, checked: false) = {
  box(baseline: 15%, width: 10pt, height: 10pt, stroke: 0.5pt + black,
    align(center + horizon, text(size: 8pt, weight: "bold", if checked { "X" } else { "" })))
  h(6pt)
  text(size: 11pt, label)
}

// Linie mit (optionalem) Eintrag, Text schwebt knapp über der Linie
#let linie(wert) = box(width: 100%, height: 15pt, stroke: (bottom: 0.5pt + black), inset: (bottom: 3pt),
  align(center + bottom, wert))
// Beschriftung mit gleicher Höhe wie die Linie -> Text steht auf einer Höhe mit dem Eintrag
#let beschriftung(l) = box(height: 15pt, inset: (bottom: 3pt), align(left + bottom, l))

#let aufnahmeantrag(
  vorname: "",
  nachname: "",
  plz: "",
  ort: "",
  strasse: "",
  geburtsdatum: "",
  geburtsort: "",
  staatsangehoerigkeit: "",
  email: "",
  telefon: "",
  kontoinhaber: "",
  iban: "",
  bic: "",
  datum: "",
  mitgliedschaft: "", // "aktiv" oder "passiv"
  foerdermitglied: false,
  foerderbetrag: "",   // z. B. "10 €"
  fotos: none,         // true = Fotos erlaubt, false = nicht erlaubt, none = nicht angekreuzt
  ausgefuellt: false,
) = {
  set par(justify: false)
  let val(v) = if ausgefuellt { v } else { "" }
  let checked(v) = ausgefuellt and v

  // Raster: Beschriftung links | Linie | Abstand | Beschriftung rechts | Linie
  let spalten = (3.1cm, 1fr, 0.7cm, 2.7cm, 1fr)
  let feld(l, w) = (beschriftung(l), linie(val(w)))
  let breit(l, w) = (beschriftung(l), grid.cell(colspan: 4, linie(val(w))))
  let raster(..zeilen) = grid(columns: spalten, row-gutter: 8pt, align: (x, y) => left + bottom, ..zeilen)

  grid(
    columns: (1fr, auto),
    gutter: 20pt,
    text(size: 13pt, weight: "bold")[Schachgemeinschaft\ Aschheim / Feldkirchen / Kirchheim e.V.],
    place(top + right, dx: 1.5cm, dy: -2cm, image("logo.png", width: 4cm)),
  )
  v(8pt)
  heading(level: 1)[Aufnahmeantrag]
  v(4pt)
  [Ich beantrage die Mitgliedschaft in der\
  *Schachgemeinschaft Aschheim / Feldkirchen / Kirchheim e.V.* und erkenne die Satzung an.]
  v(10pt)

  // Art der Mitgliedschaft – Kästchen in denselben Spalten wie die Felder darunter
  raster(
    grid.cell(colspan: 2, beschriftung(checkbox("Aktives Mitglied", checked: checked(mitgliedschaft == "aktiv")))), [],
    grid.cell(colspan: 2, beschriftung(checkbox("Passives Mitglied", checked: checked(mitgliedschaft == "passiv")))),
    grid.cell(colspan: 2, beschriftung(checkbox("Fördermitglied (zusätzlich, monatlich)", checked: checked(foerdermitglied)))), [],
    beschriftung[Förderbetrag:], linie(if foerdermitglied { val(foerderbetrag) } else { "" }),
  )
  v(12pt)

  // Persönliche Daten
  raster(
    ..feld("Name:", nachname), [], ..feld("Vorname:", vorname),
    ..feld("PLZ:", plz), [], ..feld("Ort:", ort),
    ..breit("Straße, Hausnr.:", strasse),
    ..feld("Geburtstag:", geburtsdatum), [], ..feld("Geburtsort:", geburtsort),
    ..feld("Staatsangeh.:", staatsangehoerigkeit), [], ..feld("Telefon:", telefon),
    ..breit("E-Mail:", email),
  )
  v(14pt)

  [*Bankverbindung:* Die Einzugsermächtigung durch Lastschrift für die Mitgliedsbeiträge wird für folgendes Konto widerruflich erteilt:]
  v(12pt)
  raster(
    ..breit("Kontoinhaber:", kontoinhaber),
    ..breit("IBAN:", iban),
    ..feld("BIC:", bic), [], [], [],
  )
  v(12pt)

  // Foto-Einwilligung (freiwillig)
  text(size: 10pt)[*Fotos:* Bei Turnieren und Vereinsabenden entstehen Fotos. Ich bin damit einverstanden, dass Fotos, auf denen ich
  (bei Minderjährigen: mein Kind) zu sehen bin, auf der Vereinswebsite und in Berichten des Vereins veröffentlicht
  werden. Die Einwilligung ist freiwillig und kann jederzeit formlos widerrufen werden.]
  v(2pt)
  raster(
    grid.cell(colspan: 2, beschriftung(checkbox("Ja, einverstanden", checked: checked(fotos == true)))), [],
    grid.cell(colspan: 2, beschriftung(checkbox("Nein, bitte keine Fotos", checked: checked(fotos == false)))),
  )
  v(24pt)

  // Datum und Unterschrift – gleiche Spaltenaufteilung wie oben
  grid(
    columns: spalten,
    row-gutter: 5pt,
    grid.cell(colspan: 2, linie(val(datum))), [], grid.cell(colspan: 2, linie("")),
    grid.cell(colspan: 2, text(size: 9pt)[Ort, Datum]), [],
    grid.cell(colspan: 2, text(size: 9pt)[Unterschrift – bei Minderjährigen eines Erziehungsberechtigten,\
    bei abweichendem Konto auch des Kontoinhabers]),
  )
}
