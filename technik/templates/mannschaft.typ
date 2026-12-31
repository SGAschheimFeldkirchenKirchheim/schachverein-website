// Mannschafts-PDFs der SG AFK – Daten kommen von mannschaft_pdf.py (mannschaften/pdf/<slug>.json).
//   typst compile --root . --input daten=/mannschaften/pdf/afk-1.json --input art=saison technik/templates/mannschaft.typ x.pdf
//   art: saison | verlauf | spieltag (dann zusätzlich --input runde=4)

#let d = json(sys.inputs.at("daten", default: "/mannschaften/pdf/afk-1.json"))
#let art = sys.inputs.at("art", default: "saison")
#let runde = int(sys.inputs.at("runde", default: str(d.aktuelle_runde)))

// ---------- Farben & Schrift (wie afk-vorlage.typ) ----------
#let navy = rgb("#1c2d52")
#let hellblau = rgb("#6fa3dc")
#let grau = rgb("#5b6475")
#let linie = rgb("#d5dbe6")
#let zebra = rgb("#f4f6fa")
#let eigen-bg = rgb("#fff4cc")
#let status-farbe = (
  "auf": rgb("#b9dc8f"), "auf-evtl": rgb("#dcedc6"),
  "ab": rgb("#e9a7a7"), "ab-evtl": rgb("#f4d6d6"), "": none,
)
#let sieg = rgb("#2e7d32")
#let niederlage = rgb("#c62828")

#let titel = (
  saison: "Saisonübersicht",
  verlauf: "Tabellenentwicklung",
  spieltag: "Spieltag " + str(runde),
).at(art)

#set document(title: d.kurz + " – " + titel, author: "SG Aschheim/Feldkirchen/Kirchheim", date: none)
#set text(font: "Libertinus Serif", size: 10pt, lang: "de")
#set par(leading: 0.6em)
#set page(
  paper: "a4",
  margin: (x: 1.6cm, top: 1.5cm, bottom: 1.8cm),
  footer: context [
    #set text(8pt, fill: grau)
    #line(length: 100%, stroke: 0.4pt + linie)
    #v(-0.5em)
    SG Aschheim/Feldkirchen/Kirchheim · #d.kurz #d.klasse #d.saison · Stand #d.stand
    #h(1fr) #link(d.url)[#d.url.replace("https://", "")]
    #h(1em) Seite #counter(page).display() / #counter(page).final().first()
  ],
)

// ---------- Bausteine ----------
#let kopf() = {
  grid(
    columns: (1fr, auto), column-gutter: 1em, align: (left + bottom, right + bottom),
    [
      #text(8.5pt, fill: grau, tracking: 0.05em, upper("SG Aschheim/Feldkirchen/Kirchheim · Saison " + d.saison))
      #v(0.15em)
      #text(24pt, weight: "bold", fill: navy, d.kurz)
      #h(0.4em) #text(14pt, fill: grau, d.klasse)
      #v(0.05em)
      #text(13pt, weight: "bold", fill: navy, titel)
    ],
    if d.qr != "" {
      stack(dir: ltr, spacing: 0.5em,
        align(bottom + right, text(7.5pt, fill: grau)[Immer aktuell:\ #d.url.replace("https://", "")]),
        image(d.qr, width: 2.1cm))
    },
  )
  v(-0.3em)
  line(length: 100%, stroke: 2.5pt + hellblau)
  v(0.4em)
}

#let abschnitt(t) = block(above: 1.3em, below: 0.6em, sticky: true,
  text(12.5pt, weight: "bold", fill: navy, t))

#let kennzahl(wert, text-unten) = box(
  fill: zebra, radius: 4pt, inset: (x: 0.8em, y: 0.5em), width: 100%,
  align(center)[#text(16pt, weight: "bold", fill: navy, str(wert)) \ #text(8pt, fill: grau, text-unten)])

#let delta-pfeil(x) = if x == none or x == 0 { text(fill: grau, "–") } else if x > 0 {
  text(fill: sieg, "▲" + str(x))
} else { text(fill: niederlage, "▼" + str(-x)) }

#let kopfzelle(..t) = t.pos().map(x => table.cell(fill: navy, text(fill: white, weight: "bold", size: 8.5pt, x)))

