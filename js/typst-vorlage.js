/* SG AFK – Dokumente aus Typst-Vorlagen direkt im Browser setzen (typst.ts).
   Felder ausfüllen (Typst-Formatierung erlaubt) -> echte PDF-Vorschau -> herunterladen.
   Wer mehr will: "Typst-Quelltext bearbeiten" zeigt den ganzen Text.
   Nichts wird gespeichert oder verschickt, alles passiert im Browser.

   Benutzung:
     TypstVorlage.start(box, {
       pfad: "../",                                   // Weg zur Website-Wurzel
       dateien: { "vorlage/einladung.typ": "dokumente/vorlagen/einladung.typ", … },   // Ziel im Typst-Projekt : Datei auf der Website
       felder: [ { k, t, typ: "text"|"textarea"|"radio", optionen, wert, platz, zeilen, breit, hilfe } ],
       quelle: function (d, typ) { return "…main.typ…"; },   // typ.inhalt(text) = Text als Typst-Inhalt [ … ]
       dateiname: "Einladung.pdf"
     });
*/
(function () {
  "use strict";
  var TYPST_VERSION = "0.7.0";
  var TYPST_WASM = "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-web-compiler@" + TYPST_VERSION + "/pkg/typst_ts_web_compiler_bg.wasm";
  var RENDERER_WASM = "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-renderer@" + TYPST_VERSION + "/pkg/typst_ts_renderer_bg.wasm";
  var SCHRIFTEN = ["LibertinusSerif-Regular.otf", "LibertinusSerif-Bold.otf", "LibertinusSerif-Italic.otf", "LibertinusSerif-BoldItalic.otf"];

  var bereit = null;            // Promise: typst.ts geladen
  function laden(pfad) {
    if (bereit) return bereit;
    bereit = new Promise(function (ok, fehler) {
      if (window.$typst) return ok();
      var s = document.createElement("script");
      s.type = "module";                  // ES-Modul, setzt window.$typst und window.TypstSnippet
      s.src = pfad + "lib/typst/typst-all-in-one-lite.js";
      s.onload = function () { ok(); };
      s.onerror = function () { fehler(new Error("Typst konnte nicht geladen werden.")); };
      document.head.appendChild(s);
    }).then(function () {
      var T = window.TypstSnippet;
      window.$typst.setCompilerInitOptions({ getModule: function () { return TYPST_WASM; } });
      window.$typst.setRendererInitOptions({ getModule: function () { return RENDERER_WASM; } });
      window.$typst.use(T.disableDefaultFontAssets(),
        T.preloadFonts(SCHRIFTEN.map(function (f) { return new URL(pfad + "lib/typst/fonts/" + f, location.href).href; })));
    });
    return bereit;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  // Text aus einem Feld als Typst-Inhalt. Formatierung (*fett*, _kursiv_, - Liste) bleibt erhalten;
  // nur Zeichen, die sonst Code wären (#, eckige Klammern ohne Gegenstück), werden entschärft.
  function inhalt(text) {
    var t = String(text == null ? "" : text).replace(/\r/g, "");
    t = t.replace(/#/g, "\\#");
    t = t.replace(/(^|\n)(\s*(?:-\s+)?)(\d+)\.(\s)/g, "$1$2$3\\.$4");   // "1. Vorsitzender" ist Text, keine Nummerierung
    var auf = (t.match(/\[/g) || []).length, zu = (t.match(/\]/g) || []).length;
    if (auf !== zu) t = t.replace(/\[/g, "\\[").replace(/\]/g, "\\]");
    return "[" + t + "]";
  }
  function zeilen(text) {   // mehrere Zeilen -> Zeilenumbrüche im PDF
    return inhalt(String(text || "").split("\n").map(function (z) { return z.trim(); }).filter(Boolean).join(" \\\n"));
  }
  // "Punkt\n- Unterpunkt\nPunkt" -> ([Punkt\n- Unterpunkt], [Punkt])
  function punkte(text) {
    var liste = [];
    String(text || "").split("\n").forEach(function (z) {
      var r = z.replace(/\s+$/, "");
      if (!r.trim()) return;
      if (/^\s*[-•–]\s+/.test(r) && liste.length) liste[liste.length - 1] += "\n  - " + r.replace(/^\s*[-•–]\s+/, "");
      else liste.push(r.trim());
    });
    return "(" + liste.map(inhalt).join(", ") + (liste.length === 1 ? "," : "") + ")";
  }
  var TYP = { inhalt: inhalt, zeilen: zeilen, punkte: punkte, text: function (s) { return JSON.stringify(String(s || "")); } };

  function start(box, o) {
    var pfad = o.pfad || "";
    var d = {};
    o.felder.forEach(function (f) { d[f.k] = f.wert != null ? f.wert : ""; });
    var eigeneQuelle = null;      // gesetzt, sobald der Quelltext von Hand geändert wurde
    var nr = 0, timer = null, guteQuelle = null, vorlagen = null;

    box.innerHTML =
      '<div class="tv">' +
      '<div class="tv-links">' +
      '<div class="tv-felder">' + o.felder.map(feldHtml).join("") + "</div>" +
      '<p class="tv-hilfe">Formatieren wie in Typst: <code>*fett*</code> · <code>_kursiv_</code> · ' +
      'Unterpunkt: Zeile mit <code>- </code> beginnen · Zeilenumbruch: <code>\\</code></p>' +
      '<details class="tv-quelle"><summary>Typst-Quelltext bearbeiten</summary>' +
      '<p class="tv-hilfe">Hier ist alles erlaubt, was Typst kann. Sobald du hier etwas änderst, zählt der Quelltext – ' +
      'Änderungen in den Feldern oben überschreiben ihn wieder.</p>' +
      '<textarea class="tv-code" spellcheck="false" rows="18"></textarea></details>' +
      '<div class="tv-knoepfe"><button type="button" class="kt-btn" data-tv="pdf" disabled>PDF herunterladen</button>' +
      '<button type="button" class="kt-btn leise" data-tv="typ">.typ herunterladen</button></div>' +
      '<p class="tv-fehler" hidden></p>' +
      "</div>" +
      '<div class="tv-rechts"><p class="tv-status">Typst wird geladen …</p>' +
      '<div class="tv-vorschau" aria-label="Vorschau"></div></div>' +
      "</div>";

    var code = box.querySelector(".tv-code"), fehlerBox = box.querySelector(".tv-fehler"),
      status = box.querySelector(".tv-status"), rahmen = box.querySelector(".tv-vorschau"),
      knopfPdf = box.querySelector('[data-tv="pdf"]');

    function feldHtml(f) {
      var id = "tv-" + f.k, kopf = '<label class="tv-titel" for="' + id + '">' + esc(f.t) + "</label>";
      var hilfe = f.hilfe ? '<span class="tv-feldhilfe">' + esc(f.hilfe) + "</span>" : "";
      if (f.typ === "radio") {
        return '<div class="tv-feld' + (f.breit ? " breit" : "") + '"><span class="tv-titel">' + esc(f.t) + "</span>" +
          f.optionen.map(function (op) {
            return '<label class="tv-radio"><input type="radio" name="' + id + '" data-k="' + f.k + '" value="' + esc(op) + '"' +
              (op === d[f.k] ? " checked" : "") + "> " + esc(op) + "</label>";
          }).join("") + hilfe + "</div>";
      }
      var feld = f.typ === "textarea"
        ? '<textarea id="' + id + '" data-k="' + f.k + '" rows="' + (f.zeilen || 3) + '" placeholder="' + esc(f.platz || "") + '">' + esc(d[f.k]) + "</textarea>"
        : '<input id="' + id + '" data-k="' + f.k + '" value="' + esc(d[f.k]) + '" placeholder="' + esc(f.platz || "") + '">';
      return '<div class="tv-feld' + (f.breit || f.typ === "textarea" ? " breit" : "") + '">' + kopf + feld + hilfe + "</div>";
    }

    function quelleAusFeldern() { return o.quelle(d, TYP); }

    function setzen() {
      var meins = ++nr, src = eigeneQuelle != null ? eigeneQuelle : quelleAusFeldern();
      if (eigeneQuelle == null) code.value = src;
      status.textContent = "Wird gesetzt …";
      laden(pfad).then(function () {
        if (!vorlagen) {          // Vorlagen nur einmal holen, aber vor jedem Setzen neu einspielen
          vorlagen = Promise.all(Object.keys(o.dateien).map(function (ziel) {
            return fetch(pfad + o.dateien[ziel]).then(function (r) {
              if (!r.ok) throw new Error("Vorlage fehlt: " + o.dateien[ziel]);
              return r.arrayBuffer();
            }).then(function (b) { return ["/" + ziel, new Uint8Array(b)]; });
          }));
        }
        return vorlagen;
      }).then(function (liste) {
        return Promise.all(liste.map(function (x) { return window.$typst.mapShadow(x[0], x[1]); }));
      }).then(function () {
        return window.$typst.svg({ mainContent: src });
      }).then(function (svg) {
        if (meins !== nr) return;
        if (!svg) throw new Error("Typst hat nichts erzeugt.");
        guteQuelle = src;
        rahmen.innerHTML = svg;
        fehlerBox.hidden = true;
        knopfPdf.disabled = false;
        status.textContent = "Vorschau";
      }).catch(function (e) {
        if (meins !== nr) return;
        fehlerBox.hidden = false;
        fehlerBox.textContent = "Typst meldet einen Fehler (die Vorschau zeigt den letzten guten Stand): " + fehlerText(e);
        status.textContent = "Fehler – siehe links";
      });
    }
    function spaeter() { clearTimeout(timer); timer = setTimeout(setzen, 450); }

    [].forEach.call(box.querySelectorAll("[data-k]"), function (el) {
      el.addEventListener(el.type === "radio" ? "change" : "input", function () {
        d[el.getAttribute("data-k")] = el.value;
        eigeneQuelle = null;
        spaeter();
      });
    });
    code.addEventListener("input", function () { eigeneQuelle = code.value; spaeter(); });
    knopfPdf.addEventListener("click", function () {
      if (!guteQuelle) return;
      knopfPdf.disabled = true;
      vorlagen.then(function (liste) {
        return Promise.all(liste.map(function (x) { return window.$typst.mapShadow(x[0], x[1]); }));
      }).then(function () { return window.$typst.pdf({ mainContent: guteQuelle }); }).then(function (pdf) {
        herunterladen(new Blob([pdf], { type: "application/pdf" }), o.dateiname || "Dokument.pdf");
      }).catch(function (e) { fehlerBox.hidden = false; fehlerBox.textContent = "PDF ging nicht: " + fehlerText(e); })
        .then(function () { knopfPdf.disabled = false; });
    });
    box.querySelector('[data-tv="typ"]').addEventListener("click", function () {
      herunterladen(new Blob([eigeneQuelle != null ? eigeneQuelle : quelleAusFeldern()], { type: "text/plain" }),
        (o.dateiname || "Dokument.pdf").replace(/\.pdf$/i, "") + ".typ");
    });
    setzen();
  }

  function fehlerText(e) {
    var s = String((e && (e.message || e)) || e);
    var m = s.match(/message:\s*"([^"]+)"/);
    return m ? m[1] : s.slice(0, 300);
  }
  function herunterladen(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  window.TypstVorlage = { start: start, laden: laden, typ: TYP };
})();
