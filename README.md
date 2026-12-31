# schachverein-website

Website der SG Aschheim / Feldkirchen / Kirchheim – https://sg-afk.de

Gebaut wird automatisch per GitHub Actions (`.github/workflows/build.yml` → `python technik/build_site.py`).
Die erzeugten HTML-Seiten werden nicht ins Repo committet (siehe `.gitignore`).

## Ordner

| Ordner | Inhalt |
|---|---|
| `technik/` | Python-Programme des Builds und `templates/base.html` (wird **nicht** veröffentlicht) |
| `daten/` | Zustandsdaten, die Build/Programme lesen und schreiben (JSON/TXT) |
| `css/`, `js/`, `fonts/`, `lib/` | Design und Browser-Skripte |
| `bilder/` | Logo und Bilder (z. B. Spielort) |
| `berichte/`, `seiten/`, `startseite/` | Inhalte (Typst/Markdown) |
| `termine/` | Termine (`termine.typ`, `termine_db.json`) und `ausfall.txt` |
| `mannschaften/`, `spieler/`, `spielerkarten/`, `saison/` | Liga- und Spielerdaten |
| `dokumente/` | alle PDFs: `verein/` (Satzung …), `formulare/`, `ausschreibungen/`, `vorlagen/` – siehe `dokumente/LIESMICH.txt` |
| `turniere/`, `turnierorte/` | Turniere |
| `uebersetzung/` | Wörterbuch für die englischen Seiten |

Im Hauptordner bleiben nur `CNAME`, diese Datei und die PDFs mit fester öffentlicher Adresse
(`termine.pdf`, `blitzjahreswertung.pdf`). `mitgliederantrag.pdf` und die alten Adressen
(`dokumente/satzung.pdf`, `Ausschreibungen/…`) erzeugt der Build als Kopie.