// Tabelle (Rangliste)
#let rangliste(zeilen, mit-delta: true, klein: false) = {
  let nm(z) = if klein { z.kurz } else { z.name }
  let gr = if klein { 7.5pt } else { 9.5pt }
  set text(size: gr)
  let spalten = if mit-delta { (auto, auto, 1fr, auto, auto, auto, auto) } else { (auto, 1fr, auto, auto, auto) }
  table(
    columns: spalten,
    stroke: none,
    inset: (x: if klein { 3pt } else { 5pt }, y: if klein { 2.2pt } else { 3.6pt }),
    align: (x, y) => if (mit-delta and x == 2) or (not mit-delta and x == 1) { left } else { center },
    fill: (x, y) => if y > 0 and calc.even(y) { zebra },
    table.header(..if mit-delta { kopfzelle("Pl.", "", "Mannschaft", "Sp", "MP", "BP", "Siege") }
      else { kopfzelle("Pl.", "Mannschaft", "Sp", "MP", "BP") }),
    ..zeilen.map(z => {
      let pl = table.cell(fill: status-farbe.at(z.status), [#z.platz#if z.geteilt [.]])
      let name = if z.eigen { table.cell(fill: eigen-bg, strong(nm(z))) } else { nm(z) }
      let w(x) = if z.eigen { table.cell(fill: eigen-bg, strong(str(x))) } else { str(x) }
      if mit-delta {
        (pl, delta-pfeil(z.delta), name, w(z.sp), w(z.mp), w(z.bp), w(z.siege))
      } else { (pl, name, w(z.sp), w(z.mp), w(z.bp)) }
    }).flatten(),
  )
}

#let legende() = {
  set text(7.8pt, fill: grau)
  let feld(f, t) = box[#box(width: 0.8em, height: 0.8em, fill: f, baseline: 0.1em) #t #h(0.9em)]
  if d.auf > 0 { feld(status-farbe.auf, "Aufstieg") }
  if d.auf_evtl > 0 { feld(status-farbe.at("auf-evtl"), "evtl. Aufstieg") }
  if d.ab_evtl > 0 { feld(status-farbe.at("ab-evtl"), "evtl. Abstieg (je nach Abstieg aus höheren Ligen)") }
  if d.ab > 0 { feld(status-farbe.ab, "Abstieg") }
  feld(eigen-bg, "unsere Mannschaft")
  linebreak()
  [Reihenfolge: Mannschaftspunkte, dann Brettpunkte, Mannschaftssiege, Gewinnpartien (Turnierordnung §15). Gleicher Platz mit Punkt (z. B. „3.“) = punktgleich in allen Wertungen. ▲▼ = Plätze gegenüber der Vorrunde.]
}

// Platzverlauf als Liniendiagramm
#let verlaufsgrafik(hoehe: 7cm, alle-namen: true) = {
  let v = d.verlauf
  let n = d.n_teams
  let rn = v.runden.len()
  if rn == 0 { return [Noch keine Runde gespielt.] }
  layout(groesse => {
    let links = 0.9cm
    let rechts = if alle-namen == "kurz" { 2.8cm } else if alle-namen != false { 4.6cm } else { 0.4cm }
    let b = groesse.width - links - rechts
    let x(i) = links + (if rn > 1 { b * i / (rn - 1) } else { b / 2 })
    let y(p) = hoehe * (p - 1) / calc.max(n - 1, 1)
    box(width: 100%, height: hoehe + 0.9cm, {
      // Gitter + Achsen
      for p in range(1, n + 1) {
        place(dx: 0pt, dy: y(p) - 0.45em, box(width: links - 0.25cm, align(right, text(7.5pt, fill: grau, str(p)))))
        place(dx: links, dy: y(p), line(length: b, stroke: 0.4pt + linie))
      }
      for (i, r) in v.runden.enumerate() {
        place(dx: x(i) - 1cm, dy: hoehe + 0.25cm, box(width: 2cm, align(center, text(7.5pt, fill: grau, "R" + str(r)))))
      }
      // Linien: erst fremde (grau), dann die eigene oben drauf
      for l in v.linien.sorted(key: l => if l.eigen { 1 } else { 0 }) {
        let farbe = if l.eigen { navy } else { hellblau.lighten(35%) }
        let st = if l.eigen { 2.4pt } else { 1pt }
        for i in range(rn - 1) {
          let a = l.plaetze.at(i)
          let e = l.plaetze.at(i + 1)
          if a != none and e != none {
            place(line(start: (x(i), y(a)), end: (x(i + 1), y(e)), stroke: st + farbe))
          }
        }
        for (i, p) in l.plaetze.enumerate() {
          if p != none {
            let r = if l.eigen { 3pt } else { 1.6pt }
            place(dx: x(i) - r, dy: y(p) - r, circle(radius: r, fill: farbe, stroke: none))
          }
        }
        if alle-namen != false and l.jetzt != none {
          place(dx: x(rn - 1) + 0.25cm, dy: y(l.jetzt) - 0.5em,
            text(7.5pt, fill: if l.eigen { navy } else { grau }, weight: if l.eigen { "bold" } else { "regular" },
              str(l.jetzt) + ". " + if alle-namen == "kurz" { l.kurz } else { l.name }))
        }
      }
    })
  })
}

