/* Einladung zur Mitgliederversammlung – Felder + Typst-Quelltext für TypstVorlage (js/typst-vorlage.js).
   Aussehen: dokumente/vorlagen/einladung.typ */
window.EINLADUNG_MV = {
  dateien: { "vorlage/einladung.typ": "dokumente/vorlagen/einladung.typ", "vorlage/logo.png": "dokumente/vorlagen/logo.png" },
  dateiname: "Einladung Mitgliederversammlung.pdf",
  felder: [
    { k: "art", t: "Art der Versammlung", typ: "radio", optionen: ["ordentliche", "außerordentliche"], wert: "ordentliche" },
    { k: "ortdatum", t: "Ort und Datum des Schreibens", platz: "z. B. Kirchheim, 22.05.2027" },
    { k: "termin", t: "Termin der Versammlung", platz: "z. B. Freitag, 16. Juli 2027, um 18:30 Uhr", breit: 1 },
    { k: "ort", t: "Versammlungsort (jede Zeile wird eine Zeile im PDF)", typ: "textarea", zeilen: 2,
      wert: "Gymnasium Kirchheim, Heimstettner Str. 3, 85551 Kirchheim\nOberstufengebäude, Räume 081 & 082 (geöffnete Zwischenwand)" },
    { k: "top", t: "Tagesordnung (ein Punkt pro Zeile, Unterpunkte mit „- “)", typ: "textarea", zeilen: 10,
      wert: ["Begrüßung durch den 1. Vorsitzenden", "Feststellung der ordnungsgemäßen Einberufung und der Beschlussfähigkeit der Mitgliederversammlung",
        "Bericht der Vorstandsmitglieder", "Bericht des Kassenprüfers", "Aussprache mit dem aktuellen Vorstand", "Neuwahl des Vorstandes",
        "Verschiedenes", "Schlusswort des neu gewählten Vorstandes"].join("\n") },
    { k: "hinweis", t: "Zusätzlicher Hinweis (freiwillig)", typ: "textarea", zeilen: 2, platz: "z. B. Anträge bitte bis *1. Juli* schriftlich an den Vorstand" },
    { k: "anrede", t: "Anrede", wert: "Liebe Schachfreundinnen und Schachfreunde," , breit: 1 },
    { k: "gruss", t: "Unterschrift (Name)", wert: "Andreas Schwarz" },
    { k: "amt", t: "Amt", wert: "1. Vorsitzender" },
    { k: "tel", t: "Telefon (freiwillig)", wert: "0179/7533981" }
  ],
  quelle: function (d, typ) {
    var art = d.art === "außerordentliche" ? "außerordentlichen" : "ordentlichen";
    return [
      '#import "/vorlage/einladung.typ": einladung',
      "",
      "#einladung(",
      "  art: " + typ.text(art) + ",",
      "  ort-datum: " + typ.inhalt(d.ortdatum) + ",",
      "  termin: " + typ.inhalt(d.termin) + ",",
      "  ort: " + typ.zeilen(d.ort) + ",",
      "  tagesordnung: " + typ.punkte(d.top) + ",",
      "  hinweis: " + (String(d.hinweis || "").trim() ? typ.inhalt(d.hinweis.trim()) : "none") + ",",
      "  anrede: " + typ.inhalt(d.anrede) + ",",
      "  vorstand: (name: " + typ.text(d.gruss) + ", amt: " + typ.text(d.amt) + (String(d.tel || "").trim() ? ", tel: " + typ.text(d.tel) : "") + "),",
      '  logo: "logo.png",',
      ")",
      ""
    ].join("\n");
  }
};
