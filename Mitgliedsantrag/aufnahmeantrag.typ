#import "package.typ": *

#let checkbox(label, checked: false) = {
  let mark = if checked { "X" } else { "" }
  grid(
    columns: (10pt, 6pt, auto),
    box(
      stroke: 0.5pt + black,
      width: 10pt,
      height: 10pt,
      align(center + horizon, text(size: 8pt, weight: "bold", mark))
    ),
    [],
    text(size: 10pt, label)
  )
}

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
  iban: "",
  bic: "",
  datum: "",
  mitgliedschaft: "", // "aktiv" oder "passiv"
  foerdermitglied: false,
  foerderbetrag: "",   // z. B. "10 €"
  ausgefuellt: false,
) = {

  let val(v) = if ausgefuellt { v } else { "" }
  let checked(v) = ausgefuellt and v

  grid(
    columns: (1fr, auto),
    gutter: 20pt,
    [
      #text(size: 13pt, weight: "bold")[Schachgemeinschaft\
      Aschheim / Feldkirchen / Kirchheim e.V.]
    ],
    [
      #place(
        top + right,
        dx: 1.5cm,
        dy: -2cm,
        image("logo.png", width: 4cm)
      )
    ]
  )
  v(20pt)
  heading(level: 1)[Aufnahmeantrag]
  v(10pt)
  [Ich beantrage die Mitgliedschaft in der\
  *Schachgemeinschaft Aschheim / Feldkirchen / Kirchheim e.V.* und erkenne die Satzung an.]
  v(20pt)

  // Art der Mitgliedschaft
  grid(
    columns: (auto, auto),
    column-gutter: 30pt,
    checkbox("Aktives Mitglied", checked: checked(mitgliedschaft == "aktiv")),
    checkbox("Passives Mitglied", checked: checked(mitgliedschaft == "passiv"))
  )
  v(8pt)
  
  // Fördermitgliedschaft mit Betragsfeld
  // Fördermitgliedschaft mit Betragsfeld
  grid(
    columns: (auto, 10pt, 1fr),
    checkbox("Fördermitgliedschaft (zusätzlich zur regulären Mitgliedschaft)", checked: checked(foerdermitglied)),
    [],
    if foerdermitglied {
      field("Monatlicher Betrag:", val(foerderbetrag))
    }
  )
  v(20pt)

  // Persönliche Daten
  grid(
    columns: (1fr, 1fr),
    column-gutter: 20pt,
    row-gutter: 18pt,
    field("Name:", val(nachname)),
    field("Vorname:", val(vorname))
  )
  v(2pt)
  grid(
    columns: (130pt, 1fr),
    column-gutter: 20pt,
    row-gutter: 18pt,
    field("PLZ:", val(plz)),
    field("Ort:", val(ort))
  )
  v(2pt)
  grid(
    columns: (1fr),
    row-gutter: 18pt,
    field("Straße, Hausnr.:", val(strasse))
  )
  v(2pt)
  grid(
    columns: (1fr, 1fr),
    column-gutter: 20pt,
    row-gutter: 18pt,
    field("Geburtstag:", val(geburtsdatum)),
    field("Geburtsort:", val(geburtsort))
  )
  v(2pt)
  grid(
    columns: (1fr),
    row-gutter: 18pt,
    field("Staatsangehörigkeit:", val(staatsangehoerigkeit))
  )
  v(2pt)
  grid(
    columns: (1fr, 1fr),
    column-gutter: 2pt,
    row-gutter: 18pt,
    field("E-Mail:", val(email)),
    field("Telefonnummer:", val(telefon))
  )
  v(25pt)
  [*Bankverbindung: *]
  [Die Einzugsermächtigung durch Lastschrift für die Mitgliedsbeiträge wird für folgendes Konto widerruflich erteilt:]
  v(15pt)
  grid(
    columns: (1fr, 150pt),
    column-gutter: 20pt,
    row-gutter: 18pt,
    field("IBAN:", val(iban)),
    field("BIC:", val(bic))
  )
  v(40pt)
  v(40pt)
  let datum-val = if ausgefuellt { datum } else { "" }

  grid(
    columns: (1fr, 2fr),
    column-gutter: 30pt,
    row-gutter: 5pt,

    line(length: 100%, stroke: 0.5pt + black),
    line(length: 100%, stroke: 0.5pt + black),

    [
      #place(top + center, dy: -14pt)[#text(size: 10pt)[#datum-val]]
      #text(size: 9pt)[Datum]
    ],
    text(size: 9pt)[Unterschrift \
    Bei Minderjährigen die Unterschrift eines Erziehungsberechtigten \
    Kontoinhaber in Druckbuchstaben angeben]
  )
}