#let ergebnis-farbe(k) = if k.art == "s" { sieg } else if k.art == "n" { niederlage } else { navy }

// Ein Kampf mit Brettergebnissen
#let kampf-block(k, gross: false, kurz: false, gr: none) = {
  let gr = if gr != none { gr } else if gross { 10pt } else { 9pt }
  let hn = if kurz { k.heim_kurz } else { k.heim }
  let gn = if kurz { k.gast_kurz } else { k.gast }
  block(breakable: false, width: 100%, above: if gross { 0pt } else { 1.6em }, below: 0.6em,
    stroke: if gross { none } else { (top: 0.6pt + linie) }, inset: (top: if gross { 0pt } else { 0.7em }), {
    set text(size: gr)
    grid(
      columns: (1fr, auto, 1fr), align: (right, center, left), column-gutter: 0.8em,
      text(weight: if k.wir_heim { "bold" } else { "regular" }, hn) + text(fill: grau, size: gr - 1.5pt, " Ø " + str(k.dh)),
      if k.gesp { text(size: gr + 3pt, weight: "bold", fill: if k.eigen { ergebnis-farbe(k) } else { navy }, k.bh + " : " + k.bg) }
      else { text(fill: grau, "– : –") },
      text(weight: if k.eigen and not k.wir_heim { "bold" } else { "regular" }, gn) + text(fill: grau, size: gr - 1.5pt, " Ø " + str(k.dg)),
    )
    align(center, text(7.8pt, fill: grau, "Runde " + str(k.runde) + " · " + k.datum + if k.zeit != "" { ", " + k.zeit + " Uhr" }))
    if k.bretter.len() > 0 {
      v(-0.2em)
      table(
        columns: (auto, 1fr, auto, auto, 1fr, auto),
        stroke: none, inset: (x: if kurz { 2.5pt } else { 4pt }, y: if kurz { 1.8pt } else { 2.6pt }),
        align: (center, right, right, center, left, left),
        fill: (x, y) => if calc.odd(y) { zebra },
        ..k.bretter.map(b => (
          text(fill: grau, str(b.brett)),
          [#b.heim#if b.mh != "" { text(fill: grau, size: 7pt, " (" + b.mh + ")") }],
          text(fill: grau, size: 8pt, str(b.dh)),
          strong(b.erg),
          [#b.gast#if b.mg != "" { text(fill: grau, size: 7pt, " (" + b.mg + ")") }],
          text(fill: grau, size: 8pt, str(b.dg)),
        )).flatten(),
      )
    }
  })
}

#let kreuztabelle() = {
  let k = d.kreuz
  let n = k.teams.len()
  set text(8pt)
  table(
    columns: (auto, 1fr) + (1.7em,) * n + (auto, auto),
    stroke: 0.4pt + linie, inset: (x: 2.5pt, y: 3pt),
    align: (x, y) => if x == 1 { left } else { center },
    table.header(..kopfzelle("Pl.", "Mannschaft", ..range(1, n + 1).map(str), "MP", "BP")),
    ..k.teams.enumerate().map(((i, t)) => {
      let hl(x) = if t.eigen { table.cell(fill: eigen-bg, strong(x)) } else { x }
      (hl(str(t.platz)), hl(t.name),
        ..k.zellen.at(i).map(z => if z == "X" { table.cell(fill: linie, "") } else { hl(z) }),
        hl(str(t.mp)), hl(t.bp))
    }).flatten(),
  )
}

