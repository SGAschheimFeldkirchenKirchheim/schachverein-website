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
ORDNER = Path(__file__).resolve().parent.parent / "mannschaften"
# -----------------------------------


def _ligen():
    for datei in sorted(ORDNER.glob("*.json")):
        try:
            yield datei, json.loads(datei.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue


def offene_spiele():
    """Alle Paarungen ohne Ergebnis mit Termin: (key, kurz, Runde, Beginn, Heim, Gast)."""
    for datei, d in _ligen():
        namen = d.get("teams") or {}
        for m in d.get("matches", []):
            if m.get("gesp") or m.get("sf") or not m.get("dt"):
                continue
            try:
                beginn = datetime.strptime(m["dt"][:16], "%Y-%m-%dT%H:%M")
            except ValueError:
                continue
            yield (d.get("key") or datei.stem, d.get("kurz") or datei.stem, m.get("r"), beginn,
                   namen.get(str(m["h"]), str(m["h"])), namen.get(str(m["g"]), str(m["g"])))


def faellig(jetzt):
    if NACHT[0] <= jetzt.hour < NACHT[1]:
        return {}
    aus = {}
    for key, kurz, r, beginn, heim, gast in offene_spiele():
        if beginn + timedelta(hours=NACH_STUNDEN) <= jetzt <= beginn + timedelta(days=MAX_TAGE):
            wt = "Mo Di Mi Do Fr Sa So".split()[beginn.weekday()]
            aus.setdefault(key, []).append(f"{kurz} R{r}: {heim} – {gast} ({wt} {beginn:%d.%m. %H:%M})")
    return aus


def status_schreiben(pfad, jetzt=None):
    """Für die Admin-Box in der Verwaltung: offene Spiele + Einstellungen (der Browser rechnet selbst, was gerade läuft)."""
    jetzt = jetzt or datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None)
    spiele = [{"kurz": kurz, "r": r, "dt": f"{beginn:%Y-%m-%dT%H:%M}", "h": heim, "g": gast}
              for _, kurz, r, beginn, heim, gast in offene_spiele()
              if beginn + timedelta(days=MAX_TAGE) >= jetzt]
    spiele.sort(key=lambda x: x["dt"])
    daten = {"nach_stunden": NACH_STUNDEN, "nacht": list(NACHT), "max_tage": MAX_TAGE, "spiele": spiele}
    Path(pfad).write_text(json.dumps(daten, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    jetzt = (datetime.fromisoformat(sys.argv[1]) if len(sys.argv) > 1
             else datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None))
    offen = faellig(jetzt)
    for key, spiele in offen.items():
        print(f"{key}: {len(spiele)} Ergebnis(se) offen")
        for sp in sorted(set(spiele)):
            print(f"   {sp}")
    if not offen:
        print(f"{jetzt:%d.%m. %H:%M}: nichts fällig.")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"teams={' '.join(sorted(offen))}\n")
