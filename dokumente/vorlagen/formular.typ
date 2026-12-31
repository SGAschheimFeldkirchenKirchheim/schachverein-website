// Gemeinsame Vorlage für die ausfüllbaren Formulare der SG AFK (dokumente/formulare/*.typ).
// Braucht Typst mit Formularfeldern (Entwicklerversion). Übersetzt werden die Formulare von update_all.
// Feldnamen (name: "...") nicht ändern: die Mitgliederprogramme lesen die Felder darüber aus.

#let navy = rgb("#1c2d52")
#let hellblau = rgb("#6fa3dc")
#let grau = rgb("#5b6475")
#let verein = "Schachgemeinschaft Aschheim/Feldkirchen/Kirchheim e.V."

// Seite, Schrift und Kopf. Alles danach steht in einem Formular.
#let formular(titel: "", untertitel: none, stand: "Januar 2027", zurueck: "vorstand@sg-afk.de", body) = {
  set document(title: titel + " – SG AFK", author: verein)
  set page(
    paper: "a4",
    margin: (x: 2cm, top: 1.7cm, bottom: 2cm),
    footer: context [
      #set text(7.5pt, fill: grau)
      #line(length: 100%, stroke: 0.4pt + grau.lighten(60%))
      #v(-0.4em)
      Zurück an #zurueck, per Post (SG AFK, Am Gangsteig 19, 85551 Kirchheim) oder am Spielabend
      #h(1fr) sg-afk.de · Stand #stand#if counter(page).final().first() > 1 [ · Seite #counter(page).display()/#counter(page).final().first()]
    ],
  )
  set text(font: "Libertinus Serif", size: 10.5pt, lang: "de", region: "DE")
  set par(leading: 0.55em, spacing: 0.8em)
  set form.textbox(width: 100%)
  show form.radio: box

  grid(
    columns: (1fr, auto),
    align: (left + bottom, right + top),
    [
      #text(8.5pt, fill: grau, tracking: 0.04em, upper(verein))
      #v(0.2em)
      #text(22pt, weight: "bold", fill: navy, titel)
      #if untertitel != none [ \ #text(10.5pt, fill: grau, untertitel)]
    ],
    image("logo.png", height: 2.1cm),
  )
  v(0.3em)
  line(length: 100%, stroke: 2pt + hellblau)
  v(0.2em)
  form(body)
}

// Abschnittsüberschrift: abschnitt("1", "Persönliche Daten")
#let abschnitt(nr, titel) = block(
  width: 100%, above: 1.1em, below: 0.55em, sticky: true,
  fill: navy, inset: (x: 7pt, y: 4.5pt), radius: 2pt,
  text(fill: white, weight: "bold", size: 10.5pt)[#if nr != none [#nr · ]#titel],
)

// Ein Textfeld mit kleiner Beschriftung darüber
#let feld(name, titel, wert: none, hinweis: none, zeilen: 1) = block(breakable: false, below: 0.2em)[
  #form.label(label(name))[#text(8pt, fill: grau)[#titel#if hinweis != none [ #text(7pt)[(#hinweis)]]]]
  #v(-0.45em)
  #if zeilen > 1 [
    #form.textbox(name: name, kind: "multi-line", height: zeilen * 1.25em + 0.4em, ..if wert != none { (value: wert) }) #label(name)
  ] else [
    #form.textbox(name: name, ..if wert != none { (value: wert) }) #label(name)
  ]
]

// Mehrere Felder nebeneinander: zeile((2fr, 1fr), feld(...), feld(...))
#let zeile(spalten, ..felder) = grid(columns: spalten, column-gutter: 0.9em, align: bottom, ..felder.pos())

// Kästchen mit Text daneben (name = Feldname)
#let kaestchen(name, text-inhalt, an: false) = grid(
  columns: (auto, 1fr), column-gutter: 0.5em, align: (center + top, left + top),
  [#form.checkbox(name: name, checked: an) #label(name)],
  form.label(label(name), text-inhalt),
)

// Auswahl, von der nur eins geht (Radio-Knöpfe): auswahl("art", "Art", (("aktiv", "Aktiv"), ("passiv", "Passiv")))
#let auswahl(name, titel, optionen, nebeneinander: true, spalten-abstand: 1.4em) = block(below: 0.4em)[
  #text(8pt, fill: grau, titel) \
  #form.radio-group(name: name)[
    #let knopf((wert, text-inhalt)) = box[#form.radio(value: wert) #label(name + "_" + wert)#h(0.3em)#form.label(label(name + "_" + wert), text-inhalt)]
    #if nebeneinander { optionen.map(knopf).join(h(spalten-abstand)) } else { optionen.map(knopf).join(linebreak()) }
  ]
]

// Unterschriftsfeld mit "Ort, Datum" davor. Druckt als Linie, in Acrobat auch digital unterschreibbar.
#let unterschrift(name, wer: "Unterschrift", ort-name: none) = {
  let ort = if ort-name != none { ort-name } else { name + "_ort_datum" }
  block(breakable: false, above: 1.4em, below: 0.6em, grid(
    columns: (1fr, 1.4fr), column-gutter: 1.2em, row-gutter: 0.3em, align: bottom,
    [#form.textbox(name: ort) #label(ort)],
    block(width: 100%, height: 1.2cm, stroke: (bottom: 0.5pt))[#form.signature(name: name, width: 100%, height: 100%) #label(name)],
    form.label(label(ort))[#text(8pt, fill: grau)[Ort, Datum]],
    form.label(label(name))[#text(8pt, fill: grau, wer)],
  ))
}

// Kleiner grauer Erklärtext
#let klein(inhalt) = text(8.5pt, fill: grau, inhalt)