#let spielerbilanz() = {
  let rn = d.runden
  set text(8.5pt)
  table(
    columns: (auto, 1fr, auto) + (1.5em,) * rn + (auto, auto, auto, auto, auto),
    stroke: none, inset: (x: 3pt, y: 3pt),
    align: (x, y) => if x == 1 { left } else { center },
    fill: (x, y) => if y > 0 and calc.even(y) { zebra },
    table.header(..kopfzelle("Nr", "Spieler", "DWZ", ..range(1, rn + 1).map(str), "Pkt", "%", "Brett", "Ø Geg.", "Leist.")),
    ..d.spieler.map(s => (
      text(fill: grau, str(s.nr)),
      [#s.name#if s.mgl != "" { text(fill: grau, size: 7pt, " (" + s.mgl + ")") }],
      str(s.dwz),
      ..range(1, rn + 1).map(r => s.runden.at(str(r), default: "")),
      strong(s.pkt + "/" + str(s.partien)), str(s.proz), s.bretter, str(s.niveau), strong(str(s.leistung)),
    )).flatten(),
  )
  text(7.5pt, fill: grau)[Leistung = Turnierleistung nach DWZ-Formel aus Gegner-Schnitt und Punkten; kampflose Partien zählen nicht mit. Bei 0 % oder 100 % ist keine Leistung berechenbar.]
}

#let brettbeste() = {
  set text(8.5pt)
  table(
    columns: (auto, 1fr, 1fr, auto, auto, auto, auto),
    stroke: none, inset: (x: 3.5pt, y: 2.8pt),
    align: (x, y) => if x in (1, 2) { left } else { center },
    table.header(..kopfzelle("Brett", "Spieler", "Mannschaft", "DWZ", "Pkt", "%", "Leist.")),
    ..d.brettbeste.map(b => b.spieler.enumerate().map(((i, s)) => {
      let hl(x) = if s.eigen { table.cell(fill: eigen-bg, strong(x)) } else { x }
      (if i == 0 { table.cell(rowspan: b.spieler.len(), align: horizon, strong(str(b.brett))) },
        hl(s.name), hl(s.team), hl(str(s.dwz)), hl(s.pkt + "/" + str(s.n)), hl(str(s.proz)), hl(str(s.leistung)))
        .filter(x => x != none)
    }).flatten()).flatten(),
  )
}

#let spielplan(nur-eigen: false) = {
  set text(8.5pt)
  let ks = d.kaempfe.filter(k => not nur-eigen or k.eigen)
  set text(7.8pt)
  table(
    columns: (auto, auto, auto, 1fr, auto, 1fr),
    stroke: none, inset: (x: 3pt, y: 1.9pt),
    align: (center, left, center, right, center, left),
    fill: (x, y) => if y > 0 and calc.even(y) { zebra },
    table.header(..kopfzelle("R", "Datum", "Zeit", "Heim", "Erg.", "Gast")),
    ..ks.map(k => {
      let hl(x, an) = if an { table.cell(fill: eigen-bg, strong(x)) } else { x }
      let e = k.eigen
      (hl(str(k.runde), e), hl(k.datum, e), hl(k.zeit, e), hl(k.heim, e),
        hl(if k.gesp { k.bh + " : " + k.bg } else { "–" }, e), hl(k.gast, e))
    }).flatten(),
  )
}

#let restprogramm() = {
  let offen = d.kaempfe.filter(k => k.eigen and not k.gesp)
  if offen.len() == 0 { return [Alle Spiele sind gespielt.] }
  set text(9pt)
  table(
    columns: (auto, auto, 1fr, auto, 1.3fr),
    stroke: none, inset: (x: 4pt, y: 3.5pt),
    align: (center, left, left, center, left),
    fill: (x, y) => if y > 0 and calc.even(y) { zebra },
    table.header(..kopfzelle("R", "Termin", "Gegner", "", "Spielort")),
    ..offen.map(k => (
      str(k.runde), k.datum + if k.zeit != "" { ", " + k.zeit },
      [#(if k.wir_heim { k.gast } else { k.heim }) #text(fill: grau, size: 7.5pt, " Ø " + str(if k.wir_heim { k.dg } else { k.dh }))],
      if k.wir_heim { text(fill: sieg, weight: "bold", "Heim") } else { text(fill: grau, "Auswärts") },
      text(8pt, k.lokal.slice(0, calc.min(3, k.lokal.len())).join(", ")),
    )).flatten(),
  )
}

