// ==========================================
// EINSTELLUNGEN
// ==========================================

// true  = A4 quer, zwei Formulare nebeneinander (zum Drucken + Schneiden)
// false = einzelnes A5-Formular
#let a4-2up = true

#let a5-w = 148.5mm
#let a5-h = 210mm
#let row-h = 17pt // Zeilenhöhe der Zugtabelle (Platz zum Schreiben)

#set page(paper: "a4", flipped: true, margin: 0pt) if a4-2up
#set page(paper: "a5", margin: 0.8cm) if not a4-2up

#set text(font: "Liberation Sans", size: 8.5pt, lang: "de")

// ==========================================
// HILFSFUNKTIONEN
// ==========================================

// Schreiblinie für die Kopfdaten
#let field-line = box(width: 100%, height: 1.2em, stroke: (bottom: 0.5pt))

// Eine Zeile der Zugtabelle: Nummer, Weiß, Schwarz
#let move-row(n) = (
  text(weight: "bold", fill: gray.darken(40%))[#n.],
  [],
  [],
)

// Tabelle mit 20 Zügen ab "start"
#let move-table(start) = table(
  columns: (0.9cm, 1fr, 1fr),
  rows: (14pt,) + (row-h,) * 20,
  align: center + horizon,
  stroke: 0.35pt + luma(160),
  inset: (x: 3pt, y: 0pt),
  fill: (x, y) => {
    if y == 0 {
      rgb("e0e0e0")
    } else if calc.even(y) {
      rgb("f2f2f2")
    } else {
      none
    }
  },
  table.header([*Nr.*], [*Weiß*], [*Schwarz*]),
  ..range(start, start + 20).map(move-row).flatten()
)

// 3 Tabellen nebeneinander (60 Züge)
#let moves-grid(start) = grid(
  columns: (1fr, 1fr, 1fr),
  column-gutter: 6pt,
  move-table(start),
  move-table(start + 20),
  move-table(start + 40),
)

// Ergebnis-Box mit Ankreuzfeldern
#let checkbox = box(width: 7pt, height: 7pt, stroke: 0.6pt)

#let result-box = rect(
  width: 100%,
  height: 60pt,
  stroke: 0.8pt + gray.darken(30%),
  radius: 3pt,
  fill: rgb("f9f9f9"),
  inset: 5pt,
)[
  #align(center)[
    #text(size: 8pt, weight: "bold", fill: gray.darken(40%))[ERGEBNIS]
    #v(3pt)
    #grid(
      columns: (auto, auto),
      column-gutter: 5pt,
      row-gutter: 4pt,
      align: (center + horizon, left + horizon),
      checkbox, [1 – 0],
      checkbox, [½ – ½],
      checkbox, [0 – 1],
    )
  ]
]

// Notizfeld
#let notes-box = rect(
  width: 100%,
  height: 60pt,
  stroke: 0.5pt + gray,
  radius: 3pt,
  inset: 6pt,
)[
  #text(size: 8pt, weight: "bold", fill: gray.darken(40%))[Notizen]
]

// Umschlag: A5 einfach oder A4 quer mit zwei Kopien und Schnittlinie
#let sheet(body) = if a4-2up {
  place(
    top + left,
    line(
      start: (a5-w, 0pt),
      end: (a5-w, a5-h),
      stroke: (paint: luma(170), thickness: 0.4pt, dash: "dashed"),
    ),
  )
  grid(
    columns: (a5-w, a5-w),
    rows: a5-h,
    inset: 0.8cm,
    body, body,
  )
} else {
  body
}

// ==========================================
// VORDERSEITE (Züge 1 bis 60)
// ==========================================

#let front = [
  #grid(
    columns: (1fr, auto),
    align: (center + horizon, right + horizon),
    [
      #text(size: 15pt, weight: "bold")[SG Aschheim / Feldkirchen / Kirchheim] \
      #v(1pt)
      #text(size: 7.5pt, fill: gray.darken(40%))[www.sg-afk.de]
    ],
    image("../vorlagen/partiezettel-logo.png", height: 90pt),
  )

  #v(8pt)

  #grid(
    columns: (auto, 1fr, auto, 1fr),
    column-gutter: 8pt,
    row-gutter: 8pt,
    align: (right + horizon, left + horizon, right + horizon, left + horizon),

    [*Veranstaltung:*], grid.cell(colspan: 3, field-line),
    [*Runde:*], field-line, [*Brett:*], field-line,
    [*Datum:*], field-line, [*Eröffnung:*], field-line,
    [*Weiß:*], field-line, [*Schwarz:*], field-line,
  )

  #v(10pt)

  #moves-grid(1)
]

// ==========================================
// RÜCKSEITE (Züge 61 bis 120 + Notizen & Ergebnis)
// ==========================================

#let back = [
  #moves-grid(61)

  #v(1cm)

  #grid(
    columns: (1fr, 100pt),
    column-gutter: 10pt,
    align: bottom,
    notes-box, result-box,
  )
]

// ==========================================
// AUSGABE
// ==========================================

#sheet(front)
#pagebreak()
#sheet(back)
