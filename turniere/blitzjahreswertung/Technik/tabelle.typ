#import "wertung.typ": berechne-jahreswertung, turnier-rangliste, ist-gespielt

// Farben an einer Stelle
#let farben = (
  blau: rgb("#1e3a8a"),
  kopf: rgb("#f1f5f9"),
  gewertet: rgb("#548b54"),
  gesamt: rgb("#e2e8f0"),
  offen: rgb("#e5e7eb"),
  grau: rgb("#9ca3af"),
)

// Name + grauer Zusatz für Nicht-Mitglieder
#let _name(s) = if s.at("gast", default: false) [#s.name #text(size: 0.75em, fill: farben.grau)[\ (noch kein Vereinsmitglied)]] else [#s.name]

#let _kopfzelle(inhalt, fill: farben.kopf) = table.cell(fill: fill)[#inhalt]

#let _titelzeile(titel, spalten) = table.cell(colspan: spalten, fill: farben.blau)[
  #set text(fill: white, weight: "bold", size: 1.1em)
  #pad(y: 4pt)[#titel]
]

// Spaltenkopf: darf vor "blitz" umbrechen ("Weihnachts-" / "blitz"), sonst ragen lange Namen in die Nachbarspalte
#let _kopf-name(name) = name.replace(regex("(?i)(.)(blitz)$"), m => m.captures.at(0) + "\u{00AD}" + m.captures.at(1))
#let _turnier-titel(t, kopf: false) = {
  let url = t.at("url", default: none)
  let n = if kopf { _kopf-name(t.name) } else { t.name }
  if url != none and url != "" { link(url)[#n] } else { n }
}

#let _punkt-zelle(p, gewertet) = {
  if p == none {
    text(fill: farben.grau)[–]
  } else if gewertet and p > 0 {
    table.cell(fill: farben.gewertet)[#text(fill: white, strong(str(p)))]
  } else if gewertet {
    str(p)
  } else {
    text(fill: farben.grau, strike(str(p)))
  }
}

// ==========================================
// Jahreswertung
// ==========================================
#let jahreswertung-tabelle(
  turniere-liste,
  mitglieder-db,
  titel: "SG AFK – Blitzjahreswertung",
  stand: none,
  beste: 3,
  sieg-punkte: 20,
  zeige-maximal: true,
  zeilenabstand: 6pt,
) = {
  let w = berechne-jahreswertung(turniere-liste, mitglieder-db, beste: beste, sieg-punkte: sieg-punkte)
  let mit-max = zeige-maximal and w.offen > 0

  // Kopf
  let headers = (_kopfzelle[*Pl.*], _kopfzelle[*Spieler*])
  let spalten = (auto, auto)
  for t in turniere-liste {
    if ist-gespielt(t) {
      headers.push(_kopfzelle[#set text(size: 0.9em); *#_turnier-titel(t, kopf: true)*])
    } else {
      headers.push(_kopfzelle(fill: farben.offen)[
        #set text(fill: farben.grau, size: 0.85em)
        *#_kopf-name(t.name)* \ #text(size: 0.85em)[ausstehend]
      ])
    }
    spalten.push(1fr)
  }
  headers.push(_kopfzelle[*Teiln.*])
  headers.push(_kopfzelle[*Gesamt*])
  spalten += (auto, auto)
  if mit-max {
    headers.push(_kopfzelle[*Max.*])
    spalten.push(auto)
  }

  // Zeilen
  let zellen = ()
  for s in w.spieler {
    zellen.push(str(s.rang))
    zellen.push(_name(s))
    for (i, p) in s.einzel.enumerate() {
      if ist-gespielt(turniere-liste.at(i)) {
        zellen.push(_punkt-zelle(p, i in s.gewertet))
      } else {
        zellen.push(table.cell(fill: farben.offen)[])
      }
    }
    zellen.push(str(s.teilnahmen) + "/" + str(w.gespielt))
    zellen.push(table.cell(fill: farben.gesamt)[*#s.summe*])
    if mit-max {
      zellen.push(if s.titelchance [*#s.maximal*] else { text(fill: farben.grau, str(s.maximal)) })
    }
  }

  // Letzte Zeile: Teilnehmer je Turnier und insgesamt (verschiedene Spieler)
  let fuss = (_kopfzelle[], _kopfzelle[*Teilnehmer*])
  for (i, t) in turniere-liste.enumerate() {
    if ist-gespielt(t) {
      fuss.push(_kopfzelle[*#w.spieler.filter(s => s.einzel.at(i) != none).len()*])
    } else {
      fuss.push(_kopfzelle(fill: farben.offen)[])
    }
  }
  fuss.push(_kopfzelle[])
  fuss.push(_kopfzelle(fill: farben.gesamt)[*#w.spieler.len()*])
  if mit-max { fuss.push(_kopfzelle[]) }

  table(
    columns: spalten,
    inset: (x: 8pt, y: zeilenabstand),
    align: center + horizon,
    stroke: 1pt + farben.blau,
    table.header(repeat: false, _titelzeile(titel, spalten.len()), ..headers),
    ..zellen,
    ..fuss,
  )

  // Legende
  set text(size: 9pt)
  let stand-text = if stand != none [Stand: #stand · ] else []
  [
    #stand-text nach #w.gespielt von #w.gesamt Turnieren, #w.spieler.len() Teilnehmer insgesamt. \
    Gewertet werden die besten #beste Ergebnisse (#box(fill: farben.gewertet, inset: (x: 3pt), outset: (y: 2pt), text(fill: white, strong[grün]))),
    gestrichene Ergebnisse sind #text(fill: farben.grau, strike[durchgestrichen]).
    0 = teilgenommen ohne Punkte, – = nicht teilgenommen.
    #if mit-max [Max. = höchstmögliche Endpunktzahl mit #sieg-punkte Punkten in jedem offenen Turnier.]
  ]

  if mit-max {
    let kandidaten = w.spieler.filter(s => s.titelchance).sorted(key: s => -s.maximal)
    if kandidaten.len() > 0 {
      parbreak()
      [*Titel noch möglich:* #kandidaten.map(s => [#s.name (max. #s.maximal)]).join(", ")]
    }
  }
}

// ==========================================
// Einzelturnier
// ==========================================
#let einzelturnier-tabelle(turnier, mitglieder-db, titel-zusatz: "Endstand") = {
  // Startseite merken: build_site.py baut daraus die PDF-Auswahl auf der Website
  context [#metadata((teil: turnier.name, seite: here().page())) <bjw-teil>]
  heading(level: 1, _turnier-titel(turnier))

  let zellen = ()
  let rangliste = turnier-rangliste(turnier.daten, mitglieder-db)
  for s in rangliste {
    zellen.push(str(s.platz))
    zellen.push(_name(s))
    zellen.push(_punkt-zelle(s.punkte, true))
  }

  table(
    columns: (auto, 1fr, auto),
    inset: (x: 8pt, y: 7pt),
    align: center + horizon,
    stroke: 1pt + farben.blau,
    table.header(
      repeat: false,
      _titelzeile([#turnier.name – #titel-zusatz], 3),
      _kopfzelle[*Pl.*], _kopfzelle[*Spieler*], _kopfzelle[*Punkte*],
    ),
    ..zellen,
  )
  align(center, text(size: 10pt)[#rangliste.len() Teilnehmer])
  pagebreak(weak: true)
}