#let mini-tabellen(spalten: 3) = grid(
  columns: (1fr,) * spalten, column-gutter: 0.8em, row-gutter: 0.9em,
  ..d.tabellen.map(t => block(breakable: false)[
    #text(9pt, weight: "bold", fill: navy, "Nach Runde " + str(t.runde))
    #v(-0.4em)
    #rangliste(t.zeilen, mit-delta: false, klein: true)
  ]),
)

// ---------- Seiten ----------
#kopf()

#if art == "saison" {
  let eig = d.tabelle.find(z => z.eigen)
  let offen = d.kaempfe.filter(k => k.eigen and not k.gesp).len()
  grid(columns: (1fr,) * 4, column-gutter: 0.6em,
    kennzahl(if eig != none { str(eig.platz) + ". von " + str(d.n_teams) } else { "–" }, "Platz"),
    kennzahl(if eig != none { eig.mp } else { "–" }, "Mannschaftspunkte"),
    kennzahl(if eig != none { eig.bp } else { "–" }, "Brettpunkte"),
    kennzahl(str(offen), "Spiele offen"),
  )
  if d.mf != "" { v(0.3em); text(8.5pt, fill: grau)[Mannschaftsführer: #d.mf] }

  abschnitt("Tabelle nach Runde " + str(d.aktuelle_runde))
  rangliste(d.tabelle)
  legende()

  abschnitt("Tabellenentwicklung")
  verlaufsgrafik(hoehe: 5.2cm, alle-namen: "kurz")

  abschnitt("Restprogramm")
  restprogramm()

  pagebreak()
  abschnitt("Unsere Spiele")
  for k in d.kaempfe.filter(k => k.eigen and k.gesp) { kampf-block(k) }

  abschnitt("Spielerbilanz " + d.kurz)
  spielerbilanz()

  pagebreak(weak: true)
  abschnitt("Kreuztabelle")
  kreuztabelle()

  abschnitt("Brettbeste der Liga")
  text(8pt, fill: grau)[Je Brett die drei punktbesten Spieler (mindestens zwei Partien).]
  brettbeste()

  pagebreak()
  abschnitt("Tabelle nach jedem Spieltag")
  mini-tabellen()

  abschnitt("Spielplan der Liga")
  spielplan()
}

#if art == "verlauf" {
  verlaufsgrafik(hoehe: 9cm, alle-namen: "kurz")
  abschnitt("Tabelle nach jedem Spieltag")
  mini-tabellen()
  v(0.4em)
  legende()
}

#if art == "spieltag" {
  let unser = d.kaempfe.find(k => k.eigen and k.runde == runde)
  if unser != none {
    block(fill: zebra, radius: 5pt, inset: 0.9em, width: 100%, kampf-block(unser, gross: true))
  }
  let andere = d.kaempfe.filter(k => k.runde == runde and not k.eigen)
  if andere.len() > 0 {
    abschnitt("Die anderen Paarungen")
    grid(columns: (1fr, 1fr), column-gutter: 1.4em, row-gutter: 0.6em,
      ..andere.map(k => kampf-block(k, kurz: true, gr: 7.6pt)))
  }
  let t = d.tabellen.find(t => t.runde == runde)
  if t != none {
    abschnitt("Tabelle nach Runde " + str(runde))
    rangliste(t.zeilen)
    legende()
  }
  let naechst = d.kaempfe.find(k => k.eigen and k.runde > runde)
  if naechst != none {
    abschnitt("Nächstes Spiel")
    set text(9.5pt)
    [Runde #naechst.runde, #naechst.datum#if naechst.zeit != "" [, #naechst.zeit Uhr]: *#naechst.heim – #naechst.gast*]
    if naechst.lokal.len() > 0 { linebreak(); text(fill: grau, "Spielort: " + naechst.lokal.slice(0, calc.min(3, naechst.lokal.len())).join(", ")) }
  }
}
