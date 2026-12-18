// AUTO-GENERATED: termine_db (Website-Build, termine_gen.py)
#import "package.typ": *

#let ha(x, r) = box(fill: if x == "H" { rgb("#2e9e5b") } else { luma(150) }, inset: (x: 3pt, y: 1pt), radius: 2pt, text(size: 7pt, weight: "bold", fill: white, x))

#align(center)[
#table(
  align: center,
  columns: 10,
  stroke: 1pt + black,
  table.header(
    [* Termin *], [* Verein *], [* AFK 1 *], [* AFK 2 *], [* AFK 3 *], [* AFK 4 *], [* AFK 5 *], [* AFK 6 *], [* Senioren *], [* Jugend *]
  ),
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("Dezember")]],
  [18.12. Fr], table.cell(fill: VereinFarbe)[Weihnachtsblitz], [], [], [], [], [], [], [], [],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("Januar")]],
  [06.01. Mi], table.cell(fill: VereinFarbe)[#link("https://schachclub-garching.de/phocadownload/turniere-scg/3koenig/2027/dreikoenigsturnier_2027.pdf")[#underline[Dreikönigsturnier]]], [], [], [], [], [], [], [], [],
  [13.01. Mi, 20:00 Uhr], table.cell(fill: VereinFarbe)[#link("https://www.schachbezirk-muenchen.de/item/2586-das-spiel-des-duke-schach-und-gin.html")[#underline[Duke Turnier]]], [], [], [], [], [], [], [], [],
  [15.01. Fr], table.cell(fill: VereinFarbe)[#link("https://www.google.com/maps/search/?api=1&query=Gymnasium%20Kirchheim")[#underline[Neujahrsblitz · Gymnasium Kirchheim]]], [], [], [], [], [], [], [], [],
  [#strong[22.01. Fr, 19:30 Uhr]], [], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/senioren.html#spiele/gegner-6")[#ha("H", "3") Haar 1]], [],
  [23.01. Sa, 10:00 Uhr], [], [], [], [], [], [], [], [], [Landesliga Süd Runde 4+5],
  [24.01. So, 10:00 Uhr], [], [], [], [], [], [], [], [], [U20 MMM, 1.Liga Runde 4+5],
  [25.01. #abw[Mo], #abw[19:00] Uhr], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-6.html#spiele/gegner-8")[#ha("A", "4") Obermenzing 1]], [], [],
  [28.01. #abw[Do], 19:30 Uhr], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-3.html#spiele/gegner-10")[#ha("A", "5") Solln 2]], [], [], [], [], [],
  [29.01. Fr, #abw[19:00] Uhr], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-2.html#spiele/gegner-10")[#ha("A", "5") Forstenried 1]], [], [], [], [], [], [],
  [#strong[29.01. Fr, 19:30 Uhr]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-1.html#spiele/gegner-4")[#ha("H", "5") Bayern 4]], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-4.html#spiele/gegner-4")[#ha("H", "5") Bayern 10]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-5.html#spiele/gegner-4")[#ha("H", "5") Markt Schwaben 2]], [], [], [],
  [30.01. Sa], [], [], [], [], [], [], [], [], [Schulschach MMM],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("Februar")]],
  [18.02. #abw[Do], #abw[19:00] Uhr], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-4.html#spiele/gegner-5")[#ha("A", "6") Allianz München 1]], [], [], [], [],
  [#strong[19.02. Fr, 19:30 Uhr]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-1.html#spiele/gegner-5")[#ha("A", "6") Münchener SC 3]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-2.html#spiele/gegner-9")[#ha("H", "6") Unterhaching 2]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-3.html#spiele/gegner-9")[#ha("H", "6") Bayern 8]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-5.html#spiele/gegner-5")[#ha("A", "6") Münchener SC 5]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-6.html#spiele/gegner-7")[#ha("H", "5") Unterhaching 3]], [], [],
  [20.02. Sa, 10:00 Uhr], [], [], [], [], [], [], [], [], [Landesliga Süd Runde 6+7],
  [21.02. So, 10:00 Uhr], [], [], [], [], [], [], [], [], [U20 MMM, 1.Liga Runde 6+7],
  [24.02. #abw[Mi], 19:30 Uhr], [], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/senioren.html#spiele/gegner-7")[#ha("A", "4") München Südost 1]], [],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("März")]],
  [09.03. #abw[Di], 19:30 Uhr], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-6.html#spiele/gegner-1")[#ha("A", "6") Kirchseeon 2]], [], [],
  [12.03. Fr, #abw[19:00] Uhr], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-2.html#spiele/gegner-1")[#ha("A", "7") Poing 1]], [], [], [], [], [], [],
  [#strong[12.03. Fr, 19:30 Uhr]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-1.html#spiele/gegner-6")[#ha("H", "7") Deisenhofen 1]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-3.html#spiele/gegner-1")[#ha("A", "7") Deisenhofen 2]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-4.html#spiele/gegner-6")[#ha("H", "7") SF München 4]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-5.html#spiele/gegner-6")[#ha("H", "7") München Südost 5]], [], [], [],
  [#strong[19.03. Fr, 19:30 Uhr]], [], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/senioren.html#spiele/gegner-1")[#ha("H", "5") Solln 1]], [],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("April")]],
  [06.04. #abw[Di], 19:30 Uhr], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-1.html#spiele/gegner-7")[#ha("A", "8") Schwabing 1]], [], [], [], [], [], [], [],
  [08.04. #abw[Do], 19:30 Uhr], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-4.html#spiele/gegner-7")[#ha("A", "8") Sendling 3]], [], [], [], [],
  [#strong[09.04. Fr, 19:30 Uhr]], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-2.html#spiele/gegner-2")[#ha("H", "8") Schwabing 2]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-3.html#spiele/gegner-2")[#ha("H", "8") Eching 2]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-5.html#spiele/gegner-7")[#ha("A", "8") Tarrasch 6]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-6.html#spiele/gegner-2")[#ha("H", "7") Dachau 4]], [], [],
  [13.04. #abw[Di], 19:30 Uhr], [], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/senioren.html#spiele/gegner-2")[#ha("A", "6") Schwabing 2]], [],
  [17.04. Sa, 10:00 Uhr], [], [], [], [], [], [], [], [], [U20 MMM, Ab 2.Liga Runde 1-3],
  [18.04. So, 10:00 Uhr], [], [], [], [], [], [], [], [], [U20 MMM, Ab 2.Liga Runde 4+5],
  [27.04. #abw[Di], 19:30 Uhr], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-2.html#spiele/gegner-3")[#ha("A", "9") Neuperlach 1]], [], [], [], [], [], [],
  [#strong[30.04. Fr, 19:30 Uhr]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-1.html#spiele/gegner-8")[#ha("H", "9") SU München 1]], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-3.html#spiele/gegner-3")[#ha("A", "9") Garching 7]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-4.html#spiele/gegner-8")[#ha("H", "9") Neuperlach 2]], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/afk-5.html#spiele/gegner-8")[#ha("H", "9") Garching 8]], [], [], [],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("Mai")]],
  [#strong[14.05. Fr, 19:30 Uhr]], [], [], [], [], [], [], [], [#link("https://sgaschheimfeldkirchenkirchheim.github.io/schachverein-website/senioren.html#spiele/gegner-3")[#ha("H", "7") Münchener SC 2]], [],
  table.cell(colspan: 10, fill: DeepSkyBlue)[#align(center)[#strong("November")]],
  [19.11. Fr, 18:00 Uhr], table.cell(fill: VereinFarbe)[#link("https://www.mathenacht.de/")[#underline[Mathenacht]]], [], [], [], [], [], [], [], [],
)
]
