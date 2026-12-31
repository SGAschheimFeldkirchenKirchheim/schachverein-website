#import "../vorlagen/formular.typ": *

#show: formular.with(
  titel: "Einverständniserklärung",
  untertitel: "für Kinder und Jugendliche bei Turnieren, Mannschaftskämpfen und Fahrten der SG AFK",
  zurueck: "die Betreuerin/den Betreuer",
)

#abschnitt("1", "Veranstaltung")
#zeile((2fr, 1fr), feld("veranstaltung", "Turnier / Mannschaftskampf / Fahrt"), feld("datum", "Datum", hinweis: "von – bis"))
#zeile((2fr, 1fr), feld("veranstaltungsort", "Ort"), feld("betreuer", "Betreuer/in der SG AFK"))
#zeile((1fr, 1fr), feld("treffpunkt", "Treffpunkt und Uhrzeit"), feld("rueckkehr", "Rückkehr ca."))

#abschnitt("2", "Kind / Jugendliche/r")
#zeile((1fr, 1fr, 1fr), feld("vorname", "Vorname"), feld("nachname", "Nachname"), feld("geburtsdatum", "Geburtsdatum", hinweis: "TT.MM.JJJJ"))

#abschnitt("3", "Erziehungsberechtigte und Notfallkontakt")
#zeile((1.4fr, 1fr), feld("eltern_name", "Name der/des Erziehungsberechtigten"), feld("eltern_telefon", "Während der Veranstaltung erreichbar unter"))
#zeile((1.4fr, 1fr), feld("notfall_name", "Weiterer Notfallkontakt", hinweis: "Name"), feld("notfall_telefon", "Telefon"))
#feld("hinweise", "Wichtige Hinweise für die Betreuer (z. B. Allergien, Medikamente, Essen)", zeilen: 3)

#abschnitt("4", "Einverständnis")
#kaestchen("teilnahme", [Mein Kind darf an der oben genannten Veranstaltung teilnehmen. Den Anweisungen der Betreuer ist Folge zu leisten.])
#v(0.3em)
#kaestchen("fahrt", [Mein Kind darf im privaten Auto von Betreuern oder anderen Eltern bzw. mit öffentlichen Verkehrsmitteln mitfahren.])
#v(0.3em)
#kaestchen("freizeit", [Mein Kind darf sich in Pausen in kleinen Gruppen ohne direkte Aufsicht im Turniergebäude und in der Nähe aufhalten.])
#v(0.3em)
#kaestchen("allein_heim", [Mein Kind darf nach der Veranstaltung allein nach Hause gehen bzw. fahren.])
#v(0.3em)
#kaestchen("arzt", [Im Notfall dürfen die Betreuer mein Kind ärztlich versorgen lassen, falls ich nicht rechtzeitig erreichbar bin.])
#v(0.3em)
#kaestchen("fotos", [Fotos von der Veranstaltung, auf denen mein Kind zu sehen ist, dürfen auf der Vereinswebsite und in Berichten
  veröffentlicht werden. Ergebnisse und Partien werden ohnehin vom Veranstalter veröffentlicht. *(freiwillig)*])

#unterschrift("unterschrift_eltern", wer: [Unterschrift Erziehungsberechtigte/r])
