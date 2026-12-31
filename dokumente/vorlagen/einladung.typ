// Vorlage: Einladung zur Mitgliederversammlung der SG AFK
// Wird im Mitgliederbereich (Vereinsunterlagen → Einladung) im Browser mit Typst gesetzt (js/typst-vorlage.js).
// Hier nur ändern, wenn sich das Aussehen ändern soll.

#let navy = rgb("#1c2d52")
#let hellblau = rgb("#6fa3dc")
#let grau = rgb("#5b6475")

#let einladung(
  verein: "Schachgemeinschaft Aschheim/Feldkirchen/Kirchheim e.V.",
  register: "Eingetragen im Vereinsregister München unter VR 205610, Sitz Aschheim, Lkr. München",
  mail: "vorstand@sg-afk.de",
  website: "www.sg-afk.de",
  anschrift: "Am Gangsteig 19, 85551 Kirchheim",
  vorstand: (name: "Andreas Schwarz", amt: "1. Vorsitzender", tel: "0179/7533981"),
  ort-datum: "",                 // z. B. "Kirchheim, 22.05.2026"
  art: "ordentlichen",           // "ordentlichen" oder "außerordentlichen"
  termin: "",                    // z. B. "Freitag, 17. Juli 2026, um 18:30 Uhr"
  ort: "",                       // Versammlungsort, darf mehrzeilig sein
  tagesordnung: (),
  anrede: "Liebe Schachfreundinnen und Schachfreunde,",
  schluss: [Mit der Bitte um pünktliches Erscheinen und mit schachfreundlichen Grüßen],
  unterschrift: none,            // Standard: Name des Vorstands
  hinweis: none,                 // z. B. Anträge bis …
  logo: "logo.png",
) = {
  set document(title: "Einladung zur Mitgliederversammlung", author: verein)
  set page(paper: "a4", margin: (x: 2.4cm, top: 2cm, bottom: 2.2cm),
    footer: [
      #set text(8pt, fill: grau)
      #line(length: 100%, stroke: 0.4pt + grau.lighten(50%))
      #v(-0.4em)
      #align(center, register)
    ])
  set text(font: "Libertinus Serif", size: 11.5pt, lang: "de")
  set par(justify: true, leading: 0.7em, spacing: 1.1em)

  // Briefkopf
  grid(columns: (1fr, auto), column-gutter: 1em, align: (left + bottom, right + bottom),
    [
      #set par(justify: false)
      #text(14pt, weight: "bold", fill: navy, verein) \
      #v(-0.2em)
      #text(9pt, fill: grau)[#mail #h(0.6em) · #h(0.6em) #website]
    ],
    image(logo, height: 3cm),
  )
  v(-0.4em)
  line(length: 100%, stroke: 2.5pt + hellblau)
  v(1.2em)

  // Absender / Datum
  grid(columns: (1fr, auto), align: (left + top, right + top),
    text(9.5pt, fill: grau)[
      *Geschäftsanschrift:* #anschrift \
      #vorstand.amt: #vorstand.name #if vorstand.at("tel", default: none) != none [· Tel. #vorstand.tel]
    ],
    text(10pt, ort-datum),
  )
  v(2.2em)

  text(17pt, weight: "bold", fill: navy)[Einladung zur #art Mitgliederversammlung]
  v(1em)

  anrede
  parbreak()
  [unsere diesjährige #art Mitgliederversammlung findet statt am]

  align(center, block(fill: hellblau.lighten(82%), inset: (x: 1.4em, y: 0.9em), radius: 4pt, width: 100%)[
    #text(13pt, weight: "bold", fill: navy, termin) \
    #v(0.2em)
    #ort
  ])

  [Die Tagesordnung umfasst folgende Punkte:]
  v(0.2em)
  pad(left: 0.8em, enum(spacing: 0.75em, ..tagesordnung))

  if hinweis != none {
    v(0.4em)
    block(stroke: (left: 2pt + hellblau), inset: (left: 0.9em, y: 0.3em), text(10.5pt, hinweis))
  }

  v(1.2em)
  schluss
  v(1.6em)
  if unterschrift != none { unterschrift } else { vorstand.name }
  linebreak()
  text(10pt, fill: grau, vorstand.amt)
}
