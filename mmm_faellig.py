"""MMM live: Welche Ligen haben gerade ein Ergebnis offen?  (für .github/workflows/mmm-live.yml)

Liest die Ligadaten der Website (mannschaften/*.json, vom Tabellenrechner) und schaut für jede Paarung
OHNE Ergebnis, ob sie gerade "fällig" ist:
  - ab Spielbeginn + NACH_STUNDEN (19:30 -> ab 22:30),
  - nicht in der Nachtpause (01:00 bis 09:00),
  - höchstens MAX_TAGE nach dem Spiel (danach übernimmt der tägliche Abgleich).
Ausgabe: Team-Keys (z. B. "mf2 mf6") -> GITHUB_OUTPUT "teams=...", leer = nichts zu tun.
Ligen ohne Termine vom Bezirk (Ligamanager, z. B. U20) laufen nur im täglichen Abgleich.

Test am PC:  py mmm_faellig.py            (jetzt)
             py mmm_faellig.py 2026-12-08T23:00
"""
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

# ---------- Einstellungen ----------
NACH_STUNDEN = 3          # erst so lange nach Spielbeginn nachsehen (Partien dauern)
NACHT = (1, 9)            # von 01:00 bis 09:00 nicht nachsehen
MAX_TAGE = 7              # so lange nach dem Spiel höchstens auf das Ergebnis warten
ORDNER = Path(__file__).resolve().parent / "mannschaften"
# -----------------------------------


def faellig(jetzt):
    if NACHT[0] <= jetzt.hour < NACHT[1]:
        return {}
    aus = {}
    for datei in sorted(ORDNER.glob("*.json")):
        try:
            d = json.loads(datei.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for m in d.get("matches", []):
            if m.get("gesp") or m.get("sf") or not m.get("dt"):
                continue
            try:
                beginn = datetime.strptime(m["dt"][:16], "%Y-%m-%dT%H:%M")
            except ValueError:
                continue
            if beginn + timedelta(hours=NACH_STUNDEN) <= jetzt <= beginn + timedelta(days=MAX_TAGE):
                aus.setdefault(d.get("key") or datei.stem, []).append(f"R{m.get('r')} {m['dt'][:16]}")
    return aus


if __name__ == "__main__":
    jetzt = (datetime.fromisoformat(sys.argv[1]) if len(sys.argv) > 1
             else datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None))
    offen = faellig(jetzt)
    for key, spiele in offen.items():
        print(f"{key}: {len(spiele)} Ergebnis(se) offen – {', '.join(sorted(set(spiele)))}")
    if not offen:
        print(f"{jetzt:%d.%m. %H:%M}: nichts fällig.")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"teams={' '.join(sorted(offen))}\n")
