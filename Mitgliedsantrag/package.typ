#let field(label, value, width: 1fr) = {
  // inset: (bottom: 3pt) sorgt dafür, dass der Text etwas über der Linie schwebt
  [#label #box(width: width, baseline: 10%, stroke: (bottom: 0.5pt + black), inset: (bottom: 3pt))[#align(center)[#value]]]
}