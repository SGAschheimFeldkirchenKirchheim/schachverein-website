#let template(body) = {
 

  let heading-config = (
    // Level 1
    (
      active: false,
      format: "1.",
      size: 20pt,
      align-pos: center,
      weight: "bold",
      style: "normal",
      underlined: true,
    ),
    // Level 2
    (
      active: true,
      format: "1.",
      size: 15pt,
      align-pos: left,
      weight: "bold",
      style: "normal",
      underlined: false,
    ),
    // Level 3
    (
      active: false,
      format: "1.",
      size: 12pt,
      align-pos: left,
      weight: "bold",
      style: "italic",
      underlined: false,
    ),
  )

  set page(
    paper: "a4",         
    margin: (
      top:    2.5cm,
      bottom: 2.5cm,
      left:   3cm,
      right:  2.5cm,
    )    
  )

  set text(
    font: "New Computer Modern", 
    size: 12pt,
    lang: "de",           
    region: "DE",
  )

  set par(
    justify: true,            // Blocksatz
    leading: 0.75em,          // Zeilenabstand
    spacing: 1.2em,           // Abstand zwischen Absätzen
    first-line-indent: 0em,   // Einzug erste Zeile
  )

  show link: it => text(fill: orange)[#it]

  set heading(numbering: (..args) => {
    let depth = args.pos().len()
    if depth <= heading-config.len() {
      let cfg = heading-config.at(depth - 1)
      if cfg.active {
        numbering(cfg.format, ..args.pos())
      } else {
        none
      }
    } else {
      none
    }
  })

  show heading: it => {
    let level-num = it.level
    if level-num <= heading-config.len() {
      let cfg = heading-config.at(level-num - 1)
      
      let styled-content = text(
        size: cfg.size, 
        weight: cfg.weight, 
        style: cfg.style
      )[
        #if cfg.active {
          counter(heading).display(cfg.format) + [ ] + it.body
        } else {
          it.body
        }
      ]

      let rendered = if cfg.underlined {
        underline(evade: true, extent: 3pt)[#styled-content]
      } else {
        styled-content
      }

      block(
        width: 100%,
        above: 1.5em, 
        below: 1em,
        align(cfg.align-pos, rendered)
      )
    } else {
      it
    }
  }

  // --- Referenzen ---
  show ref: it => {
    let eq = it.element
    if eq != none and eq.func() == heading {
      link(eq.location(), eq.body)
    } else {
      it
    }
  }

  body
}