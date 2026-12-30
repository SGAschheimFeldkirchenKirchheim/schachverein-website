/* SG AFK – Mitgliederbereich (Login, Mein Profil, Verwaltung)
   Backend: Apps Script (Mitglieder.gs). Eingebunden in templates/base.html:
     <script src="konto.js" data-skript="<Web-App-URL>" data-pfad="<nav_path>" defer></script>
   Angemeldet bleibt man über localStorage "afk-sitzung" (Token, nur als Hash auf dem Server). */
(function () {
  "use strict";
  var SCRIPT = document.currentScript;
  var SKRIPT = SCRIPT && SCRIPT.getAttribute("data-skript");
  var PFAD = (SCRIPT && SCRIPT.getAttribute("data-pfad")) || "";
  var VORTEILE = []; try { VORTEILE = JSON.parse((SCRIPT && SCRIPT.getAttribute("data-vorteile")) || "[]"); } catch (e) {}
  if (!SKRIPT) return;

  var KEY = "afk-sitzung", ICH_KEY = "afk-ich", GEB_KEY = "afk-geb2", ICH_MINUTEN = 5, GEB_STUNDEN = 12;
  var MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  // ---------- Grundlagen ----------
  function token() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function setzeToken(t) {
    try {
      if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY);
      document.documentElement.classList.toggle("ist-mitglied", !!t);     // "Nur für Mitglieder"-Vorhang (sperre.py)
      localStorage.removeItem(ICH_KEY); localStorage.removeItem(GEB_KEY);
      if (!t) Object.keys(localStorage).forEach(function (k) { if (k.indexOf("afk-c:") === 0 || k === "afk-foto") localStorage.removeItem(k); });   // gespeicherte Seiten beim Abmelden weg
    } catch (e) {}
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; }
  var ZEIT = /[?&]zeit\b/.test(location.search), ZEITEN = [];
  function zeitZeigen(typ, gesamt, server) {
    if (!ZEIT) return;
    ZEITEN.push(typ + " " + (gesamt / 1000).toFixed(1) + " s" + (server != null ? " (Server " + (server / 1000).toFixed(1) + " s)" : ""));
    var b = document.getElementById("kt-zeiten");
    if (!b) { b = document.createElement("div"); b.id = "kt-zeiten"; document.body.appendChild(b); }
    b.textContent = ZEITEN.join(" · ");
  }
  function api(typ, daten) {
    var t0 = Date.now();
    return apiRoh(typ, daten).then(function (a) { zeitZeigen(typ, Date.now() - t0, a && a.ms); return a; });
  }
  // Zuletzt geladener Stand im Browser: sofort anzeigen, dann frisch nachladen (fn wird bis zu 2× aufgerufen)
  function schnell(schluessel, laden, fn) {
    var k = "afk-c:" + schluessel, alt = null;
    try { var c = JSON.parse(localStorage.getItem(k) || "null"); if (c && c.t === token()) alt = c.d; } catch (e) {}
    if (alt) fn(alt, false);
    return laden().then(function (a) {
      if (a && a.ok) { try { localStorage.setItem(k, JSON.stringify({ t: token(), d: a })); } catch (e) {} }
      fn(a, true, alt);
    });
  }
  function apiRoh(typ, daten) {
    daten = daten || {};
    daten.typ = typ;
    if (token() && !daten.sitzung) daten.sitzung = token();
    return fetch(SKRIPT, { method: "POST", body: JSON.stringify(daten) })
      .then(function (r) { return r.json(); })
      .then(function (a) { if (a && a.abgemeldet && token()) abgelaufen(); return a; })
      .catch(function () { return { ok: false, fehler: "Keine Verbindung – bitte später nochmal" }; });
  }
  // Sitzung auf dem Server ungültig (abgelaufen, auf zu vielen Geräten angemeldet, Passwort geändert):
  // nicht mit alten, gespeicherten Daten weiterzeigen, sondern einmal sauber neu anmelden lassen.
  var ABGELAUFEN = false;
  function abgelaufen() {
    setzeToken(""); knopfZeigen(null);
    if (ABGELAUFEN) return;
    ABGELAUFEN = true;
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("afk-c:") === 0) localStorage.removeItem(k); }); } catch (e) {}
    setTimeout(function () { fenster("login"); }, 0);
  }
  function datumText(iso, mitJahr) {
    var p = String(iso || "").split("-");
    if (p.length !== 3) return "";
    return +p[2] + ". " + MONATE[+p[1] - 1] + (mitJahr === false ? "" : " " + p[0]);
  }
  function textHtml(text) {
    return String(text || "").trim().split(/\n\s*\n/).filter(Boolean).map(function (abs) {
      return "<p>" + esc(abs.trim()).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }
  function linksHtml(li, cc) {
    var t = [];
    if (li) t.push('Lichess: <a href="https://lichess.org/@/' + encodeURIComponent(li) + '" target="_blank" rel="noopener">' + esc(li) + "</a>");
    if (cc) t.push('Chess.com: <a href="https://www.chess.com/member/' + encodeURIComponent(cc) + '" target="_blank" rel="noopener">' + esc(cc) + "</a>");
    return t.length ? '<p class="sp-links-profil">' + t.join(" · ") + "</p>" : "";
  }

  // Eigene Daten (im Browser gemerkt: Seiten zeigen sofort den letzten Stand, im Hintergrund wird nachgeladen)
  var ICH_PROMISE = null;
  function ich(neu) {
    if (!token()) return Promise.resolve(null);
    if (ICH_PROMISE && !neu) return ICH_PROMISE;
    var frisch = api("m_ich").then(function (a) {
      if (!a.ok) { try { localStorage.removeItem(ICH_KEY); } catch (e) {} return null; }
      try { localStorage.setItem(ICH_KEY, JSON.stringify({ t: token(), zeit: Date.now(), d: a })); } catch (e) {}
      return a;
    });
    if (!neu) {
      // Sofort mit dem letzten Stand anzeigen (kein Warten); im Hintergrund wird nachgeladen,
      // der neue Stand gilt dann ab der nächsten Seite. Rechte prüft der Server ohnehin bei jeder Aktion.
      try {
        var c = JSON.parse(localStorage.getItem(ICH_KEY) || "null");
        if (c && c.t === token()) return (ICH_PROMISE = Promise.resolve(c.d));
      } catch (e) {}
    }
    ICH_PROMISE = frisch;
    return ICH_PROMISE;
  }

  // ---------- Kopfzeile: Personen-Knopf und Menü ----------
  var KNOPF = document.getElementById("konto-knopf");
  function knopfZeigen(a) {
    if (!KNOPF) return;
    KNOPF.hidden = false;
    KNOPF.classList.toggle("an", !!a);
    KNOPF.title = a ? "Angemeldet als " + a.ich.benutzer : "Anmelden";
    KNOPF.setAttribute("aria-label", KNOPF.title);
    var p = KNOPF.querySelector(".kt-zahl");
    if (p) p.remove();
    if (a && a.offen) KNOPF.appendChild(el('<span class="kt-zahl">' + a.offen + "</span>"));
  }
  function menueSchliessen() { var m = document.querySelector(".kt-menue"); if (m) m.remove(); }
  function menue(a) {
    if (document.querySelector(".kt-menue")) return menueSchliessen();
    var m = el('<div class="kt-menue" role="menu">' +
      '<div class="kt-menue-kopf">Angemeldet als <b>' + esc(a.ich.benutzer) + "</b></div>" +
      '<a href="' + PFAD + 'mein-profil.html">Profil bearbeiten</a>' +
      '<a href="' + PFAD + "spieler/" + esc(a.ich.slug) + '.html">Meine Spielerseite</a>' +
      '<a href="' + PFAD + 'unterlagen.html">Vereinsunterlagen</a>' +
      ((a.listen && a.listen.length) || a.ich.darf.listen || (a.umfragen && a.umfragen.length) || a.ich.darf.terminfinder ? '<div class="kt-menue-trenner"></div>' : "") +
      ((a.listen && a.listen.length) || a.ich.darf.listen ? '<a href="' + PFAD + 'listen.html">Listen' + (a.listen && a.listen.length ? ' <span class="kt-zahl innen leise">' + a.listen.length + "</span>" : "") + "</a>" : "") +
      ((a.umfragen && a.umfragen.length) || a.ich.darf.terminfinder ? '<a href="' + PFAD + 'umfrage.html">Umfragen' + (a.umfragen && a.umfragen.length ? ' <span class="kt-zahl innen leise">' + a.umfragen.length + "</span>" : "") + "</a>" : "") +
      '<div class="kt-menue-trenner"></div>' +
      (a.ich.darf.vorstand ? '<a href="' + PFAD + 'vorstand.html">Vorstands-Ordner</a>' : "") +
      (a.ich.darf.verwaltung || a.ich.darf.turniere || a.ich.darf.listen || a.ich.darf.terminfinder || a.ich.darf.termine || a.ich.darf.mitgliederdaten ? '<a href="' + PFAD + "verwaltung.html" +
        (!a.ich.darf.verwaltung ? (a.ich.darf.termine ? "#termine" : a.ich.darf.turniere ? "#turniere" : a.ich.darf.listen ? "#listen" : a.ich.darf.terminfinder ? "#terminfinder" : "#daten") : "") + '">' +
        "Verwaltung" + (a.offen ? ' <span class="kt-zahl innen">' + a.offen + "</span>" : "") + "</a>" : "") +
      '<button type="button" data-kt="abmelden">Abmelden</button></div>');
    KNOPF.parentNode.appendChild(m);
    m.querySelector("[data-kt=abmelden]").addEventListener("click", function () { abmelden(false); });
    setTimeout(function () {
      document.addEventListener("click", function weg(ev) {
        if (!m.contains(ev.target) && ev.target !== KNOPF) { menueSchliessen(); document.removeEventListener("click", weg); }
      });
    });
  }
  function abmelden(alle) {
    return api("m_abmelden", { alle: !!alle }).then(function () {
      setzeToken(""); location.href = PFAD + "index.html";
    });
  }
  if (KNOPF) {
    KNOPF.addEventListener("click", function () {
      ich().then(function (a) { if (a) menue(a); else fenster("login"); });
    });
  }

  // ---------- Fenster: Anmelden / Registrieren / Code ----------
  function fensterSchliessen() { var f = document.querySelector(".kt-hinter"); if (f) f.remove(); document.removeEventListener("keydown", escTaste); }
  function escTaste(ev) { if (ev.key === "Escape") fensterSchliessen(); }
  function fenster(art) {
    fensterSchliessen();
    var h = el('<div class="kt-hinter"><div class="kt-modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="kt-zu" aria-label="Schließen">×</button><div class="kt-inhalt"></div></div></div>');
    document.body.appendChild(h);
    h.addEventListener("mousedown", function (ev) { if (ev.target === h) fensterSchliessen(); });
    h.querySelector(".kt-zu").addEventListener("click", fensterSchliessen);
    document.addEventListener("keydown", escTaste);
    ansicht(art);
  }
  function tabs(an) {
    return '<div class="kt-tabs"><button type="button" data-ans="login"' + (an === "login" ? ' class="an"' : "") + ">Anmelden</button>" +
      '<button type="button" data-ans="reg"' + (an === "reg" ? ' class="an"' : "") + ">Registrieren</button></div>";
  }
  function vorteileHtml(zu) {
    if (!VORTEILE.length) return "";
    return '<details class="kt-vorteile"' + (zu ? "" : " open") + '><summary>Was bringt mir ein Konto?</summary><ul class="ms-vorteile">' +
      VORTEILE.map(function (v) { return "<li><b>" + esc(v[0]) + "</b> – " + esc(v[1]) + "</li>"; }).join("") +
      "</ul></details>";
  }
  function feld(name, label, typ, extra) {
    return '<div class="kt-feld"><label for="kt-' + name + '">' + label + '</label><input id="kt-' + name + '" name="' + name +
      '" type="' + (typ || "text") + '" ' + (extra || "") + "><small></small></div>";
  }
  function fehler(form, text) {
    var f = form.querySelector(".kt-fehler");
    f.textContent = text || ""; f.hidden = !text;
  }
  function laedt(form, an) {
    var b = form.querySelector("button[type=submit]");
    b.disabled = an; form.classList.toggle("laedt", an);
  }
  function ansicht(art) {
    var box = document.querySelector(".kt-inhalt");
    if (!box) return;
    if (art === "login") {
      box.innerHTML = tabs("login") + '<form class="kt-form" novalidate>' +
        (ABGELAUFEN ? '<div class="kt-info">Deine Anmeldung auf diesem Gerät ist abgelaufen – bitte kurz neu anmelden.</div>' : "") +
        feld("benutzer", "Benutzername", "text", 'autocomplete="username" autocapitalize="none" required') +
        feld("pw", "Passwort", "password", 'autocomplete="current-password" required') +
        '<p class="kt-fehler" hidden></p><button type="submit" class="kt-btn voll">Anmelden</button>' +
        '<p class="kt-klein">Passwort vergessen? Melde dich bei einem Admin – du bekommst einen Code.<br>' +
        '<button type="button" class="kt-link" data-ans="code">Code vom Admin einlösen</button></p>' +
        '<p class="kt-klein">Noch kein Konto? <button type="button" class="kt-link" data-ans="reg">Jetzt registrieren</button> – für alle Vereinsmitglieder.</p></form>';
      var f = box.querySelector("form");
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); fehler(f, ""); laedt(f, true);
        api("m_login", { benutzer: f.benutzer.value, pw: f.pw.value, sitzung: "-" }).then(function (a) {
          laedt(f, false);
          if (!a.ok) return fehler(f, a.fehler);
          angemeldet(a);
        });
      });
      setTimeout(function () { f.benutzer.focus(); });
    } else if (art === "reg") {
      box.innerHTML = tabs("reg") + vorteileHtml(true) + '<form class="kt-form" novalidate>' +
        '<div class="kt-info">Deine Angaben werden mit der Mitgliederliste abgeglichen. Danach bestätigt ein Admin die Registrierung.</div>' +
        '<div class="kt-zwei">' + feld("vorname", "Vorname", "text", 'autocomplete="given-name" required') +
        feld("nachname", "Nachname", "text", 'autocomplete="family-name" required') + "</div>" +
        feld("geb", "Geburtsdatum", "text", 'placeholder="TT.MM.JJJJ" inputmode="numeric" maxlength="10" autocomplete="bday" required') +
        feld("benutzer", "Benutzername", "text", 'autocomplete="username" autocapitalize="none" maxlength="20" required') +
        '<div class="kt-zwei">' + feld("pw", "Passwort", "password", 'autocomplete="new-password" minlength="8" required') +
        feld("pw2", "Wiederholen", "password", 'autocomplete="new-password" required') + "</div>" +
        '<label class="kt-check"><input type="checkbox" name="ok"> <span>Ich bin einverstanden, dass meine Angaben für den Mitgliederbereich gespeichert werden ' +
        '(<a href="' + PFAD + 'impressum.html#mitgliederbereich" target="_blank">Datenschutz</a>).</span></label>' +
        '<p class="kt-fehler" hidden></p><button type="submit" class="kt-btn voll">Registrierung beantragen</button></form>';
      var g = box.querySelector("form"), timer = null, letzte = "";
      function hinweis(name, text, gut) {
        var fd = g.querySelector("[name=" + name + "]").closest(".kt-feld");
        fd.classList.toggle("gut", gut === true); fd.classList.toggle("schlecht", gut === false);
        fd.querySelector("small").textContent = text || "";
      }
      g.benutzer.addEventListener("input", function () {
        var b = g.benutzer.value.trim().toLowerCase();
        clearTimeout(timer);
        if (!b) return hinweis("benutzer", "", null);
        if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(b)) return hinweis("benutzer", "3–20 Zeichen: Buchstaben, Ziffern, . _ -", false);
        hinweis("benutzer", "wird geprüft …", null);
        timer = setTimeout(function () {
          letzte = b;
          api("m_name_frei", { benutzer: b, sitzung: "-" }).then(function (a) {
            if (letzte !== b) return;
            if (!a.ok) return hinweis("benutzer", "", null);
            hinweis("benutzer", a.frei ? "Benutzername ist frei" : (a.grund || "„" + g.benutzer.value.trim() + "“ ist schon vergeben"), !!a.frei);
          });
        }, 400);
      });
      g.geb.addEventListener("input", function () {          // nur Ziffern tippen, Punkte kommen von selbst
        if (/^\d{1,2}\.\d{1,2}\.\d{0,4}$/.test(g.geb.value)) return;
        var z = g.geb.value.replace(/\D/g, "").slice(0, 8);
        g.geb.value = z.length > 4 ? z.slice(0, 2) + "." + z.slice(2, 4) + "." + z.slice(4) : z.length > 2 ? z.slice(0, 2) + "." + z.slice(2) : z;
      });
      g.geb.addEventListener("blur", function () {
        var m = g.geb.value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (!g.geb.value.trim()) return hinweis("geb", "", null);
        if (!m) return hinweis("geb", "Bitte als TT.MM.JJJJ", false);
        var h = new Date(), a = h.getFullYear() - m[3];
        if (h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[1])) a--;
        hinweis("geb", a < 16 ? "Unter 16: Wir schalten dein Konto frei, sobald deine Eltern zugestimmt haben (kurz Bescheid geben, z. B. beim Training oder an vorstand@sg-afk.de). Dein Profil bleibt bis 18 unsichtbar."
          : a < 18 ? "Unter 18: Jugend-Konto – du kannst alles lesen, dein Profil bleibt bis 18 unsichtbar." : "", null);
      });
      g.pw2.addEventListener("input", function () { hinweis("pw2", g.pw2.value && g.pw2.value !== g.pw.value ? "Passwörter sind verschieden" : "", g.pw2.value && g.pw2.value !== g.pw.value ? false : null); });
      g.addEventListener("submit", function (ev) {
        ev.preventDefault(); fehler(g, "");
        if (g.pw.value.length < 8) return fehler(g, "Passwort: mindestens 8 Zeichen");
        if (g.pw.value !== g.pw2.value) return fehler(g, "Die Passwörter sind verschieden");
        if (!g.ok.checked) return fehler(g, "Bitte der Datenspeicherung zustimmen");
        laedt(g, true);
        api("m_registrieren", { vorname: g.vorname.value, nachname: g.nachname.value, geburtsdatum: g.geb.value, benutzer: g.benutzer.value,
          pw: g.pw.value, einverstanden: true, sitzung: "-" }).then(function (a) {
          laedt(g, false);
          if (!a.ok) return fehler(g, a.fehler);
          var b = g.benutzer.value.trim();
          if (a.sofort) {
            box.innerHTML = '<div class="kt-fertig"><h2>Willkommen, Inhaber</h2><p>Dein Konto ist sofort aktiv.</p></div>';
            return setTimeout(function () { ansicht("login"); }, 1500);
          }
          box.innerHTML = '<div class="kt-fertig"><h2>Fast geschafft</h2><p>Deine Angaben passen zur Mitgliederliste. ' +
            (a.jugend === "u16" ? "Weil du unter 16 bist, brauchen wir noch das Okay deiner Eltern – sag einfach beim Training Bescheid " +
              "oder lass sie an vorstand@sg-afk.de schreiben. Danach schalten wir dein Konto frei.</p>"
              : "Ein Admin meldet sich kurz bei dir und schaltet dein Konto frei.</p>") +
            '<p class="kt-klein">Danach kannst du dich mit <b>' + esc(b) + '</b> anmelden.</p>' +
            '<button type="button" class="kt-btn leise" data-kt="zu">Schließen</button></div>';
          box.querySelector("[data-kt=zu]").addEventListener("click", fensterSchliessen);
        });
      });
      setTimeout(function () { g.vorname.focus(); });
    } else if (art === "code") {
      box.innerHTML = '<h2 class="kt-titel">Neues Passwort</h2><form class="kt-form" novalidate>' +
        '<p class="kt-klein links">Den Code bekommst du von einem Admin. Er gilt 7 Tage.</p>' +
        feld("benutzer", "Benutzername", "text", 'autocapitalize="none" required') +
        feld("code", "Code", "text", 'autocapitalize="characters" autocomplete="one-time-code" required') +
        feld("neu", "Neues Passwort", "password", 'autocomplete="new-password" minlength="8" required') +
        '<p class="kt-fehler" hidden></p><button type="submit" class="kt-btn voll">Passwort setzen und anmelden</button>' +
        '<p class="kt-klein"><button type="button" class="kt-link" data-ans="login">Zurück zum Anmelden</button></p></form>';
      var c = box.querySelector("form");
      c.addEventListener("submit", function (ev) {
        ev.preventDefault(); fehler(c, ""); laedt(c, true);
        api("m_code", { benutzer: c.benutzer.value, code: c.code.value, neu: c.neu.value, sitzung: "-" }).then(function (a) {
          laedt(c, false);
          if (!a.ok) return fehler(c, a.fehler);
          angemeldet(a);
        });
      });
    }
    [].forEach.call(box.querySelectorAll("[data-ans]"), function (b) {
      b.addEventListener("click", function () { ansicht(b.getAttribute("data-ans")); });
    });
  }
  function angemeldet(a) {
    setzeToken(a.sitzung);
    ICH_PROMISE = null;
    fensterSchliessen();
    location.reload();
  }

  // ---------- Seite "Mein Profil" ----------
  function bildVerkleinern(datei) {
    var MAX = 1000;
    function zeichnen(quelle, w, h) {
      var s = Math.min(1, MAX / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.round(w * s); c.height = Math.round(h * s);
      c.getContext("2d").drawImage(quelle, 0, 0, c.width, c.height);
      return { url: c.toDataURL("image/jpeg", 0.86), breite: w };
    }
    if (window.createImageBitmap) {
      return createImageBitmap(datei, { imageOrientation: "from-image" }).then(function (b) { return zeichnen(b, b.width, b.height); });
    }
    return new Promise(function (ok, nein) {
      var img = new Image();
      img.onload = function () { ok(zeichnen(img, img.naturalWidth, img.naturalHeight)); };
      img.onerror = nein;
      img.src = URL.createObjectURL(datei);
    });
  }
  function meldung(box, text, art) {
    var m = box.querySelector(".kt-meldung");
    if (!m) { m = el('<p class="kt-meldung"></p>'); box.insertBefore(m, box.firstChild); }
    m.className = "kt-meldung " + (art || "");
    m.textContent = text; m.hidden = !text;
    if (text) m.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function bitteAnmelden(box, text) {
    box.innerHTML = '<div class="kt-karte kt-leer"><p>' + text + '</p><button type="button" class="kt-btn">Anmelden</button></div>';
    box.querySelector("button").addEventListener("click", function () { fenster("login"); });
  }
  function seiteProfil(box) {
    if (!token()) return bitteAnmelden(box, "Melde dich an, um dein Profil zu bearbeiten.");
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    var GETIPPT = false, GEZEICHNET = false, FOTO = "";
    // Sofort mit dem gespeicherten Stand zeichnen, dann frisch (ohne Foto) – außer man tippt schon.
    // Das Foto kommt aus dem Browser-Speicher, sonst von der Website-Kopie, nur zuletzt aus Drive (langsam).
    ich().then(function (c) { if (c && c.profil && !GEZEICHNET) malen(c); });
    api("m_ich").then(function (a) {
      if (!a.ok) return bitteAnmelden(box, a.fehler || "Bitte neu anmelden.");
      if (!(GEZEICHNET && GETIPPT)) malen(a);
    });
    function fotoZeigen(src) {
      FOTO = src;
      var r = box.querySelector(".kt-foto-rahmen");
      if (r) r.innerHTML = src ? '<img class="kt-foto" alt="" src="' + src + '">' : '<div class="kt-foto leer">Noch kein Foto</div>';
    }
    function fotoMerken(v, daten) { try { if (daten.length < 1500000) localStorage.setItem("afk-foto", JSON.stringify({ t: token(), v: v, d: daten })); } catch (e) {} }
    function fotoLaden(a) {
      var v = a.profil.fotoV, slug = a.ich.slug;
      if (!v) return fotoZeigen("");
      try { var c = JSON.parse(localStorage.getItem("afk-foto") || "null"); if (c && c.t === token() && c.v === v) return fotoZeigen(c.d); } catch (e) {}
      fetch(PFAD + "spieler/konten.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).catch(function () { return []; }).then(function (liste) {
        var oef = (liste || []).filter(function (p) { return p.slug === slug && p.foto === v; })[0];
        if (oef) return fotoZeigen(PFAD + "spieler/fotos_konto/" + slug + ".jpg?v=" + v);
        api("m_ich", { mitFoto: true }).then(function (x) {          // ganz neu hochgeladen oder nicht öffentlich
          if (x.ok && x.profil.foto) { fotoMerken(v, x.profil.foto); fotoZeigen(x.profil.foto); }
        });
      });
    }
    var NL_KARTE = null, FOTO_V = null;
    var D_NAME = { "E-Mail": "E-Mail-Adresse", Telefon: "Telefonnummer", Adresse: "Anschrift", IBAN: "Bankverbindung (für den Beitrag)" };
    function datenKarte(D) {
      if (!D || !D.fehlt || !D.fehlt.length) return "";
      var offen = D.fehlt.filter(function (f) { return !D.gemeldet[f]; }), formular = offen.filter(function (f) { return D.meldbar.indexOf(f) >= 0; });
      var gem = D.fehlt.filter(function (f) { return D.gemeldet[f]; });
      if (!offen.length) return '<div class="kt-info">Danke – deine Angaben (' + esc(gem.map(function (f) { return D_NAME[f] || f; }).join(", ")) + ") sind angekommen und werden demnächst eingetragen.</div>";
      return '<div class="kt-karte kt-daten"><h2>Bei dir fehlen noch Angaben</h2>' +
        '<p class="kt-klein links" style="margin-top:0">In unserer Mitgliederverwaltung fehlt: <b>' + esc(offen.map(function (f) { return D_NAME[f] || f; }).join(", ")) + "</b>. " +
        "Trag es hier ein – das geht direkt an den Verein und wird von Hand übernommen. Auf der Website wird davon nichts öffentlich angezeigt.</p>" +
        (formular.length ? '<form class="kt-daten-form" novalidate>' +
          (formular.indexOf("E-Mail") >= 0 ? feld("d_mail", "E-Mail", "email", 'autocomplete="email"') : "") +
          (formular.indexOf("Telefon") >= 0 ? feld("d_tel", "Telefon", "tel", 'autocomplete="tel" placeholder="z. B. 0171 1234567"') : "") +
          (formular.indexOf("Adresse") >= 0 ? feld("d_str", "Straße und Hausnummer", "text", 'autocomplete="street-address"') +
            '<div class="kt-zwei">' + feld("d_plz", "PLZ", "text", 'inputmode="numeric" maxlength="5" autocomplete="postal-code"') + feld("d_ort", "Ort", "text", 'autocomplete="address-level2"') + "</div>" : "") +
          '<button type="submit" class="kt-btn">An den Verein schicken</button></form>' : "") +
        (offen.indexOf("IBAN") >= 0 ? '<p class="kt-klein links">Bankverbindung: bitte <b>nicht</b> über die Website, sondern mit dem <a href="' + PFAD + 'mitgliederantrag.pdf">Mitgliedsantrag (SEPA-Mandat)</a> oder per Mail an <a href="mailto:kasse@sg-afk.de">kasse@sg-afk.de</a>.</p>' : "") +
        (gem.length ? '<p class="kt-klein links">Schon gemeldet, wird demnächst eingetragen: ' + esc(gem.map(function (f) { return D_NAME[f] || f; }).join(", ")) + ".</p>" : "") +
        "</div>";
    }
    function datenFormular() {
      var f = box.querySelector(".kt-daten-form");
      if (!f) return;
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var w = function (n) { var x = f.querySelector('[name="' + n + '"]'); return x ? x.value.trim() : ""; };
        var d = {};
        if (w("d_mail")) d["E-Mail"] = w("d_mail");
        if (w("d_tel")) d.Telefon = w("d_tel");
        if (w("d_str") || w("d_plz") || w("d_ort")) d.Adresse = { str: w("d_str"), plz: w("d_plz"), ort: w("d_ort") };
        var k = f.querySelector("button"); k.disabled = true;
        api("m_daten_melden", { daten: d }).then(function (r) {
          k.disabled = false;
          var karte = box.querySelector(".kt-daten");
          meldung(karte, r.ok ? r.meldung : r.fehler, r.ok ? "gut" : "schlecht");
          if (r.ok) { try { localStorage.removeItem(ICH_KEY); } catch (e) {} f.remove(); }
        });
      });
    }
    function malen(a) {
      GEZEICHNET = true;
      var i = a.ich, p = a.profil, jahr = i.jahr, gbDatum = datumText(i.geburtstag);
      var stufe = { inhaber: "Inhaber", admin: "Admin", mitglied: "Mitglied" }[i.stufe];
      function radio(wert, titel, text) {
        return '<label class="kt-radio"><input type="radio" name="gb" value="' + wert + '"' + (p.gb === wert ? " checked" : "") + "><span><b>" + titel + "</b><small>" + text + "</small></span></label>";
      }
      box.innerHTML =
        '<p class="kt-unter">Angemeldet als <b>' + esc(i.benutzer) + '</b> <span class="kt-tag ' + i.stufe + '">' + stufe + "</span> · " +
        'Änderungen siehst du sofort, alle anderen nach ca. 30 Minuten. <a href="' + PFAD + "spieler/" + esc(i.slug) + '.html">Meine Seite ansehen →</a></p>' +
        datenKarte(a.daten) +
        (i.jugend ? '<div class="kt-info">Jugend-Konto: Du kannst alles lesen. Dein Profil (Foto, Text, Links) erscheint erst ab 18 auf der Website – bis dahin siehst nur du es hier.</div>' : "") +
        '<div class="kt-raster"><form class="kt-haupt" novalidate>' +
        '<div class="kt-karte"><h2>Über mich</h2><div class="kt-feld"><textarea name="text" maxlength="600" rows="6">' + esc(p.text) + "</textarea>" +
        '<small><span class="kt-zaehler"></span> · Leerzeile = neuer Absatz, Links werden klickbar.</small></div>' +
        '<div class="kt-zwei">' + feld("lichess", "Lichess", "text", 'placeholder="Benutzername oder Link" value="' + esc(p.lichess) + '"') +
        feld("chesscom", "Chess.com", "text", 'placeholder="Benutzername oder Link" value="' + esc(p.chesscom) + '"') + "</div></div>" +
        '<div class="kt-karte"><h2>Geburtstag</h2>' +
        radio("jahr", "Nur Jahrgang zeigen", "Alle sehen „Jahrgang " + esc(jahr) + "“. Standard.") +
        radio("oeffentlich", "Geburtstag öffentlich", "Alle sehen „" + esc(gbDatum) + "“, auch auf der Startseite bei „Geburtstage diese Woche“.") +
        radio("nichts", "Nichts zeigen", "Weder Jahrgang noch Geburtstag.") +
        '<p class="kt-klein links">Admins sehen deinen Geburtstag immer – zum Gratulieren.</p></div>' +
        '<div class="kt-karte"><h2>AFK on Tour</h2><label class="kt-check"><input type="checkbox" name="tour"' + (p.tour ? " checked" : "") + '> ' +
        "<span>Meine Turnierreisen (Orte, Abzeichen) auf meinem Profil zeigen – falls ich bei AFK on Tour eingetragen bin.</span></label></div>" +
        '<button type="submit" class="kt-btn">Speichern</button></form>' +
        '<div class="kt-seite-rechts"><div class="kt-karte"><h2>Foto</h2><div class="kt-foto-rahmen">' +
        (FOTO ? '<img class="kt-foto" alt="" src="' + FOTO + '">' : '<div class="kt-foto leer">' + (p.fotoV ? "Lädt …" : "Noch kein Foto") + "</div>") + "</div>" +
        '<div class="kt-zeile"><label class="kt-btn leise">Neues Foto<input type="file" accept="image/*" hidden></label>' +
        (p.fotoV || FOTO ? '<button type="button" class="kt-btn rot" data-kt="foto-weg">Entfernen</button>' : "") + "</div>" +
        '<p class="kt-klein links">Hochformat oder quadratisch, mindestens 800 px breit.</p></div>' +
        '<div class="kt-karte"><h2>Konto</h2><div class="kt-stapel">' +
        '<button type="button" class="kt-btn leise" data-kt="pw">Passwort ändern</button>' +
        '<button type="button" class="kt-btn leise" data-kt="ab">Abmelden</button>' +
        '<button type="button" class="kt-btn leise" data-kt="ab-alle">Auf allen Geräten abmelden</button>' +
        (i.stufe === "inhaber" ? "" : '<button type="button" class="kt-btn rot" data-kt="del">Konto löschen</button>') +
        '</div><div class="kt-unterform"></div></div></div></div>' +
        '<div class="kt-karte mb-box" hidden></div>' +
        '<div class="kt-karte nl-box" id="benachrichtigungen"></div>';
      meineDaten().then(function (M) { meineBerichteKarte(box.querySelector(".mb-box"), a, M); });
      if (NL_KARTE) box.querySelector(".nl-box").replaceWith(NL_KARTE);      // Mail-Kasten nur einmal laden
      else nlKarte(NL_KARTE = box.querySelector(".nl-box"));
      if (FOTO_V !== (p.fotoV || 0)) { FOTO_V = p.fotoV || 0; FOTO = ""; fotoLaden(a); }
      datenFormular();
      var f = box.querySelector(".kt-haupt"), z = box.querySelector(".kt-zaehler");
      function zaehlen() { z.textContent = f.text.value.length + " / 600 Zeichen"; }
      f.text.addEventListener("input", zaehlen); zaehlen();
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var b = f.querySelector("button[type=submit]"); b.disabled = true;
        api("m_profil", { text: f.text.value, lichess: f.lichess.value, chesscom: f.chesscom.value,
          gb: (f.querySelector("[name=gb]:checked") || {}).value, tour: f.tour.checked }).then(function (r) {
          b.disabled = false;
          if (!r.ok) return meldung(box, r.fehler, "schlecht");
          try { localStorage.removeItem(ICH_KEY); localStorage.removeItem(GEB_KEY); } catch (e) {}
          meldung(box, "Gespeichert. Auf deiner Seite siehst du es sofort, alle anderen nach ca. 30 Minuten.", "gut");
        });
      });
      var datei = box.querySelector("input[type=file]");
      datei.addEventListener("change", function () {
        if (!datei.files[0]) return;
        meldung(box, "Foto wird hochgeladen …", "");
        bildVerkleinern(datei.files[0]).then(function (b) {
          return api("m_foto", { bild: b.url }).then(function (r) {
            if (!r.ok) return meldung(box, r.fehler, "schlecht");
            meldung(box, b.breite < 800 ? "Foto gespeichert – es ist nur " + b.breite + " px breit und wirkt auf der Seite eventuell unscharf. Ein größeres Foto wäre besser."
              : "Foto gespeichert.", b.breite < 800 ? "warn" : "gut");
            fotoMerken(r.v || 0, b.url); fotoZeigen(b.url); FOTO_V = r.v || 0;
            try { localStorage.removeItem(ICH_KEY); } catch (e) {}
          });
        }).catch(function () { meldung(box, "Das Bild konnte nicht gelesen werden.", "schlecht"); });
      });
      function klick(name, fn) { var k = box.querySelector("[data-kt=" + name + "]"); if (k) k.addEventListener("click", fn); }
      klick("foto-weg", function () {
        if (!confirm("Foto wirklich entfernen?")) return;
        api("m_foto", { loeschen: true }).then(function (r) {
          if (!r.ok) return meldung(box, r.fehler, "schlecht");
          fotoZeigen(""); FOTO_V = 0;
          try { localStorage.removeItem("afk-foto"); localStorage.removeItem(ICH_KEY); } catch (e) {}
          var weg = box.querySelector("[data-kt=foto-weg]"); if (weg) weg.remove();
          meldung(box, "Foto entfernt.", "gut");
        });
      });
      var unter = box.querySelector(".kt-unterform");
      klick("pw", function () {
        unter.innerHTML = '<form class="kt-form" novalidate>' + feld("alt", "Altes Passwort", "password", 'autocomplete="current-password"') +
          feld("neu", "Neues Passwort", "password", 'autocomplete="new-password"') +
          '<p class="kt-fehler" hidden></p><button type="submit" class="kt-btn voll">Ändern</button></form>';
        var g = unter.querySelector("form");
        g.addEventListener("submit", function (ev) {
          ev.preventDefault(); laedt(g, true);
          api("m_pw", { alt: g.alt.value, neu: g.neu.value }).then(function (r) {
            laedt(g, false);
            if (!r.ok) return fehler(g, r.fehler);
            setzeToken(r.sitzung); unter.innerHTML = "";
            meldung(box, "Passwort geändert. Andere Geräte sind jetzt abgemeldet.", "gut");
          });
        });
      });
      klick("ab", function () { abmelden(false); });
      klick("ab-alle", function () { if (confirm("Auf allen Geräten abmelden?")) abmelden(true); });
      klick("del", function () {
        unter.innerHTML = '<form class="kt-form" novalidate><p class="kt-klein links">Dein Konto und deine Profilangaben werden gelöscht. ' +
          "Deine Spielerseite bleibt mit den Standardangaben.</p>" + feld("pw", "Passwort zur Bestätigung", "password") +
          '<p class="kt-fehler" hidden></p><button type="submit" class="kt-btn rot voll">Endgültig löschen</button></form>';
        var g = unter.querySelector("form");
        g.addEventListener("submit", function (ev) {
          ev.preventDefault(); laedt(g, true);
          api("m_loeschen", { pw: g.pw.value }).then(function (r) {
            laedt(g, false);
            if (!r.ok) return fehler(g, r.fehler);
            setzeToken(""); location.href = PFAD + "index.html";
          });
        });
      });
    }
    box.addEventListener("input", function () { GETIPPT = true; });
    box.addEventListener("change", function () { GETIPPT = true; });
  }

  // ---------- Seite "Verwaltung" ----------
  function zeitText(ms) {
    if (!ms) return "noch nie";
    var t = (Date.now() - ms) / 1000;
    if (t < 3600) return "gerade eben";
    if (t < 86400) return "heute";
    var d = Math.round(t / 86400);
    return d === 1 ? "gestern" : d < 14 ? "vor " + d + " Tagen" : d < 60 ? "vor " + Math.round(d / 7) + " Wochen" : "vor " + Math.round(d / 30) + " Monaten";
  }
  var RECHT_NAME = { terminfinder: "umfragen", vorstand: "vorstands-ordner" };   // Anzeige-Name eines Rechts (intern bleibt der Schlüssel)
  function seiteVerwaltung(box) {
    if (!token()) return bitteAnmelden(box, "Die Verwaltung ist nur für Admins.");
    var reiter = (location.hash || "#start").slice(1), NUTZER = null, BERICHTE = null, TURNIERE = null, NUR_TURNIERE = false, LISTEN = null, UMF = null, MAILS = null, RAENGE = null, TERMINE = null, MDATEN = null, NU_SUCHE = "", NU_FILTER = "alle", DARF_DATEN = false, DARF_TERMINE = false, TOUR = null, TOUR_WAHL = "", TOUR_EDIT = -1;
    function holen() {      // eine Sammelanfrage; älteres Apps Script ohne m_verwaltung: wie früher 5 Anfragen
      return api("m_verwaltung").then(function (v) {
        if (v.ok || v.fehler !== "Unbekannte Anfrage") return v;
        return Promise.all([api("m_admin_liste"), api("b_liste"), api("m_turniere"), api("l_admin_liste"), api("u_admin_liste")])
          .then(function (r) { return { ok: true, teile: r }; });
      });
    }
    function laden() {
      return schnell("verw", holen, function (v, frisch) {
        if (!v.ok) return frisch ? bitteAnmelden(box, v.fehler || "Kein Zugriff.") : null;
        var r = v.teile;
        // "Unbekannte Anfrage" = Apps Script noch ohne diese Funktion (keine neue Version bereitgestellt)
        TURNIERE = r[2].ok ? r[2] : { offen: [], rueckfrage: [], angenommen: [], alt: r[2].fehler === "Unbekannte Anfrage", kein: true };
        LISTEN = r[3].ok ? r[3] : { listen: [], alt: r[3].fehler === "Unbekannte Anfrage", kein: !r[0].ok };
        UMF = r[4].ok ? r[4] : { umfragen: [], nutzer: [], alt: r[4].fehler === "Unbekannte Anfrage", kein: !r[0].ok };
        NUR_TURNIERE = !r[0].ok;                        // kein Admin: nur die Reiter seiner Rechte (turniere, listen, terminfinder, termine)
        DARF_TERMINE = !!(r[5] && r[5].ok);
        if (NUR_TURNIERE && !r[2].ok && !r[3].ok && !r[4].ok && !DARF_TERMINE && !DARF_DATEN) return bitteAnmelden(box, r[0].fehler || "Kein Zugriff.");
        NUTZER = r[0].ok ? r[0] : { nutzer: [], rechte: [], ich: "", inhaber: false };
        if (NUR_TURNIERE && ["turniere", "listen", "terminfinder", "termine", "daten"].indexOf(reiter) < 0) reiter = DARF_TERMINE ? "termine" : r[2].ok ? "turniere" : r[3].ok ? "listen" : r[4].ok ? "terminfinder" : "daten";
        BERICHTE = r[1].ok ? r[1] : { offen: [], online: [] };
        // frische Daten, während jemand gerade tippt: übernehmen, aber nicht neu zeichnen (Eingaben bleiben)
        var a = document.activeElement;
        if (frisch && a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        zeichnen();
      });
    }
    function tourLaden() {
      TOUR = "laedt"; zeichnen();
      api("m_tour_daten").then(function (r) { TOUR = r.ok ? r : { fehlerText: r.fehler || "Nicht geladen" }; zeichnen(); });
    }
    function tourHtml() {
      if (!TOUR) return '<button type="button" class="kt-btn leise" data-tour="laden">Einträge anzeigen</button>';
      if (TOUR === "laedt") return '<p class="kt-klein links">Lädt …</p>';
      if (TOUR.fehlerText) return '<p class="kt-warn">' + esc(TOUR.fehlerText) + "</p>";
      var PR = {}, prSp = {};
      ((TOUR.pruefung || {}).eintraege || []).forEach(function (e) {
        var k = e.key; PR[[k.spieler, k.turnier, k.von, k.link, k.stadt].join("|")] = e.meldungen;
        var z = prSp[k.spieler] || (prSp[k.spieler] = { rot: 0, gelb: 0 });
        e.meldungen.forEach(function (m) { z[m.stufe === "rot" ? "rot" : "gelb"]++; });
      });
      function prVon(b) { return PR[[b.spieler, b.turnier || "", b.von || "", b.link || "", b.stadt || ""].join("|")] || []; }
      function zahlText(z) { return z ? [z.rot ? z.rot + (z.rot === 1 ? " Fehler" : " Fehler") : "", z.gelb ? z.gelb + (z.gelb === 1 ? " Hinweis" : " Hinweise") : ""].filter(Boolean).join(", ") : ""; }
      var sp = TOUR.spieler || {}, ids = Object.keys(sp).sort(function (x, y) { return (sp[x].name || x).localeCompare(sp[y].name || y, "de"); });
      var anzahl = function (sid) { return TOUR.besuche.filter(function (b) { return b.spieler === sid; }).length; };
      var mitMeldung = ids.filter(function (sid) { return prSp[sid]; }).sort(function (x, y) { return prSp[y].rot - prSp[x].rot || prSp[y].gelb - prSp[x].gelb; });
      var h = '<div class="kt-karte"><b>Prüfliste</b> <span class="kt-grau">' + (TOUR.pruefung && TOUR.pruefung.stand ? "Stand " + esc(TOUR.pruefung.stand) : "noch nicht erstellt (kommt mit dem nächsten Build)") + "</span>" +
        (mitMeldung.length ? '<div class="kt-pruef-sp">' + mitMeldung.map(function (sid) {
          return '<button type="button" class="kt-mini' + (prSp[sid].rot ? " rot" : "") + '" data-tour-sp="' + esc(sid) + '">' + esc(sp[sid].name || sid) + " · " + zahlText(prSp[sid]) + "</button>";
        }).join("") + "</div>" : '<p class="kt-gut" style="margin:.5rem 0 0">Alles in Ordnung.</p>') + "</div>";
      h += '<div class="kt-feld" style="max-width:24rem"><label>Spieler</label><select data-tour="wahl"><option value="">– wählen –</option>' +
        ids.map(function (sid) { return '<option value="' + esc(sid) + '"' + (sid === TOUR_WAHL ? " selected" : "") + ">" + esc(sp[sid].name || sid) + " (" + anzahl(sid) + ")" + (prSp[sid] ? " – " + zahlText(prSp[sid]) : "") + "</option>"; }).join("") + "</select></div>";
      if (TOUR_WAHL && sp[TOUR_WAHL]) {
        var liste = TOUR.besuche.map(function (b, i) { return { b: b, i: i }; }).filter(function (x) { return x.b.spieler === TOUR_WAHL; })
          .sort(function (x, y) { return String(y.b.von || "").localeCompare(String(x.b.von || "")); });
        h += liste.map(function (x) {
          var b = x.b, wann = String(b.von || "").length >= 7 ? b.von.slice(5, 7) + "." + b.von.slice(0, 4) : esc(b.von || "");
          var titel = b.link ? '<a href="' + esc(b.link) + '" target="_blank" rel="noopener">' + esc(b.turnier || "chess-results") + "</a>" : esc(b.turnier || "–");
          var karte = '<div class="kt-karte kt-antrag" data-ti="' + x.i + '"><div><b>' + esc(b.stadt || "?") + "</b>" + (b.land ? ' <span class="kt-grau">' + esc(b.land) + "</span>" : "") +
            (b.ausgeblendet ? ' <span class="kt-tag aus">ausgeblendet</span>' : "") + '<br><span class="kt-grau">' + titel + " · " + wann + (b.bedenkzeit ? " · " + esc(b.bedenkzeit) : "") + "</span></div><div>" +
            prVon(b).map(function (m) {
              return '<div class="' + (m.stufe === "rot" ? "kt-warn" : "kt-hinweis") + '">' + esc(m.text) +
                ' <button type="button" class="kt-link" data-ta="ok" data-code="' + esc(m.code) + '" data-text="' + esc(m.text) + '">Passt so</button></div>';
            }).join("") + "</div>" +
            '<div class="kt-zeile"><button type="button" class="kt-mini" data-ta="bearbeiten">Bearbeiten</button>' +
            '<button type="button" class="kt-mini" data-ta="' + (b.ausgeblendet ? "einblenden" : "ausblenden") + '">' + (b.ausgeblendet ? "Einblenden" : "Ausblenden") + "</button>" +
            '<button type="button" class="kt-mini rot" data-ta="loeschen">Löschen</button></div></div>';
          if (TOUR_EDIT === x.i) {
            karte += '<form class="kt-karte kt-form" data-tform="' + x.i + '" novalidate>' +
              feld("turnier", "Turnier", "text", 'value="' + esc(b.turnier || "") + '"') +
              feld("link", "chess-results-Link", "url", 'value="' + esc(b.link || "") + '"') +
              '<label class="kt-check"><input type="checkbox" name="cr_holen"> <span>Name und Datum neu von chess-results holen</span></label>' +
              feld("ort", "Ort", "text", 'value="' + esc([b.stadt, b.land].filter(Boolean).join(", ")) + '" placeholder="z. B. Berlin, Deutschland"') +
              feld("datum", "Datum (JJJJ-MM)", "text", 'value="' + esc(String(b.von || "").slice(0, 7)) + '"') +
              '<div class="kt-feld"><label>Bedenkzeit</label><select name="bedenkzeit">' + ["klassisch", "schnell", "blitz"].map(function (z) {
                return '<option value="' + z + '"' + (b.bedenkzeit === z ? " selected" : "") + ">" + z + "</option>"; }).join("") + "</select></div>" +
              feld("ausnahme", "Ausnahme (Begründung, z. B. Deutsche Hochschulmeisterschaft – leer = keine)", "text", 'value="' + esc(b.ausnahme === "ja" ? "ja" : b.ausnahme || "") + '"') +
              '<p class="kt-fehler" hidden></p><div class="kt-zeile"><button type="submit" class="kt-btn gruen">Speichern</button>' +
              '<button type="button" class="kt-btn leise" data-ta="abbrechen">Abbrechen</button></div></form>';
          }
          return karte;
        }).join("") || '<p class="kt-klein links">Keine Einträge.</p>';
        h += '<p style="margin-top:1rem"><button type="button" class="kt-mini rot" data-ta="profil_loeschen">Ganzes Profil löschen</button></p>';
      }
      if (TOUR.wartend && TOUR.wartend.length) h += '<h3 style="margin-top:1.5rem">Wartet auf den nächsten Build</h3><ul class="kt-klein links">' +
        TOUR.wartend.map(function (w) { return "<li>" + esc(w.was) + ' <span class="kt-grau">(' + esc(w.wer || "") + ", " + esc(w.zeit || "") + ")</span></li>"; }).join("") + "</ul>";
      if (TOUR.fehler && TOUR.fehler.length) h += '<h3 style="margin-top:1.5rem">Hat nicht geklappt</h3><ul class="kt-klein links">' +
        TOUR.fehler.map(function (w) { return '<li><span class="kt-warn">' + esc(w.fehler) + "</span> – " + esc(w.was) + ' <span class="kt-grau">(' + esc(w.zeit || "") + ")</span></li>"; }).join("") + "</ul>";
      return h;
    }
    function turnierKarte(t, art) {
      var wo = [t.stadt, t.land].filter(Boolean).join(", "), wann = t.monat ? datumKurz(t.monat + "-01").slice(3) : "";
      var turnier = t.turnier ? esc(t.turnier) : t.link ? "Turnier auf chess-results" : "";
      var zeile2 = [t.link ? '<a href="' + esc(t.link) + '" target="_blank" rel="noopener">' + turnier + "</a>" : turnier,
        esc(wo), esc(wann), esc(t.bedenkzeit || "")].filter(Boolean).join(" · ");
      var hinweis = art === "rueckfrage" ? '<div class="kt-warn">Rückfrage: ' + esc(t.rueckfrage || "bitte am PC prüfen") + "<br>Am PC: py afk_on_tour.py → [2]</div>"
        : art === "angenommen" ? '<div class="kt-gut">Angenommen von ' + esc(t.angenommen_von || "?") + " – wird beim nächsten Build eingetragen</div>"
        : t.ausnahme ? '<div class="kt-warn">Ausnahme beantragt: ' + esc(t.begruendung || "(ohne Begründung)") + "</div>"
        : t.bedenkzeit && t.bedenkzeit !== "klassisch" ? '<div class="kt-warn">Nicht klassisch und keine Ausnahme beantragt</div>'
        : t.link ? '<div class="kt-gut">Mit chess-results-Link – Ort und Datum kommen automatisch</div>' : '<div class="kt-grau">Ohne Link – Angaben bitte kurz prüfen</div>';
      var knoepfe = art === "angenommen" ? "<div></div>" : '<div class="kt-zeile">' +
        (art === "offen" ? '<button type="button" class="kt-btn gruen" data-t="annehmen">Annehmen</button>' : "") +
        '<button type="button" class="kt-btn rot" data-t="ablehnen">Ablehnen</button></div>';
      return '<div class="kt-karte kt-antrag" data-tdatei="' + esc(t.datei) + '"><div><b>' + esc(t.name) + '</b><br><span class="kt-grau">' + zeile2 +
        (t.eingereicht ? "<br>eingereicht " + datumKurz(t.eingereicht) : "") + "</span></div>" + hinweis + knoepfe + "</div>";
    }
    // Box "MMM live": worauf die Live-Abfrage der Ligaergebnisse gerade wartet (mmm_offen.json kommt vom Build)
    var MMM = null;
    function mmmLaden() {
      MMM = "laedt";
      fetch(PFAD + "mmm_offen.json?" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; }).then(function (j) {
          MMM = j || { fehlt: true };
          var el = box.querySelector(".kt-mmm"); if (el) el.innerHTML = mmmHtml();
        });
    }
    function mmmHtml() {
      if (!MMM) mmmLaden();
      if (!MMM || MMM === "laedt") return '<b>MMM live</b> <span class="kt-grau">lädt …</span>';
      if (MMM.fehlt) return '<b>MMM live</b> <span class="kt-grau">– Übersicht kommt mit dem nächsten Build</span>';
      var jetzt = new Date(), H = 36e5, WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
      function dat(d, uhr) { return WT[d.getDay()] + " " + ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + (uhr ? " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) : ""); }
      function kurzName(n) { return esc(n); }
      var laeuft = [], bald = [], spaeter = null;
      (MMM.spiele || []).forEach(function (s) {
        var b = new Date(s.dt), von = new Date(b.getTime() + MMM.nach_stunden * H), bis = new Date(b.getTime() + MMM.max_tage * 24 * H);
        var x = { s: s, von: von, bis: bis };
        if (von <= jetzt && jetzt <= bis) laeuft.push(x);
        else if (von > jetzt && von - jetzt <= 7 * 24 * H) bald.push(x);
        else if (von > jetzt && (!spaeter || von < spaeter.von)) spaeter = x;
      });
      function zeile(x, cls, wann) {
        return '<div class="' + cls + '"><b>' + wann + "</b> · " + esc(x.s.kurz) + ": " + kurzName(x.s.h) + " – " + kurzName(x.s.g) + "</div>";
      }
      var erkl = "Fragt " + MMM.nach_stunden + " h nach Spielbeginn alle 15 Min. beim Bezirk nach, nachts " + MMM.nacht[0] + "–" + MMM.nacht[1] +
        " Uhr Pause, längstens " + MMM.max_tage + " Tage – danach nur noch der tägliche Abgleich.";
      if (!laeuft.length) {                    // ruht: eine Zeile, Erklärung im Tooltip
        bald.sort(function (x, y) { return x.von - y.von; });
        var nx = bald[0] || spaeter;
        return '<div class="kt-mmm-zeile" title="' + esc(erkl) + '"><span class="kt-mmm-punkt"></span><b>MMM live</b> <span class="kt-grau">ruht' +
          (nx ? " · Abfragen ab " + dat(nx.von, true) + " (" + esc(nx.s.kurz) + ": " + esc(nx.s.h) + " – " + esc(nx.s.g) + ")" +
            (bald.length > 1 ? " · +" + (bald.length - 1) + " weitere diese Woche" : "") : "") + "</span></div>";
      }
      var nacht = jetzt.getHours() >= MMM.nacht[0] && jetzt.getHours() < MMM.nacht[1];
      var kopf = laeuft.length ? '<span class="kt-gut">' + (nacht ? "Nachtpause bis " + MMM.nacht[1] + " Uhr" : "aktiv") + " (" + laeuft.length + (laeuft.length === 1 ? " Spiel" : " Spiele") + ")</span>"
        : '<span class="kt-grau">ruht' + (!bald.length && spaeter ? " – nächstes Spiel: " + dat(spaeter.von, true) : "") + "</span>";
      var h = "<b>MMM live</b> · " + kopf;
      if (laeuft.length || bald.length) {
        h += '<div class="kt-mmm-tl">' + laeuft.map(function (x) { return zeile(x, "jetzt", "jetzt") .replace("</div>", ' <span class="kt-grau">(bis ' + dat(x.bis) + ")</span></div>"); }).join("") +
          bald.sort(function (x, y) { return x.von - y.von; }).map(function (x) { return zeile(x, "", dat(x.von, true)); }).join("") + "</div>";
      }
      return h + '<p class="kt-klein links" style="margin:.5rem 0 0">Fragt ' + MMM.nach_stunden + " h nach Spielbeginn alle 15 Min. beim Bezirk nach, nachts " +
        MMM.nacht[0] + "–" + MMM.nacht[1] + " Uhr Pause, längstens " + MMM.max_tage + " Tage – danach nur noch der tägliche Abgleich.</p>";
    }
    function tag(s) { return '<span class="kt-tag ' + s + '">' + { inhaber: "Inhaber", admin: "Admin", mitglied: "Mitglied" }[s] + "</span>"; }
    function datumKurz(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : esc(iso || ""); }
    function zeichnen() {
      var a = NUTZER, inh = a.inhaber, n = a.nutzer;
      var offen = n.filter(function (x) { return x.status === "wartet"; });
      var aktiv = n.filter(function (x) { return x.status === "aktiv" && !x.ausgeblendet && !x.ausgetreten; });
      var weg = n.filter(function (x) { return x.status === "aktiv" && (x.ausgeblendet || x.ausgetreten); });
      var meld = box.querySelector(".kt-meldung"), alteMeldung = meld && !meld.hidden ? [meld.textContent, meld.className] : null;
      function aktionen(x) {
        if (x.stufe === "inhaber" || x.benutzer === a.ich) return [];
        var k = [], adminZiel = x.stufe === "admin";
        if (inh && !adminZiel) k.push(["zum_admin", "Zum Admin"]);
        if (inh && adminZiel) k.push(["zum_mitglied", "Zum Mitglied"]);
        if (inh || !adminZiel) {
          k.push(["pw_code", "Passwort-Code"]);
          k.push([x.ausgeblendet ? "einblenden" : "ausblenden", x.ausgeblendet ? "Einblenden" : "Ausblenden"]);
        }
        if (inh) k.push(["loeschen", "Löschen", "rot"]);
        return k;
      }
      function knopf(b, x) { return '<button type="button" class="kt-mini ' + (b[2] || "") + '" data-akt="' + b[0] + '" data-ziel="' + esc(x.benutzer) + '">' + b[1] + "</button>"; }
      function rechte(x) {
        if (x.stufe !== "mitglied") return '<span class="kt-recht">alle</span>';
        if (!inh) return x.rechte.length ? x.rechte.map(function (r) { return '<span class="kt-recht">' + esc(RECHT_NAME[r] || r) + "</span>"; }).join("") : "–";
        return a.rechte.map(function (r) {
          return '<label class="kt-recht-wahl"><input type="checkbox" data-recht="' + r + '" data-ziel="' + esc(x.benutzer) + '"' + (x.rechte.indexOf(r) >= 0 ? " checked" : "") + "> " + esc(RECHT_NAME[r] || r) + "</label>";
        }).join("");
      }
      function nutzerListe(liste, mitFilter) {     // Rechte-Tabelle: eine Zeile pro Konto, Häkchen speichern sofort
        if (!liste.length) return '<p class="kt-klein links">Keine.</p>';
        var R = a.rechte, STUFE = { inhaber: 0, admin: 1, mitglied: 2 };
        var sortiert = liste.slice().sort(function (x, y) {
          return (STUFE[x.stufe] - STUFE[y.stufe]) || ((y.rechte.length ? 1 : 0) - (x.rechte.length ? 1 : 0)) || x.name.localeCompare(y.name, "de");
        });
        function marken(x) {               // für den Filter: data-f="rechte admin recht-termine jugend alt neu"
          var f = [];
          if (x.stufe !== "mitglied") f.push("admin", "rechte"); else if (x.rechte.length) f.push("rechte"); else f.push("ohne");
          x.rechte.forEach(function (r) { f.push("recht-" + r); });
          if (x.jugend) f.push("jugend");
          if (!x.zuletzt || Date.now() - x.zuletzt > 90 * 864e5) f.push("alt");
          if (x.seit && Date.now() - x.seit < 30 * 864e5) f.push("neu");
          return f.join(" ");
        }
        function zelle(x, r) {
          var an = x.rechte.indexOf(r) >= 0;
          return '<td><input type="checkbox" class="nu-haken" aria-label="' + esc((RECHT_NAME[r] || r) + " für " + x.name) + '"' +
            (inh ? ' data-recht="' + r + '" data-ziel="' + esc(x.benutzer) + '"' : " disabled") + (an ? " checked" : "") + "></td>";
        }
        function menue(x, hoch) {
          var k = aktionen(x);
          if (!k.length) return "";
          return '<details class="nu-mehr' + (hoch ? " hoch" : "") + '"><summary class="kt-mini" aria-label="Weitere Aktionen für ' + esc(x.name) + '">⋯</summary>' +
            '<div class="nu-menue">' + k.map(function (b) { return knopf(b, x); }).join("") + "</div></details>";
        }
        var zeilen = sortiert.map(function (x, i) {
          var name = '<a href="' + PFAD + "spieler/" + esc(x.slug) + '.html"' + (x.seit ? ' title="' + esc(x.benutzer) + " · registriert am " + datumKurz(new Date(x.seit).toISOString()) + '"' : "") + ">" + esc(x.name) + "</a>" +
            (x.ausgetreten ? ' <span class="kt-tag aus">ausgetreten</span>' : x.ausgeblendet ? ' <span class="kt-tag aus">ausgeblendet</span>' : "") +
            (x.jugend ? ' <span class="kt-tag mitglied" title="' + (x.jugend === "u16" ? "unter 16" : "unter 18") + ': Profil öffentlich unsichtbar">Jugend</span>' : "") +
            ' <span class="kt-grau nu-zeit"><span class="nu-punkt">· </span>' + zeitText(x.zuletzt) + "</span>";
          var rechteZellen = x.stufe === "mitglied" ? R.map(function (r) { return zelle(x, r); }).join("")
            : '<td colspan="' + R.length + '" class="nu-alle">' + (x.stufe === "inhaber" ? "Inhaber" : "Admin") + " – alle Rechte</td>";
          return '<tr data-such="' + esc((x.name + " " + x.benutzer).toLowerCase()) + '" data-f="' + marken(x) + '"><th scope="row">' + name + "</th>" +
            rechteZellen + "<td>" + tag(x.stufe) + '</td><td class="nu-akt">' + menue(x, i >= 3 && i >= sortiert.length - 3) + "</td></tr>";
        }).join("");
        var filter = "";
        if (mitFilter) {
          var zahl = function (f) { return sortiert.filter(function (x) { return (" " + marken(x) + " ").indexOf(" " + f + " ") >= 0; }).length; };
          var opt = [["alle", "Alle", sortiert.length], ["rechte", "Mit Rechten", zahl("rechte")], ["admin", "Admins", zahl("admin")], ["ohne", "Ohne Rechte", zahl("ohne")]]
            .concat(R.map(function (r) { return ["recht-" + r, "Recht: " + (RECHT_NAME[r] || r), zahl("recht-" + r)]; }))
            .concat([["jugend", "Jugend", zahl("jugend")], ["neu", "Neu (letzte 30 Tage)", zahl("neu")], ["alt", "Länger als 3 Monate nicht da", zahl("alt")]]);
          filter = '<div class="nu-suche"><input type="search" data-nu="suche" placeholder="Name oder Benutzername suchen …" aria-label="Nutzer suchen" value="' + esc(NU_SUCHE) + '">' +
            '<select data-nu="filter" aria-label="Nutzer filtern">' + opt.map(function (o) { return '<option value="' + o[0] + '"' + (NU_FILTER === o[0] ? " selected" : "") + ">" + o[1] + " (" + o[2] + ")</option>"; }).join("") + "</select></div>";
        }
        return filter + '<div class="kt-karte nu-rahmen"><table class="nu-tab"><thead><tr><th scope="col" class="nu-links">Name</th>' +
          R.map(function (r) { return '<th scope="col" class="nu-dreh"><span>' + esc(RECHT_NAME[r] || r) + "</span></th>"; }).join("") +
          '<th scope="col" class="nu-links"><span class="nu-vh">Stufe</span></th><th scope="col"><span class="nu-vh">Aktionen</span></th></tr></thead><tbody>' +
          zeilen + '</tbody></table><p class="kt-klein links nu-leer" hidden>Niemand gefunden.</p></div>';
      }
      var B = BERICHTE, bOffen = B.offen || [], bOnline = B.online || [];
      function berichtZeile(e, offenListe) {
        var autor = e.autor ? esc(e.autor) + (e.konto ? ' <span class="kt-verifiziert" style="margin-left:.2rem">verifiziert</span>' : e.gast ? ' <span class="kt-tag mitglied">Gast</span>' : "") : "";
        var bearb = '<a class="kt-btn leise" href="' + PFAD + "bericht-schreiben.html?bearbeiten=" + encodeURIComponent(e.id) + '">' + (offenListe ? "Ansehen" : "Bearbeiten") + "</a>";
        if (offenListe) {
          return '<div class="kt-karte kt-antrag" data-bid="' + esc(e.id) + '"><div><b>' + esc(e.titel) + '</b><br><span class="kt-grau">' + (autor ? "von " + autor + " · " : "") + datumKurz(e.datum) + "</span></div>" +
            (e.gast && e.autor ? '<div><label class="kt-check" style="margin:0"><input type="checkbox" name="autorOk"> <span>Autor ist wirklich <b>' + esc(e.autor) + "</b> (Profil verlinken)</span></label></div>"
              : e.konto ? '<div class="kt-gut">Eingeloggt geschrieben – Autor sicher</div>' : "<div></div>") +
            '<div class="kt-zeile">' + bearb + '<button type="button" class="kt-btn gruen" data-b="veroeffentlichen">Freigeben</button>' +
            '<button type="button" class="kt-btn rot" data-b="loeschen">Löschen</button></div></div>';
        }
        return '<tr data-bid="' + esc(e.id) + '"><td><b>' + esc(e.titel) + '</b> <span class="kt-grau">· ' + (autor ? autor + " · " : "") + datumKurz(e.datum) + "</span></td>" +
          '<td class="kt-akt"><a class="kt-mini" href="' + PFAD + "bericht-schreiben.html?bearbeiten=" + encodeURIComponent(e.id) + '">Bearbeiten</a>' +
          '<button type="button" class="kt-mini rot" data-b="zurueckziehen">Zurückziehen</button></td></tr>';
      }
      function r(name, titel, zahl) {
        return '<button type="button" data-r="' + name + '"' + (reiter === name ? ' class="an"' : "") + ">" + titel + (zahl ? " <em>" + zahl + "</em>" : "") + "</button>";
      }
      function teil(name, html) { return '<div class="kt-reiter-inhalt" data-r="' + name + '"' + (reiter === name ? "" : " hidden") + ">" + html + "</div>"; }
      var T = TURNIERE, tOffen = T.kurz ? T.anzahl : T.offen.length + T.rueckfrage.length + (T.pruefFehler || 0);
      if (reiter === "turniere" && T.kurz && !T.laedt && !T.kein) {
        T.laedt = true;
        api("m_turniere").then(function (x) { if (x.ok) TURNIERE = x; else T.fehlerText = x.fehler; T.laedt = false; T.kurz = !x.ok; zeichnen(); });
      }
      if (reiter === "berichte" && !BERICHTE.voll && !BERICHTE.laedt && !NUR_TURNIERE) {
        BERICHTE.laedt = true;
        api("b_liste").then(function (x) { if (x.ok) { BERICHTE = x; BERICHTE.voll = true; } else BERICHTE.laedt = false; zeichnen(); });
      }
      var turnierTeil = teil("turniere", (T.alt ? '<p class="kt-warn">Das Apps Script kennt die Turnier-Anträge noch nicht: Code.gs und Mitglieder.gs ersetzen, ' +
          "speichern und „Bereitstellen → Bereitstellungen verwalten → Stift → Neue Version“.</p>" : "") +
        "<h3>Offen</h3>" + (T.kurz ? '<p class="kt-klein links">' + (T.fehlerText ? esc(T.fehlerText) : "Lädt …") + "</p>" : T.offen.length ? T.offen.map(function (t) { return turnierKarte(t, "offen"); }).join("") : '<p class="kt-klein links">Keine offenen Anträge.</p>') +
        (T.rueckfrage.length ? '<h3 style="margin-top:1.8rem">Rückfragen</h3>' + T.rueckfrage.map(function (t) { return turnierKarte(t, "rueckfrage"); }).join("") : "") +
        (T.angenommen.length ? '<h3 style="margin-top:1.8rem">Wird gerade eingetragen</h3>' + T.angenommen.map(function (t) { return turnierKarte(t, "angenommen"); }).join("") : "") +
        '<p class="kt-klein links">„Annehmen“: Der nächste Build (startet von selbst, dauert ein paar Minuten) holt Ort und Datum von chess-results bzw. der Karte und trägt das Turnier ein. ' +
        "Ist etwas unklar (Ort nicht gefunden, Name ähnlich wie ein bestehendes Profil), landet der Antrag unter „Rückfragen“.</p>" +
        '<h3 style="margin-top:2.2rem">Alle Einträge bearbeiten</h3><div class="kt-tour">' + tourHtml() + "</div>" +
        '<p class="kt-klein links">Änderungen übernimmt der nächste Build (startet von selbst, ein paar Minuten). Einen neuen Ort sucht er auf der Karte, ' +
        "neue Turniere kommen über das Formular auf der AFK-on-Tour-Seite.</p>");
      if (reiter === "turniere" && !TOUR) { TOUR = "laedt"; api("m_tour_daten").then(function (r) { TOUR = r.ok ? r : { fehlerText: r.fehler || "Nicht geladen" }; zeichnen(); }); }
      var listenTeil = teil("listen", ""), umfTeil = teil("terminfinder", ""), termTeil = DARF_TERMINE ? teil("termine", "") : "";
      function gruppe(t) { return '<span class="kt-gruppe">' + t + "</span>"; }
      // Seitenleiste (Bereiche) + Inhalt; auf dem Handy wird die Leiste zu einem Auswahlfeld
      function leiste(knoepfe, inhalt) {
        return '<div class="kt-verw"><nav class="kt-reiter kt-seiten" role="tablist">' + knoepfe + "</nav>" +
          '<select class="nl-feld kt-reiter-wahl" aria-label="Bereich"></select><div class="kt-verw-inhalt">' + inhalt + "</div></div>";
      }
      function kachel(ziel, zahl, text, offenDa) {
        return '<button type="button" class="kt-kachel' + (offenDa ? " offen" : "") + '" data-geh="' + ziel + '"><b>' + zahl + "</b><span>" + text + "</span></button>";
      }
      var WOCHE = Date.now() - 7 * 864e5, neu = aktiv.filter(function (x) { return x.seit && x.seit >= WOCHE; }).length;
      var zuTun = offen.length + bOffen.length + (tOffen || 0);
      var startTeil = teil("start",
        '<p class="kt-klein links" style="margin-top:0">' + (zuTun ? "Das wartet auf dich:" : "Alles erledigt – gerade wartet nichts auf dich.") + "</p>" +
        '<div class="kt-kacheln">' +
        kachel("antraege", offen.length, offen.length === 1 ? "Antrag offen" : "Anträge offen", offen.length) +
        kachel("berichte", bOffen.length, "Berichte warten auf Freigabe", bOffen.length) +
        kachel("turniere", tOffen || 0, "Turniermeldungen offen", tOffen) +
        kachel("nutzer", aktiv.length, "Nutzer" + (neu ? " · " + neu + " neu diese Woche" : "")) +
        kachel("termine", "+", "Termine anlegen und ändern") +
        kachel("listen", (LISTEN.listen || []).length, "Listen") +
        kachel("terminfinder", (UMF.umfragen || []).length, "Umfragen") +
        "</div>");
      if (NUR_TURNIERE) {
        box.innerHTML = '<p class="kt-meldung" hidden></p>' + leiste(
          (DARF_TERMINE ? r("termine", "Termine") : "") + (TURNIERE.kein ? "" : r("turniere", "Turniere", tOffen)) + (LISTEN.kein ? "" : r("listen", "Listen")) + (UMF.kein ? "" : r("terminfinder", "Umfragen")) + (DARF_DATEN ? r("daten", "Mitgliederdaten") : ""),
          termTeil + (TURNIERE.kein ? "" : turnierTeil) + (LISTEN.kein ? "" : listenTeil) + (UMF.kein ? "" : umfTeil) + (DARF_DATEN ? teil("daten", "") : ""));
      } else
      box.innerHTML = '<p class="kt-unter">Angemeldet als <b>' + esc(a.ich) + "</b> " + tag(inh ? "inhaber" : "admin") + "</p>" +
        '<div class="kt-karte kt-mmm">' + mmmHtml() + "</div>" +
        '<p class="kt-meldung" hidden></p>' +
        leiste(r("start", "Übersicht", zuTun) +
        gruppe("Mitglieder") + r("antraege", "Anträge", offen.length) + r("nutzer", "Nutzer") + r("daten", "Mitgliederdaten") +
        (weg.length || reiter === "weg" ? r("weg", "Ausgeblendet (" + weg.length + ")") : "") + (inh ? r("raenge", "Ränge") + r("mails", "Mails") : "") +
        gruppe("Inhalte") + r("berichte", "Berichte", bOffen.length) + r("termine", "Termine") + r("turniere", "Turniere", tOffen) +
        r("listen", "Listen") + r("terminfinder", "Umfragen"),
        startTeil + termTeil + turnierTeil + listenTeil + umfTeil +
        (inh ? teil("mails", "") + teil("raenge", "") : "") + teil("daten", "") +
        teil("antraege", offen.length ? offen.map(function (x) {
          return '<div class="kt-karte kt-antrag"><div><b>' + esc(x.name) + '</b><br><span class="kt-grau">Benutzername ' + esc(x.benutzer) + " · " + zeitText(x.seit) + "</span></div>" +
            '<div class="kt-gut">Name und Geburtsdatum stimmen mit der Mitgliederliste überein</div>' +
            (x.jugend === "u16" ? '<div class="kt-warn">Unter 16: Erst annehmen, wenn die Eltern zugestimmt haben' + (inh ? "" : " – das kann nur der Inhaber") + ".</div>"
              : x.jugend ? '<div class="kt-info">Unter 18: wird ein Jugend-Konto (alles lesen, Profil bis 18 unsichtbar).</div>' : "") +
            '<div class="kt-zeile"><button type="button" class="kt-btn gruen" data-akt="annehmen" data-ziel="' + esc(x.benutzer) + '"' + (x.jugend === "u16" && !inh ? " disabled" : "") + '>Annehmen</button>' +
            '<button type="button" class="kt-btn rot" data-akt="ablehnen" data-ziel="' + esc(x.benutzer) + '">Ablehnen</button></div></div>';
        }).join("") : '<p class="kt-klein links">Keine offenen Anträge.</p>') +
        teil("berichte", "<h3>Warten auf Freigabe</h3>" + (bOffen.length ? bOffen.map(function (e) { return berichtZeile(e, true); }).join("") : '<p class="kt-klein links">Keine Entwürfe.</p>') +
          '<h3 style="margin-top:1.8rem">Online</h3>' + (bOnline.length ? '<div class="kt-karte kt-tabelle-rahmen"><table class="kt-tab">' + bOnline.map(function (e) { return berichtZeile(e, false); }).join("") + "</table></div>"
            : '<p class="kt-klein links">Keine.</p>') +
          '<p class="kt-klein links">Hier stehen alle Berichte von diesem und letztem Jahr. „Zurückziehen“ macht einen Bericht wieder zum Entwurf; endgültig löschen geht bei Entwürfen.</p>') +
        teil("nutzer", nutzerListe(aktiv, true) + '<p class="kt-klein links">' + (inh ? "Rechte: <b>geburtstage</b> = alle Geburtstage sehen, <b>berichte</b> = Berichte ohne Freigabe veröffentlichen, <b>turniere</b> = AFK-on-Tour-Anträge annehmen, <b>listen</b> = Listen (Sommerfest …) anlegen, <b>umfragen</b> = Umfragen (Terminfinder) anlegen und festlegen, <b>termine</b> = Termine anlegen, ändern und absagen. Admins haben alle Rechte – außer <b>vorstands-ordner</b> (Protokolle, Kassenberichte …), das bekommt nur, wer es hier angehakt hat. Ebenso <b>mitgliederdaten</b> = Kontaktdaten aus WISO (E-Mail, Telefon, Adresse) unter „Mitgliederdaten“ sehen. Häkchen speichern sofort; „⋯“ = Passwort-Code, Ausblenden, Löschen …"
          : "Stufen und Rechte kann nur der Inhaber ändern.") + "</p>") +
        teil("weg", nutzerListe(weg) + '<p class="kt-klein links">Ausgetreten = steht nicht mehr in der Mitgliederliste. Diese Konten können sich nicht anmelden; das Profil ist ausgeblendet.</p>'));
      if (box.querySelector('[data-r="listen"].kt-reiter-inhalt')) listenVerwaltung(box, LISTEN, zeichnen, fertig);
      if (box.querySelector('[data-r="terminfinder"].kt-reiter-inhalt')) umfragenVerwaltung(box, UMF, zeichnen, fertig);
      if (inh && reiter === "mails" && !MAILS) { MAILS = "laedt"; api("n_admin", {}).then(function (m) { MAILS = m.ok ? m : { fehlerText: m.fehler || "Nicht geladen" }; zeichnen(); }); }
      if (inh && reiter === "raenge" && !RAENGE) { RAENGE = "laedt"; api("m_raenge").then(function (x) { RAENGE = x.ok ? x : { fehlerText: x.fehler === "Unbekannte Anfrage" ? "Das Apps Script kennt die Ränge noch nicht – einmal „Alles aktualisieren“ (lädt das Apps Script hoch)." : x.fehler || "Nicht geladen" }; zeichnen(); }); }
      if (DARF_TERMINE && reiter === "termine" && !TERMINE) { TERMINE = "laedt"; api("m_termine").then(function (x) { TERMINE = x.ok ? x : { fehlerText: x.fehler === "Unbekannte Anfrage" ? "Das Apps Script kennt die Termine noch nicht – einmal „Alles aktualisieren“ (lädt das Apps Script hoch)." : x.fehler || "Nicht geladen" }; zeichnen(); }); }
      if (DARF_TERMINE) termineVerwaltung(box.querySelector('[data-r="termine"].kt-reiter-inhalt'), TERMINE === "laedt" ? null : TERMINE, function (x) { TERMINE = null; fertig(x); });
      if (inh) raengeVerwaltung(box.querySelector('[data-r="raenge"].kt-reiter-inhalt'), RAENGE === "laedt" ? null : RAENGE, function (x) { RAENGE = null; fertig(x); });
      if (reiter === "daten" && !MDATEN && (!NUR_TURNIERE || DARF_DATEN)) { MDATEN = "laedt"; api("m_mitgliederdaten").then(function (x) { MDATEN = x.ok ? x : { fehlerText: x.fehler === "Unbekannte Anfrage" ? "Das Apps Script kennt die Mitgliederdaten noch nicht – einmal update_all laufen lassen." : x.fehler || "Nicht geladen" }; zeichnen(); }); }
      mitgliederdatenVerwaltung(box.querySelector('[data-r="daten"].kt-reiter-inhalt'), MDATEN === "laedt" ? null : MDATEN);
      if (inh) mailsVerwaltung(box.querySelector('[data-r="mails"].kt-reiter-inhalt'), MAILS === "laedt" ? null : MAILS, laden, function (r) { MAILS = null; fertig(r); });
      if (alteMeldung) { var m2 = box.querySelector(".kt-meldung"); m2.textContent = alteMeldung[0]; m2.className = alteMeldung[1]; m2.hidden = false; }
      var wahl = box.querySelector(".kt-reiter-wahl"), grp = "";
      if (wahl) {
        [].forEach.call(box.querySelectorAll(".kt-seiten > *"), function (x) {
          if (x.classList.contains("kt-gruppe")) { grp = x.textContent; return; }
          var o = document.createElement("option");
          var z = x.querySelector("em"); o.value = x.getAttribute("data-r"); o.textContent = (grp ? grp + " · " : "") + x.firstChild.textContent.trim() + (z ? " (" + z.textContent + ")" : "");
          o.selected = o.value === reiter; wahl.appendChild(o);
        });
        wahl.addEventListener("change", function () { var k = box.querySelector('.kt-seiten button[data-r="' + wahl.value + '"]'); if (k) k.click(); });
      }
      [].forEach.call(box.querySelectorAll("[data-geh]"), function (k) {
        k.addEventListener("click", function () { var b = box.querySelector('.kt-seiten button[data-r="' + k.getAttribute("data-geh") + '"]'); if (b) { b.click(); window.scrollTo({ top: 0, behavior: "smooth" }); } });
      });
      [].forEach.call(box.querySelectorAll(".kt-reiter button"), function (b) {
        b.addEventListener("click", function () {
          reiter = b.getAttribute("data-r"); history.replaceState(null, "", "#" + reiter);
          if (wahl) wahl.value = reiter;
          if (reiter === "turniere" && (!TOUR || TURNIERE.kurz)) return zeichnen();
          if (reiter === "berichte" && !BERICHTE.voll) return zeichnen();
          if (reiter === "mails" && !MAILS) return zeichnen();
          if (reiter === "daten" && !MDATEN) return zeichnen();
          if (reiter === "raenge" && !RAENGE) return zeichnen();
          if (reiter === "termine" && !TERMINE) return zeichnen();
          [].forEach.call(box.querySelectorAll(".kt-reiter button"), function (x) { x.classList.toggle("an", x === b); });
          [].forEach.call(box.querySelectorAll(".kt-reiter-inhalt"), function (x) { x.hidden = x.getAttribute("data-r") !== reiter; });
        });
      });
      function fertig(r) {
        meldung(box, r.ok ? r.meldung : r.fehler, r.ok ? (r.code ? "code" : "gut") : "schlecht");
        if (r.ok) { try { localStorage.removeItem(ICH_KEY); localStorage.removeItem("afk-c:verw"); } catch (e) {} laden(); ich(true).then(knopfZeigen); }
      }
      [].forEach.call(box.querySelectorAll("[data-akt]"), function (b) {
        b.addEventListener("click", function () {
          var akt = b.getAttribute("data-akt"), ziel = b.getAttribute("data-ziel");
          var fragen = { loeschen: "Konto von „" + ziel + "“ endgültig löschen?", zum_admin: "„" + ziel + "“ zum Admin machen?", ablehnen: "Registrierung von „" + ziel + "“ ablehnen?" };
          if (fragen[akt] && !confirm(fragen[akt])) return;
          b.disabled = true;
          api("m_admin", { aktion: akt, ziel: ziel }).then(function (r) { b.disabled = false; fertig(r); });
        });
      });
      [].forEach.call(box.querySelectorAll("[data-recht]"), function (c) {    // Rechte: Häkchen speichert sofort
        c.addEventListener("change", function () {
          var ziel = c.getAttribute("data-ziel");
          var liste = [].map.call(box.querySelectorAll('[data-recht][data-ziel="' + ziel + '"]:checked'), function (x) { return x.getAttribute("data-recht"); });
          api("m_admin", { aktion: "rechte", ziel: ziel, rechte: liste }).then(fertig);
        });
      });
      var nuS = box.querySelector('[data-nu="suche"]'), nuF = box.querySelector('[data-nu="filter"]');
      function nuFiltern() {                 // Suche + Filter in der Nutzer-Tabelle, ohne neu zu zeichnen
        if (!nuS) return;
        NU_SUCHE = nuS.value; NU_FILTER = nuF.value;
        var q = NU_SUCHE.trim().toLowerCase(), tab = nuS.parentNode.nextElementSibling, n = 0;
        [].forEach.call(tab.querySelectorAll("tbody tr"), function (z) {
          var ok = (!q || z.getAttribute("data-such").indexOf(q) >= 0) && (NU_FILTER === "alle" || (" " + z.getAttribute("data-f") + " ").indexOf(" " + NU_FILTER + " ") >= 0);
          z.hidden = !ok; if (ok) n++;
        });
        tab.querySelector(".nu-leer").hidden = n > 0;
      }
      if (nuS) { nuS.addEventListener("input", nuFiltern); nuF.addEventListener("change", nuFiltern); nuFiltern(); }
      [].forEach.call(box.querySelectorAll(".nu-mehr"), function (d) {    // nur ein ⋯-Menü gleichzeitig offen
        d.addEventListener("toggle", function () { if (d.open) [].forEach.call(box.querySelectorAll(".nu-mehr[open]"), function (o) { if (o !== d) o.open = false; }); });
      });
      var tl = box.querySelector('[data-tour="laden"]'); if (tl) tl.addEventListener("click", tourLaden);
      [].forEach.call(box.querySelectorAll("[data-tour-sp]"), function (k) {
        k.addEventListener("click", function () { TOUR_WAHL = k.getAttribute("data-tour-sp"); TOUR_EDIT = -1; zeichnen(); });
      });
      var tw = box.querySelector('[data-tour="wahl"]'); if (tw) tw.addEventListener("change", function () { TOUR_WAHL = tw.value; TOUR_EDIT = -1; zeichnen(); });
      function tourSenden(aktion, b, werte, knoepfe, zusatz) {
        var sp = TOUR.spieler[TOUR_WAHL] || {};
        var key = b ? { spieler: b.spieler, turnier: b.turnier || "", von: b.von || "", link: b.link || "", stadt: b.stadt || "" } : { spieler: TOUR_WAHL };
        [].forEach.call(knoepfe || [], function (x) { x.disabled = true; });
        api("m_tour_aendern", { aktion: aktion, key: key, sid: TOUR_WAHL, werte: werte || {},
          beschreibung: (sp.name || TOUR_WAHL) + (b ? ", " + (b.stadt || "") + " " + String(b.von || "").slice(0, 7) : "") + (zusatz ? " – " + zusatz : "") }).then(function (r) {
          [].forEach.call(knoepfe || [], function (x) { x.disabled = false; });
          if (r.ok) { TOUR_EDIT = -1; TOUR = null; tourLaden(); }
          fertig(r);
        });
      }
      [].forEach.call(box.querySelectorAll("[data-ta]"), function (k) {
        k.addEventListener("click", function () {
          var was = k.getAttribute("data-ta"), el = k.closest("[data-ti]"), i = el ? +el.getAttribute("data-ti") : -1, b = i >= 0 ? TOUR.besuche[i] : null;
          if (was === "bearbeiten") { TOUR_EDIT = i; return zeichnen(); }
          if (was === "abbrechen") { TOUR_EDIT = -1; return zeichnen(); }
          if (was === "ok") return tourSenden("ok", b, { code: k.getAttribute("data-code") }, [k], k.getAttribute("data-text"));
          if (was === "loeschen" && !confirm("Eintrag " + (b.stadt || "") + " (" + (b.turnier || "") + ") löschen?")) return;
          if (was === "profil_loeschen" && !confirm("Profil „" + ((TOUR.spieler[TOUR_WAHL] || {}).name || TOUR_WAHL) + "“ mit allen Einträgen löschen?")) return;
          tourSenden(was, b, null, [k]);
        });
      });
      var tf = box.querySelector("[data-tform]");
      if (tf) tf.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var b = TOUR.besuche[+tf.getAttribute("data-tform")], w = {};
        var v = function (n) { return (tf.elements[n].value || "").trim(); };
        if (v("turnier") && v("turnier") !== (b.turnier || "")) w.turnier = v("turnier");
        if (v("link") !== (b.link || "") || tf.cr_holen.checked) { w.link = v("link"); w.cr_holen = tf.cr_holen.checked; }
        if (v("ort") && v("ort") !== [b.stadt, b.land].filter(Boolean).join(", ")) w.ort = v("ort");
        if (v("datum") && v("datum") !== String(b.von || "").slice(0, 7)) w.datum = v("datum");
        if (v("bedenkzeit") !== (b.bedenkzeit || "")) w.bedenkzeit = v("bedenkzeit");
        if (v("ausnahme") !== (b.ausnahme || "")) w.ausnahme = v("ausnahme");
        if (!Object.keys(w).length) return fehler(tf, "Nichts geändert.");
        tourSenden("aendern", b, w, tf.querySelectorAll("button"));
      });
      [].forEach.call(box.querySelectorAll("[data-t]"), function (b) {
        b.addEventListener("click", function () {
          var el = b.closest("[data-tdatei]"), was = b.getAttribute("data-t"), name = el.querySelector("b").textContent;
          if (was === "ablehnen" && !confirm("Antrag von „" + name + "“ ablehnen? Er wird gelöscht.")) return;
          [].forEach.call(el.querySelectorAll("button"), function (x) { x.disabled = true; });
          api("m_turnier", { aktion: was, datei: el.getAttribute("data-tdatei") }).then(function (r) {
            [].forEach.call(el.querySelectorAll("button"), function (x) { x.disabled = false; }); fertig(r);
          });
        });
      });
      [].forEach.call(box.querySelectorAll("[data-b]"), function (b) {
        b.addEventListener("click", function () {
          var el = b.closest("[data-bid]"), id = el.getAttribute("data-bid"), was = b.getAttribute("data-b");
          var titel = el.querySelector("b").textContent;
          if (was === "loeschen" && !confirm("„" + titel + "“ endgültig löschen? Das geht nicht rückgängig.")) return;
          if (was === "zurueckziehen" && !confirm("„" + titel + "“ zurückziehen? Er verschwindet beim nächsten Build von der Website.")) return;
          var ok = el.querySelector("[name=autorOk]");
          b.disabled = true;
          api("b_status", { id: id, aktion: was, autorOk: ok ? ok.checked : false }).then(function (r) { b.disabled = false; fertig(r); });
        });
      });
    }
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    ich().then(function (x) { DARF_DATEN = !!(x && x.ich && x.ich.darf.mitgliederdaten); laden(); });
  }

  // ---------- Listen (Sommerfest, Zusagen, Helfer …) ----------
  var L_ARTEN = { text: "Text", zahl: "Zahl", auswahl: "Auswahl (eigene Optionen)", jnv: "Ja / Nein / Vielleicht", aufgaben: "Aufgaben zum Übernehmen" };
  var L_VORLAGEN = {
    leer: { titel: "", felder: [] },
    sommerfest: { titel: "Sommerfest", felder: [
      { name: "Personen", art: "zahl", pflicht: true, summe: true }, { name: "Bringe mit", art: "text" },
      { name: "Grillwunsch", art: "auswahl", optionen: ["Wurst", "Steak", "vegetarisch"], summe: true },
      { name: "Wer übernimmt was", art: "aufgaben", optionen: ["Getränke kaufen", "Grill aufbauen", "Kuchen"] }] },
    zusage: { titel: "Zusage", felder: [{ name: "Ich komme", art: "jnv", pflicht: true, summe: true }, { name: "Kommentar", art: "text" }] },
    helfer: { titel: "Helfer", felder: [{ name: "Aufgabe", art: "aufgaben", optionen: ["Aufbau", "Abbau", "Kasse"], pflicht: true }, { name: "Kommentar", art: "text" }] },
    fahrt: { titel: "Fahrgemeinschaft", felder: [{ name: "Ich bin", art: "auswahl", optionen: ["Fahrer", "Mitfahrer"], pflicht: true, summe: true },
      { name: "Freie Plätze", art: "zahl", summe: true }, { name: "Abfahrt von", art: "text" }] }
  };
  var L_STATUS = { entwurf: "Entwurf", verwaltung: "nur Verwaltung", geplant: "geplant", sichtbar: "sichtbar", beendet: "beendet" };
  function zweistellig(n) { return ("0" + n).slice(-2); }
  function zeitKurz(ms) { if (!ms) return ""; var d = new Date(ms); return zweistellig(d.getDate()) + "." + zweistellig(d.getMonth() + 1) + ". " + zweistellig(d.getHours()) + ":" + zweistellig(d.getMinutes()); }
  function datumDe(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : ""; }
  function lStatusText(l) {
    if (l.status === "sichtbar") return l.sofort || !l.bis ? "sichtbar" : "sichtbar bis " + datumDe(l.bis);
    if (l.status === "geplant") return "ab " + datumDe(l.von) + " sichtbar";
    return L_STATUS[l.status] || l.status;
  }
  function wertText(f, v) {
    if (v == null || v === "") return "";
    return Array.isArray(v) ? v.join(", ") : String(v);
  }
  function verlauf(e) {
    var t = [];
    (e.frueher || []).forEach(function (x) { t.push("erstellt " + zeitKurz(x.erstellt), "gelöscht " + zeitKurz(x.geloescht)); });
    t.push((t.length ? "neu erstellt " : "erstellt ") + zeitKurz(e.erstellt));
    (e.bearbeitet || []).forEach(function (b, i) { t.push((i + 1) + ". Bearbeitung " + zeitKurz(b)); });
    return t.join(" · ");
  }

  function seiteListen(box) {
    if (!token()) return bitteAnmelden(box, "Listen sind nur für angemeldete Mitglieder.");
    var id = new URLSearchParams(location.search).get("id");
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    if (!id) {
      return schnell("listen", function () { return api("l_laden", {}); }, function (r, frisch) {
        if (!r.ok) return frisch ? bitteAnmelden(box, r.fehler) : null;
        box.innerHTML = (r.listen.length ? '<div class="kt-nutzer">' + r.listen.map(function (l) {
          return '<a class="kt-karte ls-karte" href="?id=' + encodeURIComponent(l.id) + '"><b>' + esc(l.titel) + '</b><span class="kt-grau">' + esc(lStatusText(l)) + "</span></a>";
        }).join("") + "</div>" : '<p class="kt-klein links">Gerade gibt es keine offenen Listen.</p>') +
          (r.verwalter ? '<p style="margin-top:1.2rem"><a class="kt-btn leise" href="' + PFAD + 'verwaltung.html#listen">Listen verwalten / neu anlegen</a></p>' : "");
      });
    }
    function laden() { return api("l_laden", { id: id }).then(function (r) { if (!r.ok) return meldung(box, r.fehler, "schlecht"); zeichnen(r); }); }
    function zeichnen(r) {
      var L = r.liste, F = L.felder, E = r.eintraege, aktiv = E.filter(function (e) { return !e.geloescht; });
      var ich = E.filter(function (e) { return e.ich && !e.geloescht; })[0];
      document.title = L.titel + " – SG AFK";
      var h1 = document.querySelector("main h1, h1"); if (h1) h1.textContent = L.titel;
      var html = '<p class="kt-unter">' + esc(lStatusText(L)) + " · nur für angemeldete Mitglieder</p>" +
        (L.status !== "sichtbar" ? '<p class="kt-warn">Diese Liste sehen gerade nur Verwaltung und Listen-Berechtigte.</p>' : "") +
        (L.text ? '<div class="ls-text">' + textHtml(L.text) + "</div>" : "") + '<p class="kt-meldung" hidden></p>';
      // Summen
      var sum = ['<div><b>' + aktiv.length + "</b>Einträge</div>"];
      F.forEach(function (f) {
        if (!f.summe) return;
        if (f.art === "zahl") sum.push("<div><b>" + aktiv.reduce(function (s, e) { return s + (Number(e.werte[f.id]) || 0); }, 0) + "</b>" + esc(f.name) + "</div>");
        else (f.art === "jnv" ? ["Ja", "Nein", "Vielleicht"] : f.optionen).forEach(function (o) {
          var n = aktiv.filter(function (e) { return e.werte[f.id] === o; }).length;
          if (n) sum.push("<div><b>" + n + "</b>" + esc(f.art === "jnv" ? f.name + ": " + o : o) + "</div>");
        });
      });
      html += '<div class="ls-sum">' + sum.join("") + "</div>";
      // Doppelte in Textspalten
      F.forEach(function (f) {
        if (f.art !== "text") return;
        var z = {};
        aktiv.forEach(function (e) { String(e.werte[f.id] || "").split(/,|\bund\b/).forEach(function (t) { t = t.trim(); if (t) { var k = t.toLowerCase(); z[k] = z[k] || { t: t, n: 0 }; z[k].n++; } }); });
        Object.keys(z).forEach(function (k) { if (z[k].n > 1) html += '<p class="kt-hinweis">Hinweis: „' + esc(z[k].t) + "“ steht bei „" + esc(f.name) + "“ schon " + z[k].n + "×.</p>"; });
      });
      // Eigener Eintrag
      if (r.darfEintragen) {
        html += '<form class="kt-karte kt-form ls-form" novalidate><b>Dein Eintrag</b><div class="ls-felder">' + F.map(function (f) {
          var v = ich ? ich.werte[f.id] : undefined, lab = esc(f.name) + (f.pflicht ? " *" : "");
          if (f.art === "aufgaben") return '<div class="kt-feld ls-breit"><label>' + lab + "</label>" + f.optionen.map(function (o) {
            return '<label class="kt-check" style="display:inline-flex;margin-right:1rem"><input type="checkbox" name="' + f.id + '" value="' + esc(o) + '"' + (v && v.indexOf(o) >= 0 ? " checked" : "") + "> <span>" + esc(o) + "</span></label>"; }).join("") + "</div>";
          if (f.art === "auswahl" || f.art === "jnv") return '<div class="kt-feld"><label>' + lab + '</label><select name="' + f.id + '"><option value="">–</option>' +
            (f.art === "jnv" ? ["Ja", "Nein", "Vielleicht"] : f.optionen).map(function (o) { return '<option' + (v === o ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select></div>";
          return '<div class="kt-feld' + (f.art === "text" ? " ls-breit" : "") + '"><label>' + lab + '</label><input name="' + f.id + '" type="' + (f.art === "zahl" ? "number" : "text") + '" min="0" value="' + esc(v == null ? "" : v) + '"></div>';
        }).join("") + '</div><p class="kt-fehler" hidden></p><div class="kt-zeile"><button type="submit" class="kt-btn gruen">' + (ich ? "Änderung speichern" : "Eintragen") + "</button>" +
          (ich ? '<button type="button" class="kt-btn rot" data-l="weg">Eintrag löschen</button>' : "") + "</div></form>";
      }
      // Aufgaben
      F.filter(function (f) { return f.art === "aufgaben"; }).forEach(function (f) {
        html += '<h3 style="margin-top:1.6rem">' + esc(f.name) + '</h3><div class="kt-karte ls-auf">' + f.optionen.map(function (o) {
          var wer = aktiv.filter(function (e) { return (e.werte[f.id] || []).indexOf(o) >= 0; });
          var meins = ich && (ich.werte[f.id] || []).indexOf(o) >= 0;
          return "<div>" + esc(o) + "</div><div>" + (wer.length ? esc(wer.map(function (e) { return e.name; }).join(", ")) : '<span class="ls-frei">frei</span>') +
            (r.darfEintragen && !meins ? ' <button type="button" class="kt-mini" data-uebernehmen="' + esc(f.id) + '" data-opt="' + esc(o) + '">Übernehmen</button>' : "") + "</div>";
        }).join("") + "</div>";
      });
      // Alle Einträge
      html += '<div class="ls-kopfzeile"><h3>Alle Einträge</h3>' + (r.verwalter ? '<span class="ls-knoepfe"><button type="button" class="kt-mini" data-l="csv">Excel (CSV)</button>' +
        '<button type="button" class="kt-mini" data-l="druck">Drucken / PDF</button></span>' : "") + "</div>";
      html += '<div class="kt-karte kt-tabelle-rahmen"><table class="ls-tab"><tr><th>Name</th>' + F.map(function (f) { return "<th>" + esc(f.name) + "</th>"; }).join("") + "</tr>" +
        (E.length ? E.map(function (e) {
          if (e.geloescht) return '<tr class="weg"><td>' + esc(e.name) + '</td><td colspan="' + F.length + '">hat den Eintrag am ' + zeitKurz(e.geloescht) + " gelöscht (" + verlauf(e) + ")</td></tr>";
          return '<tr' + (e.ich ? ' class="ich"' : "") + "><td><b>" + esc(e.name) + '</b><span class="ls-zeit">' + verlauf(e) + "</span></td>" +
            F.map(function (f) { return "<td>" + esc(wertText(f, e.werte[f.id])) + "</td>"; }).join("") + "</tr>";
        }).join("") : '<tr><td colspan="' + (F.length + 1) + '" class="kt-grau">Noch niemand eingetragen.</td></tr>') + "</table></div>";
      box.innerHTML = html;
      var form = box.querySelector(".ls-form");
      function senden(zusatz) {
        var w = {};
        F.forEach(function (f) {
          if (f.art === "aufgaben") w[f.id] = [].map.call(form.querySelectorAll('[name="' + f.id + '"]:checked'), function (x) { return x.value; });
          else w[f.id] = (form.elements[f.id].value || "").trim();
        });
        if (zusatz) w[zusatz[0]] = (w[zusatz[0]] || []).concat([zusatz[1]]);
        laedt(form, true);
        api("l_eintragen", { id: id, werte: w }).then(function (a) {
          laedt(form, false);
          if (!a.ok) { fehler(form, a.fehler); form.scrollIntoView({ block: "center" }); return; }
          laden().then(function () { meldung(box, a.meldung, "gut"); });
        });
      }
      if (form) form.addEventListener("submit", function (ev) { ev.preventDefault(); senden(); });
      [].forEach.call(box.querySelectorAll("[data-uebernehmen]"), function (k) {
        k.addEventListener("click", function () { senden([k.getAttribute("data-uebernehmen"), k.getAttribute("data-opt")]); });
      });
      var weg = box.querySelector('[data-l="weg"]');
      if (weg) weg.addEventListener("click", function () {
        if (!confirm("Deinen Eintrag löschen? Alle sehen dann, dass du ihn gelöscht hast.")) return;
        api("l_loeschen", { id: id }).then(function (a) { if (!a.ok) return meldung(box, a.fehler, "schlecht"); laden().then(function () { meldung(box, a.meldung, "gut"); }); });
      });
      var csv = box.querySelector('[data-l="csv"]');
      if (csv) csv.addEventListener("click", function () {
        var q = function (s) { s = String(s == null ? "" : s); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
        var zeilen = [["Name"].concat(F.map(function (f) { return f.name; }), ["Erstellt", "Zuletzt geändert", "Gelöscht"])];
        E.forEach(function (e) {
          zeilen.push([e.name].concat(F.map(function (f) { return wertText(f, e.werte[f.id]); }),
            [zeitKurz(e.erstellt), zeitKurz((e.bearbeitet || []).slice(-1)[0]), zeitKurz(e.geloescht)]));
        });
        var blob = new Blob(["﻿" + zeilen.map(function (z) { return z.map(q).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
        var a = document.createElement("a"); a.href = URL.createObjectURL(blob);
        a.download = L.titel.replace(/[^\wäöüÄÖÜß -]+/g, "").trim() + ".csv"; document.body.appendChild(a); a.click(); a.remove();
      });
      var druck = box.querySelector('[data-l="druck"]');
      if (druck) druck.addEventListener("click", function () { window.print(); });
    }
    laden();
  }

  // Verwaltung -> Reiter "Listen"
  // Personenauswahl "Alle" / "Nur ausgewählte" (Listen)
  function personenWahl(nutzer, teilnehmer, titel) {
    var alle = teilnehmer === "alle", gew = alle ? [] : teilnehmer;
    return '<h3 style="margin-top:1rem">' + titel + "</h3>" +
      '<label class="kt-check"><input type="radio" name="pwer" value="alle"' + (alle ? " checked" : "") + "> <span>Alle angemeldeten Mitglieder (" + nutzer.length + ")</span></label>" +
      '<label class="kt-check"><input type="radio" name="pwer" value="wahl"' + (alle ? "" : " checked") + '> <span data-pzahl>Nur ausgewählte Personen' + (alle ? "" : " (" + gew.length + " gewählt)") + "</span></label>" +
      (alle ? "" : '<div class="uf-personen"><div class="kt-zeile" style="margin:0 0 .5rem"><input data-pfilter placeholder="Name suchen …"><button type="button" class="kt-mini" data-pkeine>keine</button></div><div class="uf-pliste">' +
        nutzer.map(function (x) { return '<label data-pname="' + esc(x.name.toLowerCase()) + '"><input type="checkbox" data-pperson value="' + esc(x.benutzer) + '"' + (gew.indexOf(x.benutzer) >= 0 ? " checked" : "") + "> " + esc(x.name) + "</label>"; }).join("") +
        "</div></div>");
  }
  function personenLesen(form, alt) {
    var r = form.querySelector("[name=pwer]:checked");
    if (!r || r.value === "alle") return "alle";
    var an = form.querySelectorAll("[data-pperson]");
    return an.length ? [].filter.call(an, function (c) { return c.checked; }).map(function (c) { return c.value; }) : (alt === "alle" ? [] : alt || []);
  }
  function personenBinden(form, neu) {
    [].forEach.call(form.querySelectorAll("[name=pwer]"), function (r) { r.addEventListener("change", neu); });
    [].forEach.call(form.querySelectorAll("[data-pperson]"), function (c) {
      c.addEventListener("change", function () { form.querySelector("[data-pzahl]").textContent = "Nur ausgewählte Personen (" + form.querySelectorAll("[data-pperson]:checked").length + " gewählt)"; });
    });
    var fi = form.querySelector("[data-pfilter]");
    if (fi) fi.addEventListener("input", function () {
      var q = fi.value.trim().toLowerCase();
      [].forEach.call(form.querySelectorAll("[data-pname]"), function (l) { l.hidden = q && l.getAttribute("data-pname").indexOf(q) < 0; });
    });
    var kb = form.querySelector("[data-pkeine]");
    if (kb) kb.addEventListener("click", function () { [].forEach.call(form.querySelectorAll("[data-pperson]"), function (c) { c.checked = false; }); neu(); });
  }

  function listenVerwaltung(box, LISTEN, neuZeichnen, fertig) {
    var S = listenVerwaltung.S || (listenVerwaltung.S = { edit: null });
    function feldZeile(f, i) {
      var opt = f.art === "auswahl" || f.art === "aufgaben";
      return '<div class="ls-feldzeile" data-fi="' + i + '"><input data-f="name" value="' + esc(f.name || "") + '" placeholder="Spaltenname">' +
        '<select data-f="art">' + Object.keys(L_ARTEN).map(function (a) { return '<option value="' + a + '"' + (f.art === a ? " selected" : "") + ">" + L_ARTEN[a] + "</option>"; }).join("") + "</select>" +
        '<input data-f="optionen" value="' + esc((f.optionen || []).join(", ")) + '" placeholder="Optionen mit Komma"' + (opt ? "" : ' class="ls-unsichtbar" tabindex="-1"') + ">" +
        '<label title="Pflicht"><input type="checkbox" data-f="pflicht"' + (f.pflicht ? " checked" : "") + "> Pflicht</label>" +
        '<label title="Summe oben anzeigen"><input type="checkbox" data-f="summe"' + (f.summe ? " checked" : "") + (f.art === "text" || f.art === "aufgaben" ? " disabled" : "") + "> Summe</label>" +
        '<button type="button" class="kt-mini rot" data-fweg="' + i + '">×</button></div>';
    }
    function editor() {
      var l = S.edit;
      return '<form class="kt-karte kt-form ls-editor" novalidate><b>' + (l.id ? "Liste bearbeiten" : "Neue Liste") + "</b>" +
        '<div class="ls-editor-kopf">' + feld("ltitel", "Titel", "text", 'value="' + esc(l.titel || "") + '"') +
        '<div class="kt-feld"><label>Sichtbar für</label><select name="sicht">' +
        [["entwurf", "niemand (Entwurf)"], ["verwaltung", "nur Verwaltung (zum Testen)"], ["mitglieder", "alle angemeldeten Mitglieder"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (l.sicht === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
        feld("von", "Sichtbar ab", "date", 'value="' + esc(l.von || "") + '"') + feld("bis", "bis", "date", 'value="' + esc(l.bis || "") + '"') + "</div>" +
        personenWahl(LISTEN.nutzer || [], l.teilnehmer || "alle", "Für wen? (gilt bei „alle angemeldeten Mitglieder“)") +
        '<div class="kt-feld"><label for="kt-ltext">Text</label><textarea id="kt-ltext" name="ltext" style="min-height:70px">' + esc(l.text || "") + "</textarea></div>" +
        '<label class="kt-check"><input type="checkbox" name="sofort"' + (l.sofort ? " checked" : "") + "> <span>Sofort sichtbar (Zeitraum ignorieren)</span></label>" +
        '<label class="kt-check"><input type="checkbox" name="startseite"' + (l.startseite ? " checked" : "") + "> <span>Auf der Startseite anzeigen (für angemeldete Mitglieder)</span></label>" +
        '<h3 style="margin-top:1.2rem">Spalten</h3><p class="kt-klein links">Der Name steht immer dabei. Spalten frei benennen; „Summe“ zeigt oben Gesamtzahl bzw. Anzahl je Option.</p>' +
        '<div class="ls-felderliste">' + (l.felder || []).map(feldZeile).join("") + "</div>" +
        '<p><button type="button" class="kt-mini" data-l="feld">+ Spalte</button></p>' +
        '<p class="kt-fehler" hidden></p><div class="kt-zeile"><button type="submit" class="kt-btn gruen">Speichern</button>' +
        '<button type="button" class="kt-btn leise" data-l="abbrechen">Abbrechen</button>' +
        (l.id ? '<button type="button" class="kt-btn rot" data-l="loeschen">Liste löschen</button>' : "") + "</div></form>";
    }
    function lesen(form) {
      var l = S.edit;
      l.titel = form.elements.ltitel.value.trim(); l.text = form.elements.ltext.value; l.sicht = form.elements.sicht.value;
      l.teilnehmer = personenLesen(form, l.teilnehmer);
      l.von = form.elements.von.value; l.bis = form.elements.bis.value; l.sofort = form.elements.sofort.checked; l.startseite = form.elements.startseite.checked;
      l.felder = [].map.call(form.querySelectorAll("[data-fi]"), function (z) {
        var alt = l.felder[+z.getAttribute("data-fi")] || {}, g = function (n) { return z.querySelector('[data-f="' + n + '"]'); };
        return { id: alt.id || "", name: g("name").value.trim(), art: g("art").value, pflicht: g("pflicht").checked, summe: g("summe").checked,
          optionen: g("optionen").value.split(",").map(function (o) { return o.trim(); }).filter(Boolean) };
      });
      return l;
    }
    var html = "";
    if (LISTEN && LISTEN.alt) html += '<p class="kt-warn">Das Apps Script kennt die Listen noch nicht: Listen.gs anlegen, Code.gs und Mitglieder.gs ersetzen, neue Version bereitstellen.</p>';
    var listen = (LISTEN && LISTEN.listen) || [];
    html += listen.length ? '<div class="kt-karte kt-tabelle-rahmen"><table class="ls-tab"><tr><th>Liste</th><th>Status</th><th>Für</th><th>Einträge</th><th></th></tr>' + listen.map(function (l) {
      return '<tr><td><b>' + esc(l.titel) + '</b></td><td><span class="ls-status ' + l.status + '">' + esc(lStatusText(l)) + "</span></td><td>" + (l.fuer > 0 ? l.fuer + " Pers." : "alle") + "</td><td>" + l.eintraege + "</td>" +
        '<td class="kt-akt"><button type="button" class="kt-mini" data-lbearb="' + esc(l.id) + '">Bearbeiten</button>' +
        '<a class="kt-mini" href="' + PFAD + "listen.html?id=" + encodeURIComponent(l.id) + '">Ansehen / Auswertung</a></td></tr>';
    }).join("") + "</table></div>" : '<p class="kt-klein links">Noch keine Listen.</p>';
    if (!S.edit) html += '<p class="kt-zeile" style="align-items:center"><button type="button" class="kt-btn gruen" data-l="neu">Neue Liste</button> <label class="ls-vorlage-wahl"><span class="kt-grau">Vorlage</span> <select class="ls-vorlage" data-l="vorlage">' +
      [["leer", "leer"], ["sommerfest", "Sommerfest"], ["zusage", "Zusage (ich komme / nicht)"], ["helfer", "Helferliste"], ["fahrt", "Fahrgemeinschaft"]].map(function (v) {
        return '<option value="' + v[0] + '">' + v[1] + "</option>"; }).join("") + "</select></label></p>";
    else html += editor();
    var teil = box.querySelector('[data-r="listen"].kt-reiter-inhalt');
    teil.innerHTML = html;
    var neu = teil.querySelector('[data-l="neu"]');
    if (neu) neu.addEventListener("click", function () {
      var v = L_VORLAGEN[teil.querySelector('[data-l="vorlage"]').value];
      S.edit = { titel: v.titel, felder: JSON.parse(JSON.stringify(v.felder)), sicht: "entwurf" }; neuZeichnen();
    });
    [].forEach.call(teil.querySelectorAll("[data-lbearb]"), function (k) {
      k.addEventListener("click", function () {
        var l = listen.filter(function (x) { return x.id === k.getAttribute("data-lbearb"); })[0];
        S.edit = JSON.parse(JSON.stringify(l.liste)); neuZeichnen();
      });
    });
    var form = teil.querySelector(".ls-editor");
    if (!form) return;
    personenBinden(form, function () { lesen(form); neuZeichnen(); });
    form.addEventListener("change", function (ev) {
      if (ev.target.getAttribute("data-f") === "art") { lesen(form); neuZeichnen(); }
    });
    form.querySelector('[data-l="feld"]').addEventListener("click", function () { lesen(form); S.edit.felder.push({ name: "", art: "text" }); neuZeichnen(); });
    [].forEach.call(form.querySelectorAll("[data-fweg]"), function (k) {
      k.addEventListener("click", function () { lesen(form); S.edit.felder.splice(+k.getAttribute("data-fweg"), 1); neuZeichnen(); });
    });
    form.querySelector('[data-l="abbrechen"]').addEventListener("click", function () { S.edit = null; neuZeichnen(); });
    var lw = form.querySelector('[data-l="loeschen"]');
    if (lw) lw.addEventListener("click", function () {
      if (!confirm("„" + S.edit.titel + "“ mit allen Einträgen endgültig löschen? Vorher ggf. unter „Ansehen“ als Excel/PDF sichern.")) return;
      api("l_admin_loeschen", { id: S.edit.id }).then(function (r) { if (r.ok) S.edit = null; fertig(r); });
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var l = lesen(form);
      if (!l.titel) return fehler(form, "Titel fehlt.");
      if (l.teilnehmer !== "alle" && !l.teilnehmer.length) return fehler(form, "Bitte Personen anhaken (oder „Alle“).");
      if (l.felder.some(function (f) { return (f.art === "auswahl" || f.art === "aufgaben") && !f.optionen.length; })) return fehler(form, "Bei Auswahl/Aufgaben bitte Optionen mit Komma eintragen.");
      laedt(form, true);
      api("l_admin_speichern", { liste: l }).then(function (r) { laedt(form, false); if (!r.ok) return fehler(form, r.fehler); S.edit = null; fertig(r); });
    });
  }

  // Startseite: Hinweis auf offene Listen (nur angemeldet)
  function listenHinweis(a) {
    if (!a || !a.listen || !document.querySelector("[data-geb-woche]")) return;
    var l = a.listen.filter(function (x) { return x.startseite; });
    if (!l.length || document.querySelector(".ls-hinweis")) return;
    var ziel = document.querySelector("main") || document.body;
    ziel.insertBefore(el('<div class="kt-leiste ls-hinweis">' + l.map(function (x) {
      return '<span><b>' + esc(x.titel) + "</b>" + (x.bis ? " – bis " + datumDe(x.bis) : "") + '</span><a href="' + PFAD + "listen.html?id=" + encodeURIComponent(x.id) + '">Eintragen</a>';
    }).join("") + "</div>"), ziel.firstChild);
  }

  // ---------- Spielerseiten: eigene Änderungen sofort, Admin-Ansicht ----------
  function spielerseite(a) {
    var oben = document.querySelector("[data-profil-slug]");
    if (!oben || !a) return;
    var slug = oben.getAttribute("data-profil-slug"), hatKonto = oben.hasAttribute("data-konto");
    var gbZeile = document.querySelector("[data-gb-zeile]");
    function gbSetzen(label, wert, zusatz) {
      if (!gbZeile) return;
      gbZeile.hidden = !wert;
      gbZeile.querySelector("dt").textContent = label;
      gbZeile.querySelector("dd").innerHTML = esc(wert) + (zusatz || "");
    }
    if (a.ich.slug === slug) {
      api("m_ich", { mitFoto: true }).then(function (r) {
        if (!r.ok) return;
        var p = r.profil, box = document.querySelector("[data-kt-text]");
        if (box) {
          var inhalt = textHtml(p.text) + linksHtml(p.lichess, p.chesscom);
          box.innerHTML = inhalt; box.hidden = !inhalt;
        }
        var img = document.querySelector(".sp-foto");
        if (p.foto) {
          if (!img) { img = el('<img class="sp-foto" alt="">'); oben.appendChild(img); }
          img.src = p.foto;
        } else if (img && img.getAttribute("data-konto")) img.remove();
        if (p.gb === "nichts") gbSetzen("Jahrgang", "");
        else if (p.gb === "oeffentlich") gbSetzen("Geburtstag", datumText(r.ich.geburtstag));
        else gbSetzen("Jahrgang", r.ich.jahr);
        if (!document.querySelector(".kt-eigen")) oben.parentNode.insertBefore(el('<div class="kt-leiste kt-eigen"><span>Deine Seite – Änderungen sehen andere nach ca. 30 Minuten.</span>' +
          '<a href="' + PFAD + 'mein-profil.html">Profil bearbeiten</a></div>'), oben);
      });
    }
    if (a.ich.darf.geburtstage) {
      geburtstage().then(function (g) {
        var m = g && g.liste.filter(function (x) { return x.slug === slug; })[0];
        if (m && !m.oeffentlich) {
          var alt = mlAlter(String(m.datum).slice(0, 10));
          gbSetzen("Geburtstag", datumText(m.datum) + (alt !== null && !isNaN(alt) ? " (" + alt + ")" : ""), ' <span class="kt-tag admin">nur für Admins</span>');
        }
      });
    }
    if (a.ich.darf.verwaltung && a.ich.slug !== slug) {
      var leiste = el('<div class="kt-leiste kt-admin"><span>Admin-Ansicht</span><span>' +
        (hatKonto ? '<button type="button" data-akt="ausblenden">Profil ausblenden</button>' : "") +
        '<a href="' + PFAD + 'verwaltung.html#nutzer">Konten verwalten</a></span></div>');
      oben.parentNode.insertBefore(leiste, oben.parentNode.firstChild);
      var aus = leiste.querySelector("[data-akt]");
      if (aus) aus.addEventListener("click", function () {
        if (!confirm("Profil ab dem nächsten Build ausblenden?")) return;
        api("m_admin", { aktion: "ausblenden", zielSlug: slug }).then(function (r) { alert(r.ok ? r.meldung : r.fehler); });
      });
    }
  }

  var GEB_PROMISE = null;
  function geburtstage() {
    if (GEB_PROMISE) return GEB_PROMISE;
    var c = null;
    try { c = JSON.parse(localStorage.getItem(GEB_KEY) || "null"); } catch (e) {}
    var gueltig = c && c.t === token() && Date.now() - c.zeit < GEB_STUNDEN * 3600000;
    var laden = function () {
      return api("m_geburtstage").then(function (r) {
        try { if (r.ok) localStorage.setItem(GEB_KEY, JSON.stringify({ t: token(), zeit: Date.now(), d: r })); else localStorage.removeItem(GEB_KEY); } catch (e) {}
        return r.ok ? r : null;
      });
    };
    if (gueltig) { if (Date.now() - c.zeit > 3600000) laden(); return (GEB_PROMISE = Promise.resolve(c.d)); }
    return (GEB_PROMISE = laden());
  }

  // Startseite: "Geburtstage diese Woche" für Berechtigte mit allen Mitgliedern
  function startseite(a) {
    var box = document.querySelector("[data-geb-woche]");
    if (!box || !a) return;
    geburtstage().then(function (g) { if (g) geburtstagHeute(g); });
    if (!a.ich.darf.geburtstage) return;
    var tage = +box.getAttribute("data-geb-woche") || 7;
    geburtstage().then(function (g) {
      if (!g) return;
      var heute = new Date(); heute.setHours(0, 0, 0, 0);
      var treffer = [];
      g.liste.forEach(function (m) {
        var p = m.datum.split("-").map(Number);
        for (var i = 0; i <= tage; i++) {
          var d = new Date(heute); d.setDate(d.getDate() + i);
          if (d.getMonth() + 1 === p[1] && d.getDate() === p[2]) treffer.push({ d: d, i: i, m: m, alter: d.getFullYear() - p[0] });
        }
      });
      treffer.sort(function (x, y) { return x.i - y.i; });
      if (!treffer.length) return;
      box.hidden = false;
      box.querySelector("ul").innerHTML = treffer.map(function (t) {
        return "<li><span><b>" + esc(t.m.vorname + " " + t.m.nachname) + '</b> <span class="st-meta">' +
          (t.i === 0 ? "heute" : WT[t.d.getDay()] + " " + ("0" + t.d.getDate()).slice(-2) + "." + ("0" + (t.d.getMonth() + 1)).slice(-2) + ".") +
          "</span>" + (t.m.oeffentlich ? "" : ' <span class="kt-tag admin">nur für Admins</span>') + "</span><em>wird " + t.alter + "</em></li>";
      }).join("");
    });
  }

  // ---------- Startseite: Geburtstag heute -> Banner + Konfetti ----------
  // Wer sieht es?  Admins / Recht "geburtstage": alle.  Das Geburtstagskind selbst: immer.
  // Sonst nur, wenn der eigene UND der Geburtstag des Geburtstagskinds öffentlich geteilt sind.
  function geburtstagHeute(g) {
    var jetzt = new Date(), md = zweistellig(jetzt.getMonth() + 1) + "-" + zweistellig(jetzt.getDate());
    var ich = g.ich, gesehen = {}, kinder = [];
    (g.liste || []).concat(ich ? [ich] : []).forEach(function (m) {
      if (!m || !m.datum || gesehen[m.slug] || m.datum.slice(5) !== md) return;
      gesehen[m.slug] = 1;
      var selbst = !!ich && m.slug === ich.slug;
      if (g.alle || selbst || (ich && ich.oeffentlich && m.oeffentlich))
        kinder.push({ m: m, selbst: selbst, alter: jetzt.getFullYear() - +m.datum.slice(0, 4) });
    });
    if (!kinder.length) return;
    kinder.sort(function (x, y) { return y.selbst - x.selbst; });
    var eigen = kinder[0].selbst, andere = kinder.filter(function (k) { return !k.selbst; });
    var text = eigen ? "<b>Alles Gute zum Geburtstag, " + esc(kinder[0].m.vorname) + "!</b>" : "";
    if (andere.length) text += (eigen ? "<br>" : "") + "Heute " + (andere.length > 1 ? "haben " : "hat ") +
      andere.map(function (k) { return "<b>" + esc(k.m.vorname + " " + k.m.nachname) + "</b> (" + k.alter + ")"; }).join(" und ") + " Geburtstag!";
    var t = document.createElement("div");
    t.className = "geb-banner";
    t.innerHTML = '<button type="button" class="geb-text" title="Nochmal Konfetti">' + text + '</button><button type="button" class="geb-zu" aria-label="Schließen">×</button>';
    document.body.appendChild(t);
    t.querySelector(".geb-text").onclick = function () { konfetti(true); };
    t.querySelector(".geb-zu").onclick = function () { t.remove(); };
    // Konfetti einmal pro Tag und Browser von selbst, danach per Klick aufs Banner
    var k = "afk-konfetti", wert = jetzt.getFullYear() + "-" + md + ":" + kinder.map(function (x) { return x.m.slug; }).join(",");
    var schon = false; try { schon = localStorage.getItem(k) === wert; localStorage.setItem(k, wert); } catch (e) {}
    if (!schon) setTimeout(konfetti, 400);
  }

  // "Animationen reduzieren" (Windows/Mac/Handy): kein automatisches Konfetti, nur nach Klick aufs Banner
  function konfetti(geklickt) {
    if (!geklickt && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.createElement("canvas"), x = c.getContext("2d"), dpr = window.devicePixelRatio || 1;
    c.className = "geb-konfetti"; document.body.appendChild(c);
    function groesse() { c.width = innerWidth * dpr; c.height = innerHeight * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); }
    groesse(); addEventListener("resize", groesse);
    var farben = ["#6f9fd8", "#1c2d52", "#e6c15a", "#ffffff", "#e0675a", "#5fd08a", "#b98cf0"], teile = [];
    var w = innerWidth, h = innerHeight, n = Math.min(420, Math.round(w * h / 3500));
    function schuss(vonX, richtung, anzahl) {
      for (var i = 0; i < anzahl; i++) {
        var winkel = (-60 - Math.random() * 35) * Math.PI / 180, v = 9 + Math.random() * 13;
        teile.push({ x: vonX, y: h + 10, vx: Math.cos(winkel) * v * richtung, vy: Math.sin(winkel) * v * (0.9 + h / 1600),
          w: 6 + Math.random() * 7, h: 9 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * .35,
          f: farben[(Math.random() * farben.length) | 0], kipp: Math.random() * 6, rund: Math.random() < .25 });
      }
    }
    schuss(0, 1, n / 2); schuss(w, -1, n / 2);
    setTimeout(function () { for (var i = 0; i < n / 2; i++) teile.push({ x: Math.random() * w, y: -20 - Math.random() * 200, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 3,
      w: 6 + Math.random() * 7, h: 9 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * .3, f: farben[(Math.random() * farben.length) | 0], kipp: Math.random() * 6, rund: Math.random() < .25 }); }, 700);
    var start = performance.now();
    (function bild(t) {
      x.clearRect(0, 0, w = innerWidth, h = innerHeight);
      var aktiv = 0;
      teile.forEach(function (p) {
        p.vy += 0.28; p.vx *= 0.985; p.vy = Math.min(p.vy, 6.5); p.x += p.vx + Math.sin(p.kipp) * .8; p.y += p.vy; p.r += p.vr; p.kipp += .08;
        if (p.y > h + 40) return;
        aktiv++;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.cos(p.kipp));
        x.fillStyle = p.f;
        if (p.rund) { x.beginPath(); x.arc(0, 0, p.w / 2, 0, 7); x.fill(); } else x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        x.restore();
      });
      if (aktiv && t - start < 9000) requestAnimationFrame(bild);
      else { removeEventListener("resize", groesse); c.remove(); }
    })(start);
  }

  // ---------- Terminfinder (Umfragen: wann können alle?) ----------
  var U_WT = { Mo: "Montag", Di: "Dienstag", Mi: "Mittwoch", Do: "Donnerstag", Fr: "Freitag", Sa: "Samstag", So: "Sonntag" };
  var U_WTK = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  function uTermin(o) {
    if (o.datum) {
      var p = o.datum.split("-").map(Number), d = new Date(p[0], p[1] - 1, p[2]), kurz = zweistellig(p[2]) + "." + zweistellig(p[1]) + ".";
      return { wt: WT[d.getDay()], gross: zweistellig(p[2]), klein: MONATE[p[1] - 1].slice(0, 3), kopf: kurz, zeit: o.zeit || "",
        lang: WT[d.getDay()] + " " + kurz + p[0] + (o.zeit ? ", " + o.zeit + " Uhr" : "") };
    }
    return { wt: o.wt, gross: o.wt, klein: "", kopf: U_WT[o.wt] || o.wt, zeit: o.zeit || "", lang: (U_WT[o.wt] || o.wt) + (o.zeit ? ", " + o.zeit + " Uhr" : ""), woche: true };
  }
  function uSortKey(o) { return (o.datum || "9999-" + U_WTK.indexOf(o.wt)) + " " + (o.zeit || ""); }
  function uTagKey(o) { return o.datum || "w" + U_WTK.indexOf(o.wt); }
  function uTagText(o) {
    if (!o.datum) return U_WT[o.wt] || o.wt;
    var p = o.datum.split("-").map(Number);
    return WT[new Date(p[0], p[1] - 1, p[2]).getDay()] + " " + zweistellig(p[2]) + "." + zweistellig(p[1]) + ".";
  }
  function uKW(iso) {     // ISO-Kalenderwoche
    var p = iso.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2])), t = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - t);
    return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }
  // Viele Termine (Tage × Uhrzeiten) -> Raster statt langer Tabelle
  function uIstRaster(O) {
    var tage = {}, zeiten = {};
    O.forEach(function (o) { tage[uTagKey(o)] = 1; zeiten[o.zeit || ""] = 1; });
    return O.length > 10 && Object.keys(tage).length >= 2;
  }

  // Reiter "Mitmachen" oben im Menü: Umfragen + Listen, die für mich da sind (farbig, rote Zahl = noch offen)
  function mitmachenDinge(a) {
    var d = [];
    (a && a.umfragen || []).forEach(function (u) { d.push({ art: "umfrage", id: u.id, titel: u.titel, offen: u.offen, neu: u.neu || 0, fest: u.fest }); });
    (a && a.listen || []).forEach(function (l) { d.push({ art: "liste", id: l.id, titel: l.titel, offen: l.offen, bis: l.bis }); });
    return d;
  }
  function mitmachenReiter(a) {
    var alt = document.querySelector(".nav-umfrage");
    if (alt) alt.remove();
    var nav = document.querySelector(".kopf nav"), d = mitmachenDinge(a);
    if (!nav || !d.length) return;
    var offen = d.filter(function (x) { return x.offen; }).length;
    var ziel = d.length === 1 ? (d[0].art === "umfrage" ? "umfrage.html" : "listen.html") + "?id=" + encodeURIComponent(d[0].id) : "mitmachen.html";
    var link = el('<a class="nav-umfrage" href="' + PFAD + ziel + '">Mitmachen' + (offen ? ' <em title="noch nichts eingetragen">' + offen + "</em>" : "") + "</a>");
    if (/(mitmachen|umfrage|listen)\.html$/.test(location.pathname)) link.setAttribute("aria-current", "page");
    nav.appendChild(link);
  }
  function seiteMitmachen(box) {
    if (!token()) return bitteAnmelden(box, "Nur für angemeldete Mitglieder.");
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    ich().then(function (a) { if (a) zeigen(a); });          // sofort der gespeicherte Stand
    ich(true).then(function (a) {
      if (!a) return bitteAnmelden(box, "Bitte neu anmelden.");
      zeigen(a);
    });
    function zeigen(a) {
      mitmachenReiter(a);
      var d = mitmachenDinge(a);
      function karte(x) {
        var st = x.art === "umfrage"
          ? (x.fest ? '<span class="uf-st fest">Termin steht fest</span>' : x.neu ? '<span class="uf-st offen">' + x.neu + " neue Termine – bitte nachtragen</span>"
            : x.offen ? '<span class="uf-st offen">noch nicht abgestimmt</span>' : '<span class="uf-st ok">abgestimmt</span>')
          : (x.offen ? '<span class="uf-st offen">noch nicht eingetragen</span>' : '<span class="uf-st ok">eingetragen</span>') +
            (x.bis ? '<span class="kt-grau">bis ' + datumDe(x.bis) + "</span>" : "");
        return '<a class="kt-karte ls-karte" href="' + PFAD + (x.art === "umfrage" ? "umfrage.html" : "listen.html") + "?id=" + encodeURIComponent(x.id) + '"><b>' + esc(x.titel) + "</b>" + st + "</a>";
      }
      var u = d.filter(function (x) { return x.art === "umfrage"; }), l = d.filter(function (x) { return x.art === "liste"; });
      box.innerHTML = (!d.length ? '<p class="kt-klein links">Gerade gibt es nichts für dich – schön!</p>' : "") +
        (u.length ? '<h2 class="mm-kopf">Umfragen</h2><div class="kt-nutzer">' + u.map(karte).join("") + "</div>" : "") +
        (l.length ? '<h2 class="mm-kopf">Listen</h2><div class="kt-nutzer">' + l.map(karte).join("") + "</div>" : "") +
        '<p class="kt-klein links" style="margin-top:1.4rem">Ältere Umfragen und alle Listen: <a href="' + PFAD + 'umfrage.html">Umfragen</a> · <a href="' + PFAD + 'listen.html">Listen</a></p>';
    }
  }

  function seiteUmfrage(box) {
    if (!token()) return bitteAnmelden(box, "Umfragen sind nur für angemeldete Mitglieder.");
    var id = new URLSearchParams(location.search).get("id");
    var h1 = document.querySelector("main h1");
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    if (!id) {
      return schnell("umf", function () { return api("u_laden", {}); }, function (r, frisch) {
        if (!r.ok) return frisch ? bitteAnmelden(box, r.fehler) : null;
        var mein = r.umfragen.filter(function (u) { return u.eingeladen && u.aktuell; });
        if (mein.length === 1 && !r.verwalter) return location.replace("?id=" + encodeURIComponent(mein[0].id));
        function karte(u) {
          var st = u.fest ? '<span class="uf-st fest">Termin: ' + esc(uTermin(u.fest).lang) + "</span>"
            : !u.eingeladen ? '<span class="uf-st">nicht eingeladen (Verwaltung)</span>'
            : u.abgestimmt ? (u.neu ? '<span class="uf-st offen">' + u.neu + " neue Termine – bitte nachtragen</span>" : '<span class="uf-st ok">abgestimmt</span>')
            : '<span class="uf-st offen">noch nicht abgestimmt</span>';
          return '<a class="kt-karte ls-karte" href="?id=' + encodeURIComponent(u.id) + '"><b>' + esc(u.titel) + "</b>" + st +
            '<span class="kt-grau">' + u.antworten + " Antworten" + (u.bis && !u.fest ? " · bis " + datumDe(u.bis) : "") + "</span></a>";
        }
        var akt = r.umfragen.filter(function (u) { return u.aktuell; }), alt = r.umfragen.filter(function (u) { return !u.aktuell; });
        box.innerHTML = (akt.length ? '<div class="kt-nutzer">' + akt.map(karte).join("") + "</div>" : '<p class="kt-klein links">Gerade gibt es keine Umfrage für dich.</p>') +
          (alt.length ? '<h3 style="margin-top:1.6rem">Ältere</h3><div class="kt-nutzer">' + alt.map(karte).join("") + "</div>" : "") +
          (r.verwalter ? '<p style="margin-top:1.2rem"><a class="kt-btn leise" href="' + PFAD + 'verwaltung.html#terminfinder">Umfragen verwalten / neu anlegen</a></p>' : "");
      });
    }
    var R = null, MEIN = {}, KOMM = "", GEKLICKT = false;
    function laden(neu) {
      if (neu) { GEKLICKT = false; try { localStorage.removeItem("afk-c:umf-" + id); } catch (e) {} }
      return schnell("umf-" + id, function () { return api("u_laden", { id: id }); }, function (r, frisch) {
        if (!r.ok) return frisch ? bitteAnmelden(box, r.fehler) : null;
        if (frisch && GEKLICKT) { R = r; return; }       // schon angeklickt: Auswahl nicht überschreiben
        R = r;
        var ich = r.zeilen.filter(function (z) { return z.ich; })[0];
        MEIN = ich && ich.antworten ? JSON.parse(JSON.stringify(ich.antworten)) : {};
        KOMM = ich ? ich.kommentar : "";
        zeichnen();
      });
    }
    function zeichnen() {
      var U = R.umfrage, Z = R.zeilen, O = U.optionen, darf = R.darfAbstimmen, n = Z.length;
      if (h1) h1.textContent = U.titel;
      function antwort(z, oid) { return z.ich ? MEIN[oid] : (z.antworten || {})[oid]; }
      var zahl = O.map(function (o) {
        var j = 0, v = 0;
        Z.forEach(function (z) { var a = antwort(z, o.id); if (a === "j") j++; if (a === "v") v++; });
        return { j: j, v: v };
      });
      var best = -1;
      zahl.forEach(function (c, i) { if (c.j > 0 && (best < 0 || c.j > zahl[best].j || (c.j === zahl[best].j && c.v > zahl[best].v))) best = i; });
      if (U.fest) best = O.map(function (o) { return o.id; }).indexOf(U.fest);
      function kl(i) { return i === best ? " uf-best" : ""; }
      var ichZ = Z.filter(function (z) { return z.ich; })[0];
      var neuIds = {};
      if (ichZ && ichZ.antworten && !U.fest) O.forEach(function (o) { if ((o.seit || 0) > (ichZ.zeit || 0) && !ichZ.antworten[o.id]) neuIds[o.id] = 1; });
      var neuAnz = Object.keys(neuIds).length;
      function neuMarke(o) { return neuIds[o.id] ? ' <span class="uf-neutag">neu</span>' : ""; }
      var raster = uIstRaster(O);
      function wahl(oid, gross) {
        return '<span class="uf-wahl' + (gross ? " gross" : "") + '">' + ["j", "v", "x"].map(function (w) {
          return '<button type="button" data-uo="' + esc(oid) + '" data-uw="' + w + '" class="' + (MEIN[oid] === w ? "an " + w : "") + '" aria-label="' +
            { j: "kann", v: "vielleicht", x: "kann nicht" }[w] + '">' + { j: "✓", v: "?", x: "✗" }[w] + "</button>";
        }).join("") + "</span>";
      }
      var meta = '<p class="uf-meta"><span class="kt-tag mitglied">' + (U.teilnehmer === "alle" ? "alle Mitglieder" : n + " eingeladen") + "</span> " +
        (U.von_wer ? "von " + esc(U.von_wer) : "") + (U.bis && !U.fest ? " · abstimmen bis " + datumDe(U.bis) : "") +
        " · " + Z.filter(function (z) { return z.antworten; }).length + " von " + n + " haben abgestimmt</p>";
      var html = '<p class="kt-meldung" hidden></p>' + meta + (U.text ? '<div class="uf-text">' + textHtml(U.text) + "</div>" : "");
      if (U.fest) html += '<div class="uf-fest">Der Termin steht fest: <b>' + esc(uTermin(O[best]).lang) + "</b></div>";
      else if (U.abgelaufen) html += '<p class="kt-hinweis">Die Abstimmung ist beendet – der Termin wird bald festgelegt.</p>';
      else if (!R.eingeladen) html += '<p class="kt-hinweis">Du bist nicht eingeladen und siehst die Umfrage nur als Verwaltung.</p>';
      if (neuAnz && darf) html += '<p class="uf-neuhinweis">' + (neuAnz === 1 ? "1 neuer Termin" : neuAnz + " neue Termine") + " seit deiner letzten Antwort – bitte nachtragen und speichern.</p>";
      if (raster) html += rasterHtml();
      // PC: Tabelle
      if (!raster) html += '<div class="kt-karte uf-pc"><div class="uf-scroll"><table class="uf-tab"><tr><th class="uf-name">Name</th>' + O.map(function (o, i) {
        var t = uTermin(o);
        return '<th class="' + kl(i) + '"><span class="uf-wt">' + esc(t.woche ? "jeden" : t.wt) + neuMarke(o) + '</span><span class="uf-dt">' + esc(t.kopf) + '</span><span class="uf-uz">' + esc(t.zeit || "") + "</span></th>";
      }).join("") + '<th class="uf-name">Kommentar</th></tr>' + Z.map(function (z) {
        if (z.ich && darf) {
          return '<tr class="uf-ich"><td class="uf-name">' + esc(z.name) + " (du)</td>" + O.map(function (o, i) { return '<td class="' + kl(i) + '">' + wahl(o.id) + "</td>"; }).join("") +
            '<td class="uf-name"><input class="uf-komm" data-uk maxlength="200" placeholder="Kommentar" value="' + esc(KOMM) + '"></td></tr>';
        }
        return "<tr" + (z.ich ? ' class="uf-ich"' : "") + '><td class="uf-name">' + esc(z.name) + (z.ich ? " (du)" : "") +
          (!z.antworten ? ' <span class="kt-grau">– noch offen</span>' : "") + "</td>" + O.map(function (o, i) {
          var a = antwort(z, o.id);
          return '<td class="uf-' + (a || "leer") + kl(i) + '">' + ({ j: "✓", v: "?", x: "✗" }[a] || "·") + "</td>";
        }).join("") + '<td class="uf-name uf-k">' + esc(z.ich ? KOMM : z.kommentar) + "</td></tr>";
      }).join("") + '<tr class="uf-summe"><td class="uf-name">können</td>' + zahl.map(function (c, i) {
        return '<td class="' + kl(i) + '">' + c.j + (c.v ? ' <span class="uf-vl">+' + c.v + "?</span>" : "") + "</td>";
      }).join("") + "<td></td></tr></table></div></div>";
      // Handy: Karten
      if (!raster) html += '<div class="kt-karte uf-handy">' + O.map(function (o, i) {
        var t = uTermin(o), c = zahl[i];
        var namen = function (w) { return Z.filter(function (z) { return antwort(z, o.id) === w; }).map(function (z) { return z.name.split(" ")[0]; }).join(", "); };
        var nj = namen("j"), nv = namen("v"), nx = namen("x");
        return '<div class="uf-opt' + kl(i) + '"><div class="uf-datum"><div class="uf-wt">' + esc(t.woche ? "jeden" : t.wt) + '</div><div class="uf-gross">' + esc(t.gross) +
          '</div><div class="uf-uz">' + esc((t.klein ? t.klein + " · " : "") + (t.zeit || "")) + "</div></div><div>" +
          "<b>" + c.j + " von " + n + "</b> können" + (c.v ? ' <span class="uf-vl">+' + c.v + " vielleicht</span>" : "") +
          (i === best ? ' <span class="uf-bestwort">' + (U.fest ? "festgelegt" : "bester Termin") + "</span>" : "") + neuMarke(o) +
          '<div class="uf-balken"><i style="width:' + (n ? c.j / n * 100 : 0) + '%" class="j"></i><i style="width:' + (n ? c.v / n * 100 : 0) + '%" class="v"></i></div>' +
          '<div class="uf-namen">' + (nj ? "✓ " + esc(nj) : "") + (nv ? " · ? " + esc(nv) : "") + (nx ? " · ✗ " + esc(nx) : "") + "</div></div>" +
          (darf && R.eingeladen ? '<div class="uf-knoepfe">' + wahl(o.id, true) + "</div>" : "") + "</div>";
      }).join("") + (darf ? '<div class="uf-handy-komm"><input class="uf-komm" data-uk maxlength="200" placeholder="Kommentar (z. B. kann erst ab 20 Uhr)" value="' + esc(KOMM) + '"></div>' : "") +
        (Z.some(function (z) { return z.kommentar && !z.ich; }) ? '<div class="uf-namen" style="margin-top:.8rem">' + Z.filter(function (z) { return z.kommentar && !z.ich; }).map(function (z) {
          return "<b>" + esc(z.name.split(" ")[0]) + ":</b> " + esc(z.kommentar); }).join("<br>") + "</div>" : "") + "</div>";
      function rasterHtml() {
        var tage = [], zeiten = [], idx = {};
        O.forEach(function (o, i) {
          var k = uTagKey(o);
          if (tage.indexOf(k) < 0) tage.push(k);
          if (zeiten.indexOf(o.zeit || "") < 0) zeiten.push(o.zeit || "");
          idx[k + "|" + (o.zeit || "")] = i;
        });
        zeiten.sort();
        var tagOpt = {};
        O.forEach(function (o) { (tagOpt[uTagKey(o)] = tagOpt[uTagKey(o)] || []).push(o); });
        function namen(o, w) { return Z.filter(function (z) { return antwort(z, o.id) === w; }).map(function (z) { return z.name; }).join(", "); }
        var kw = null, zeilen = "";
        tage.forEach(function (k) {
          var o0 = tagOpt[k][0];
          if (o0.datum && uKW(o0.datum) !== kw) {
            kw = uKW(o0.datum);
            zeilen += '<tr class="uf-kw"><td colspan="' + (zeiten.length + 1) + '">KW ' + kw + "</td></tr>";
          }
          var alleJ = tagOpt[k].every(function (o) { return MEIN[o.id] === "j"; });
          zeilen += "<tr><th class=\"uf-tag\">" + (darf ? '<button type="button" data-utag="' + esc(k) + '" title="' + (alleJ ? "ganzen Tag zurücknehmen" : "ganzer Tag: kann") + '">' + esc(uTagText(o0)) + "</button>" : esc(uTagText(o0))) + "</th>" +
            zeiten.map(function (zt) {
              var i = idx[k + "|" + zt];
              if (i === undefined) return '<td class="uf-rleer"></td>';
              var o = O[i], c = zahl[i], st = MEIN[o.id] || "", a = n ? c.j / n : 0;
              var tip = uTermin(o).lang + "\n✓ " + (namen(o, "j") || "–") + (c.v ? "\n? " + namen(o, "v") : "");
              var inhalt = (c.j || "") + (c.v ? '<small>+' + c.v + "</small>" : "");
              var stil = c.j ? "background:rgba(46,125,79," + (0.12 + 0.75 * a).toFixed(2) + ");" + (a > 0.55 ? "color:#fff;" : "") : "";
              var klasse = "uf-rz" + (st ? " mein-" + st : "") + (i === best ? " uf-rbest" : "") + (neuIds[o.id] ? " uf-rneu" : "");
              return '<td><' + (darf ? 'button type="button" data-uz="' + esc(o.id) + '"' : "span") + ' class="' + klasse + '" style="' + stil + '" title="' + esc(tip) + '">' + inhalt + "</" + (darf ? "button" : "span") + "></td>";
            }).join("") + "</tr>";
        });
        var top = O.map(function (o, i) { return { o: o, c: zahl[i], i: i }; }).filter(function (x) { return x.c.j || x.c.v; })
          .sort(function (x, y) { return y.c.j - x.c.j || y.c.v - x.c.v || x.i - y.i; }).slice(0, 3);
        return '<div class="kt-karte uf-rasterkarte">' +
          (darf ? '<p class="kt-klein links" style="margin-top:0">Tippe die Zeiten an, an denen du kannst: 1× = <b class="uf-ja">✓ kann</b>, 2× = <b class="uf-vl">? vielleicht</b>, 3× = zurück. ' +
            "Tippen auf den Tag = ganzer Tag ✓. Die Zahl zeigt, wie viele können (je dunkler, desto mehr).</p>" : "") +
          '<div class="uf-scroll"><table class="uf-raster"><tr><th></th>' + zeiten.map(function (z) { return "<th>" + esc(z || "ganztags") + "</th>"; }).join("") + "</tr>" + zeilen + "</table></div>" +
          (top.length ? '<div class="uf-top"><b>Am besten:</b>' + top.map(function (x) {
            return "<div>" + esc(uTermin(x.o).lang) + " – <b>" + x.c.j + " von " + n + "</b>" + (x.c.v ? ' <span class="uf-vl">+' + x.c.v + "?</span>" : "") +
              '<span class="uf-namen"> · ✓ ' + esc(namen(x.o, "j") || "–") + "</span></div>";
          }).join("") + "</div>" : "") +
          (darf ? '<div class="uf-handy-komm"><input class="uf-komm" data-uk maxlength="200" placeholder="Kommentar (z. B. kann erst ab 20 Uhr)" value="' + esc(KOMM) + '"></div>' : "") +
          (Z.some(function (z) { return z.kommentar && !z.ich; }) ? '<div class="uf-namen" style="margin-top:.8rem">' + Z.filter(function (z) { return z.kommentar && !z.ich; }).map(function (z) {
            return "<b>" + esc(z.name) + ":</b> " + esc(z.kommentar); }).join("<br>") + "</div>" : "") +
          '<div class="uf-namen" style="margin-top:.6rem">Abgestimmt: ' + (Z.filter(function (z) { return z.antworten; }).map(function (z) { return esc(z.name); }).join(", ") || "noch niemand") +
          (Z.some(function (z) { return !z.antworten; }) ? " · offen: " + Z.filter(function (z) { return !z.antworten; }).map(function (z) { return esc(z.name); }).join(", ") : "") + "</div></div>";
      }
      if (darf) html += '<div class="kt-zeile"><button type="button" class="kt-btn gruen" data-us>Speichern</button><span class="kt-grau">Nochmal tippen nimmt die Auswahl zurück. Ändern geht bis zum Festlegen.</span></div>';
      if (R.verwalter) {
        html += '<div class="kt-karte uf-verw"><b>Verwaltung</b><div class="kt-zeile">' + (U.fest
          ? '<button type="button" class="kt-btn leise" data-uf="">Wieder öffnen</button>'
          : '<select data-ufw>' + O.map(function (o, i) { return { o: o, i: i }; }).sort(function (x, y) { return raster ? (zahl[y.i].j - zahl[x.i].j || zahl[y.i].v - zahl[x.i].v || x.i - y.i) : x.i - y.i; }).map(function (x) {
              var o = x.o, i = x.i;
              return '<option value="' + esc(o.id) + '"' + (i === best ? " selected" : "") + ">" + esc(uTermin(o).lang) + " (" + zahl[i].j + (zahl[i].v ? " +" + zahl[i].v + "?" : "") + ")</option>"; }).join("") +
            '</select><button type="button" class="kt-btn" data-uf="x">Diesen Termin nehmen</button>') +
          '<a class="kt-btn leise" href="' + PFAD + 'verwaltung.html#terminfinder">Bearbeiten</a></div></div>';
      }
      box.innerHTML = html;
      [].forEach.call(box.querySelectorAll("[data-uo]"), function (k) {
        k.addEventListener("click", function () {
          var oid = k.getAttribute("data-uo"), w = k.getAttribute("data-uw");
          GEKLICKT = true;
          if (MEIN[oid] === w) delete MEIN[oid]; else MEIN[oid] = w;
          var y = window.scrollY; zeichnen(); window.scrollTo(0, y);
        });
      });
      [].forEach.call(box.querySelectorAll("[data-uz]"), function (k) {
        k.addEventListener("click", function () {
          var oid = k.getAttribute("data-uz"), w = MEIN[oid];
          GEKLICKT = true;
          if (!w || w === "x") MEIN[oid] = "j"; else if (w === "j") MEIN[oid] = "v"; else delete MEIN[oid];
          var y = window.scrollY; zeichnen(); window.scrollTo(0, y);
        });
      });
      [].forEach.call(box.querySelectorAll("[data-utag]"), function (k) {
        k.addEventListener("click", function () {
          var tag = k.getAttribute("data-utag"), liste = O.filter(function (o) { return uTagKey(o) === tag; });
          GEKLICKT = true;
          var alle = liste.every(function (o) { return MEIN[o.id] === "j"; });
          liste.forEach(function (o) { if (alle) delete MEIN[o.id]; else MEIN[o.id] = "j"; });
          var y = window.scrollY; zeichnen(); window.scrollTo(0, y);
        });
      });
      [].forEach.call(box.querySelectorAll("[data-uk]"), function (f) {
        f.addEventListener("input", function () {
          KOMM = f.value; GEKLICKT = true;
          [].forEach.call(box.querySelectorAll("[data-uk]"), function (g) { if (g !== f) g.value = KOMM; });
        });
      });
      var s = box.querySelector("[data-us]");
      if (s) s.addEventListener("click", function () {
        if (!Object.keys(MEIN).length && !confirm("Du hast nichts angekreuzt – das heißt: du kannst an keinem Termin. So speichern?")) return;
        s.disabled = true;
        api("u_abstimmen", { id: id, antworten: MEIN, kommentar: KOMM }).then(function (a) {
          s.disabled = false;
          if (!a.ok) return meldung(box, a.fehler, "schlecht");
          ich(true).then(mitmachenReiter);
          laden(true).then(function () { meldung(box, a.meldung, "gut"); });
        });
      });
      [].forEach.call(box.querySelectorAll("[data-uf]"), function (k) {
        k.addEventListener("click", function () {
          var opt = k.getAttribute("data-uf") ? box.querySelector("[data-ufw]").value : "";
          if (opt && !confirm("„" + uTermin(O.filter(function (o) { return o.id === opt; })[0]).lang + "“ festlegen? Danach kann niemand mehr abstimmen.")) return;
          k.disabled = true;
          api("u_admin_festlegen", { id: id, option: opt }).then(function (a) {
            if (!a.ok) { k.disabled = false; return meldung(box, a.fehler, "schlecht"); }
            laden(true).then(function () { meldung(box, a.meldung, "gut"); });
          });
        });
      });
    }
    laden();
  }

  // Verwaltung → Reiter "Terminfinder"
  function umfragenVerwaltung(box, UMF, neuZeichnen, fertig) {
    var S = umfragenVerwaltung.S || (umfragenVerwaltung.S = { edit: null, art: "datum" });
    var teil = box.querySelector('[data-r="terminfinder"].kt-reiter-inhalt');
    if (!teil) return;
    var nutzer = (UMF && UMF.nutzer) || [], liste = (UMF && UMF.umfragen) || [];
    var html = UMF && UMF.alt ? '<p class="kt-warn">Das Apps Script kennt den Terminfinder noch nicht: neue Version hochladen (Alles aktualisieren macht das).</p>' : "";
    if (!S.edit) {
      html += liste.length ? '<div class="kt-karte kt-tabelle-rahmen"><table class="ls-tab"><tr><th>Umfrage</th><th>Termine</th><th>Eingeladen</th><th>Antworten</th><th>Stand</th><th></th></tr>' + liste.map(function (u) {
        var fest = u.fest ? u.optionen.filter(function (o) { return o.id === u.fest; })[0] : null;
        return "<tr><td><b>" + esc(u.titel) + "</b></td><td>" + u.optionen.length + "</td><td>" + (u.eingeladen < 0 ? "alle" : u.eingeladen) + "</td><td>" + u.antworten + "</td>" +
          "<td>" + (fest ? '<span class="ls-status sichtbar">fest: ' + esc(uTermin(fest).lang) + "</span>" : u.abgelaufen ? '<span class="ls-status beendet">Frist vorbei</span>' : '<span class="ls-status geplant">läuft</span>') + "</td>" +
          '<td class="kt-akt"><button type="button" class="kt-mini" data-ubearb="' + esc(u.id) + '">Bearbeiten</button>' +
          '<a class="kt-mini" href="' + PFAD + "umfrage.html?id=" + encodeURIComponent(u.id) + '">Ansehen</a></td></tr>';
      }).join("") + "</table></div>" : '<p class="kt-klein links">Noch keine Umfragen.</p>';
      html += '<p><button type="button" class="kt-btn gruen" data-u="neu">Neue Umfrage</button></p>' +
        '<p class="kt-klein links">Nur die Eingeladenen sehen die Umfrage – oben im Menü erscheint für sie der Reiter „Umfrage“. Es gibt keinen Link zum Weitergeben; ' +
        "wer noch kein Konto hat, muss sich erst registrieren und kann dann dazugenommen werden.</p>";
      teil.innerHTML = html;
      var nb = teil.querySelector('[data-u="neu"]');
      nb.addEventListener("click", function () { S.edit = { titel: "", text: "", bis: "", optionen: [], teilnehmer: [] }; neuZeichnen(); });
      [].forEach.call(teil.querySelectorAll("[data-ubearb]"), function (k) {
        k.addEventListener("click", function () {
          var u = liste.filter(function (x) { return x.id === k.getAttribute("data-ubearb"); })[0];
          S.edit = JSON.parse(JSON.stringify({ id: u.id, titel: u.titel, text: u.text, bis: u.bis, optionen: u.optionen, teilnehmer: u.teilnehmer, fest: u.fest }));
          neuZeichnen();
        });
      });
      return;
    }
    var E = S.edit, alle = E.teilnehmer === "alle", gew = alle ? [] : E.teilnehmer;
    E.optionen.sort(function (a, b) { return uSortKey(a).localeCompare(uSortKey(b)); });
    function terminListe() {     // nach Woche und Tag gruppiert, × je Termin, "Tag löschen" je Tag
      if (!E.optionen.length) return '<p class="kt-grau" style="margin:.3rem 0 .8rem">Noch keine – unten hinzufügen.</p>';
      var out = "", kw = null, tag = null;
      E.optionen.forEach(function (o, i) {
        var k = uTagKey(o);
        if (k !== tag) {
          if (tag !== null) out += "</span></div>";
          var w = o.datum ? uKW(o.datum) : "wt";
          if (w !== kw) { out += '<div class="uf-kwkopf">' + (o.datum ? "KW " + w : "Wochentage") + "</div>"; kw = w; }
          out += '<div class="uf-tagzeile"><span class="uf-tagname">' + esc(uTagText(o)) + '</span><button type="button" class="kt-mini rot" data-utagweg="' + esc(k) + '" title="ganzen Tag löschen">Tag ×</button><span class="uf-chips">';
          tag = k;
        }
        out += '<span class="uf-chip">' + esc(o.zeit || "ohne Uhrzeit") + ' <button type="button" data-uweg="' + i + '" aria-label="entfernen">×</button></span>';
      });
      return '<div class="uf-terminliste">' + out + "</span></div></div>";
    }
    html += '<form class="kt-karte kt-form uf-editor" novalidate><b>' + (E.id ? "Umfrage bearbeiten" : "Neue Umfrage") + "</b>" +
      feld("utitel", "Titel", "text", 'value="' + esc(E.titel) + '" placeholder="z. B. Nächste Vorstandssitzung"') +
      '<div class="kt-feld"><label for="kt-utext">Text (optional)</label><textarea id="kt-utext" name="utext" style="min-height:60px">' + esc(E.text || "") + "</textarea></div>" +
      '<h3 style="margin-top:1rem">Termine zur Auswahl <span class="kt-grau" style="font-weight:400">(' + E.optionen.length + ")</span></h3>" + terminListe() +
      '<div class="uf-neu"><select data-uart>' + [["datum", "ein Datum"], ["zeitraum", "Zeitraum (mehrere Tage)"], ["wt", "nur Wochentag (ohne Datum)"]].map(function (x) {
        return '<option value="' + x[0] + '"' + (S.art === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" +
      (S.art === "datum" ? '<input type="date" data-udatum>'
        : S.art === "zeitraum" ? '<input type="date" data-uvon title="von"> bis <input type="date" data-ubis2 title="bis">' : "") +
      (S.art !== "datum" ? '<span class="uf-wts">' + U_WTK.map(function (w, k) { return '<label><input type="checkbox" data-uwt value="' + w + '"' + (S.art === "zeitraum" && k < 5 ? " checked" : "") + "> " + w + "</label>"; }).join("") + "</span>" : "") +
      "</div>" +
      '<div class="uf-neu" style="margin-top:.5rem"><input data-uzeit placeholder="Uhrzeit(en), z. B. 19:00 oder 18, 19, 20" style="min-width:17rem">' +
      '<span class="kt-grau">oder Reihe:</span> <input data-ur1 type="time" value="18:00"> bis <input data-ur2 type="time" value="20:30"> alle <select data-urt><option>15</option><option selected>30</option><option>60</option></select> Min ' +
      '<button type="button" class="kt-mini" data-u="reihe">→ eintragen</button></div>' +
      '<p style="margin:.6rem 0 .2rem"><button type="button" class="kt-btn" data-u="plus">+ Termine hinzufügen</button></p>' +
      '<p class="kt-klein links">Jeder Tag × jede Uhrzeit wird ein Termin (Zeitraum 01.–31.03., Mo–Fr, 18–20:30 alle 30 Min = 132 Termine). Danach einzelne Termine (×) oder ganze Tage löschen. ' +
      "Bei vielen Terminen stimmen alle in einem Raster ab (Tage × Uhrzeiten). Ohne Uhrzeit geht auch.</p>" +
      '<h3 style="margin-top:1rem">Wer stimmt ab?</h3>' +
      '<label class="kt-check"><input type="radio" name="uwer" value="alle"' + (alle ? " checked" : "") + "> <span>Alle angemeldeten Mitglieder (" + nutzer.length + ")</span></label>" +
      '<label class="kt-check"><input type="radio" name="uwer" value="wahl"' + (alle ? "" : " checked") + "> <span>Nur ausgewählte Personen" + (alle ? "" : " (" + gew.length + " gewählt)") + "</span></label>" +
      (alle ? "" : '<div class="uf-personen"><div class="kt-zeile" style="margin:0 0 .5rem"><input data-ufilter placeholder="Name suchen …"><button type="button" class="kt-mini" data-u="keine">keine</button></div><div class="uf-pliste">' +
        nutzer.map(function (x) { return '<label data-pname="' + esc(x.name.toLowerCase()) + '"><input type="checkbox" data-uperson value="' + esc(x.benutzer) + '"' + (gew.indexOf(x.benutzer) >= 0 ? " checked" : "") + "> " + esc(x.name) + "</label>"; }).join("") +
        "</div></div>") +
      '<div class="ls-editor-kopf" style="margin-top:.8rem">' + feld("ubis", "Abstimmen bis (optional)", "date", 'value="' + esc(E.bis || "") + '"') + "</div>" +
      '<p class="kt-fehler" hidden></p><div class="kt-zeile"><button type="submit" class="kt-btn gruen">Speichern</button><button type="button" class="kt-btn leise" data-u="abbrechen">Abbrechen</button>' +
      (E.id ? '<button type="button" class="kt-btn rot" data-u="loeschen">Umfrage löschen</button>' : "") + "</div></form>";
    teil.innerHTML = html;
    var form = teil.querySelector(".uf-editor");
    function iso(d) { return d.getFullYear() + "-" + zweistellig(d.getMonth() + 1) + "-" + zweistellig(d.getDate()); }
    function lesen() {
      E.titel = form.elements.utitel.value.trim(); E.text = form.elements.utext.value; E.bis = form.elements.ubis.value;
      var wer = form.querySelector("[name=uwer]:checked").value;
      if (wer === "alle") E.teilnehmer = "alle";
      else {
        var an = form.querySelectorAll("[data-uperson]");
        E.teilnehmer = an.length ? [].filter.call(an, function (c) { return c.checked; }).map(function (c) { return c.value; }) : (E.teilnehmer === "alle" ? [] : E.teilnehmer);
      }
    }
    function plus() {
      lesen();
      var zeiten = form.querySelector("[data-uzeit]").value.split(/[,;\s]+/).map(function (t) {
        t = t.trim().replace(/\s*uhr$/i, "").replace(".", ":");
        if (!t) return null;
        var m = t.match(/^(\d{1,2})(?::(\d{2}))?$/);
        return m && +m[1] < 24 ? zweistellig(+m[1]) + ":" + (m[2] || "00") : "?";
      }).filter(function (t) { return t !== null; });
      if (zeiten.indexOf("?") >= 0) return fehler(form, "Uhrzeit bitte wie 19:00 oder 19 eingeben.");
      if (!zeiten.length) zeiten = [""];
      var basis = [];
      if (S.art === "datum") {
        var d = form.querySelector("[data-udatum]").value;
        if (!d) return fehler(form, "Bitte ein Datum wählen.");
        basis.push({ datum: d });
      } else if (S.art === "zeitraum") {
        var von = form.querySelector("[data-uvon]").value, bis = form.querySelector("[data-ubis2]").value;
        var wts = [].filter.call(form.querySelectorAll("[data-uwt]"), function (c) { return c.checked; }).map(function (c) { return c.value; });
        if (!von || !bis || bis < von) return fehler(form, "Bitte Zeitraum von – bis wählen.");
        if (!wts.length) return fehler(form, "Bitte Wochentage anhaken.");
        var p = von.split("-").map(Number), t = new Date(p[0], p[1] - 1, p[2]), n = 0;
        while (iso(t) <= bis && n++ < 400) {
          if (wts.indexOf(U_WTK[(t.getDay() + 6) % 7]) >= 0) basis.push({ datum: iso(t) });
          t.setDate(t.getDate() + 1);
        }
        if (!basis.length) return fehler(form, "In dem Zeitraum liegt keiner der Wochentage.");
      } else {
        basis = [].filter.call(form.querySelectorAll("[data-uwt]"), function (c) { return c.checked; }).map(function (c) { return { wt: c.value }; });
        if (!basis.length) return fehler(form, "Bitte mindestens einen Wochentag anhaken.");
      }
      var vorher = E.optionen.length;
      if (vorher + basis.length * zeiten.length > 200) return fehler(form, "Das wären " + (vorher + basis.length * zeiten.length) + " Termine – höchstens 200. Zeitraum oder Uhrzeiten verkleinern.");
      basis.forEach(function (b) {
        zeiten.forEach(function (z) {
          var o = { datum: b.datum || "", wt: b.wt || "", zeit: z };
          if (!E.optionen.some(function (x) { return (x.datum || "") === o.datum && (x.wt || "") === o.wt && (x.zeit || "") === o.zeit; })) E.optionen.push(o);
        });
      });
      neuZeichnen();
    }
    form.querySelector('[data-u="plus"]').addEventListener("click", plus);
    form.querySelector("[data-uzeit]").addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); plus(); } });
    form.querySelector('[data-u="reihe"]').addEventListener("click", function () {
      var a = form.querySelector("[data-ur1]").value, b = form.querySelector("[data-ur2]").value, schritt = +form.querySelector("[data-urt]").value;
      var m = function (t) { var x = String(t || "").split(":").map(Number); return x[0] * 60 + (x[1] || 0); };
      if (!a || !b || m(b) < m(a)) return fehler(form, "Reihe: bitte von – bis eingeben.");
      var liste = [];
      for (var x = m(a); x <= m(b) && liste.length < 40; x += schritt) liste.push(zweistellig(Math.floor(x / 60)) + ":" + zweistellig(x % 60));
      form.querySelector("[data-uzeit]").value = liste.join(", ");
    });
    [].forEach.call(form.querySelectorAll("[data-utagweg]"), function (k) {
      k.addEventListener("click", function () {
        lesen(); var tag = k.getAttribute("data-utagweg");
        E.optionen = E.optionen.filter(function (o) { return uTagKey(o) !== tag; }); neuZeichnen();
      });
    });
    form.querySelector("[data-uart]").addEventListener("change", function (ev) { lesen(); S.art = ev.target.value; neuZeichnen(); });
    [].forEach.call(form.querySelectorAll("[data-uweg]"), function (k) {
      k.addEventListener("click", function () { lesen(); E.optionen.splice(+k.getAttribute("data-uweg"), 1); neuZeichnen(); });
    });
    [].forEach.call(form.querySelectorAll("[name=uwer]"), function (r) {
      r.addEventListener("change", function () { lesen(); if (r.value === "wahl" && E.teilnehmer === "alle") E.teilnehmer = []; neuZeichnen(); });
    });
    [].forEach.call(form.querySelectorAll("[data-uperson]"), function (c) {
      c.addEventListener("change", function () {
        var n = form.querySelectorAll("[data-uperson]:checked").length, s = form.querySelector("[name=uwer][value=wahl]").parentNode.querySelector("span");
        s.textContent = "Nur ausgewählte Personen (" + n + " gewählt)";
      });
    });
    var fi = form.querySelector("[data-ufilter]");
    if (fi) fi.addEventListener("input", function () {
      var q = fi.value.trim().toLowerCase();
      [].forEach.call(form.querySelectorAll("[data-pname]"), function (l) { l.hidden = q && l.getAttribute("data-pname").indexOf(q) < 0; });
    });
    var kb = form.querySelector('[data-u="keine"]');
    if (kb) kb.addEventListener("click", function () { [].forEach.call(form.querySelectorAll("[data-uperson]"), function (c) { c.checked = false; }); lesen(); neuZeichnen(); });
    form.querySelector('[data-u="abbrechen"]').addEventListener("click", function () { S.edit = null; neuZeichnen(); });
    var lw = form.querySelector('[data-u="loeschen"]');
    if (lw) lw.addEventListener("click", function () {
      if (!confirm("„" + E.titel + "“ mit allen Antworten endgültig löschen?")) return;
      api("u_admin_loeschen", { id: E.id }).then(function (r) { if (r.ok) S.edit = null; fertig(r); });
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      lesen();
      if (!E.titel) return fehler(form, "Titel fehlt.");
      if (!E.optionen.length) return fehler(form, "Bitte mindestens einen Termin hinzufügen.");
      if (E.teilnehmer !== "alle" && !E.teilnehmer.length) return fehler(form, "Bitte Personen anhaken (oder „Alle“).");
      laedt(form, true);
      api("u_admin_speichern", { umfrage: E }).then(function (r) { laedt(form, false); if (!r.ok) return fehler(form, r.fehler); S.edit = null; fertig(r); });
    });
  }

  // ---------- Mail-Benachrichtigungen (Profil + Verwaltung → Mails) ----------
  var NL_THEMEN = [
    ["umfragen", "Umfragen", "neue Umfrage für dich, neue Termine in einer Umfrage, Termin steht fest"],
    ["listen", "Listen", "neue Liste für dich (Sommerfest, Helfer …)"],
    ["termine", "Termine", "neue Termine – nur aus diesen Spalten:", "spalten"],
    ["aenderungen", "Termin geändert oder fällt aus", "verschoben, abgesagt, Spielabend fällt aus – gleiche Auswahl wie bei „Termine“"],
    ["ergebnisse", "Ergebnisse", "Mannschaftskampf gespielt – nur diese Mannschaften:", "mannschaften"],
    ["berichte", "Berichte", "jeder neue Bericht"],
    ["ausschreibungen", "Ausschreibungen", "neue Turnier-Ausschreibung"],
    ["turnier", "Turnierkalender", "jemand will auch zu einem Turnier, bei dem du „Ich will hin“ gedrückt hast"],
    ["erwaehnt", "Du wirst erwähnt", "ein neuer Bericht verlinkt dein Profil oder enthält eine Partie von dir"]
  ];
  function nlKarte(el) {
    if (!el) return;
    el.innerHTML = '<h2>Benachrichtigungen per E-Mail</h2><p class="kt-klein links">Lädt …</p>';
    api("n_laden").then(function (r) {
      if (!r.ok) {
        el.innerHTML = '<h2>Benachrichtigungen per E-Mail</h2><p class="kt-klein links">' + (r.fehler === "Unbekannte Anfrage" ? "Kommt bald." : esc(r.fehler)) + "</p>";
        return;
      }
      var S = { mail: r.mail, freq: r.freq, themen: r.themen, spalten: r.spalten.slice(), mannschaften: r.mannschaften.slice() };
      function chips(name, alle) {
        return '<div class="nl-sub">' + alle.map(function (x) {
          var an = S[name].indexOf(x) >= 0;
          return '<label class="' + (an ? "an" : "") + '"><input type="checkbox" data-nlchip="' + name + '" value="' + esc(x) + '"' + (an ? " checked" : "") + "> " + esc(x) + "</label>";
        }).join("") + "</div>";
      }
      function zeichnen() {
        el.innerHTML = '<h2>Benachrichtigungen per E-Mail</h2><p class="kt-meldung" hidden></p>' +
          '<p class="kt-klein links">Freiwillig. Die Adresse sieht nur der Webseiten-Verantwortliche, sie wird nirgends angezeigt. ' +
          "Mails kommen von sgafk1952@gmail.com, in jeder Mail steht ein Abmelde-Link." + (r.versand ? "" : " <b>Der Mailversand wird gerade eingerichtet – eintragen geht schon, Mails kommen bald.</b>") + "</p>" +
          '<div class="nl-zeile"><input class="nl-feld" type="email" data-nl="mail" placeholder="deine@adresse.de" value="' + esc(S.mail) + '">' +
          (r.bestaetigt && S.mail === r.mail ? '<span class="nl-ok">bestätigt</span>' : r.spaeter && S.mail === r.mail ? '<span class="nl-wartet">Bestätigungsmail kommt, sobald der Versand läuft</span>'
            : r.wartet && S.mail === r.mail ? '<span class="nl-wartet">wartet auf Bestätigung</span><button type="button" class="kt-mini" data-nl="nochmal">Mail nochmal schicken</button>' : "") + "</div>" +
          '<div class="nl-titel">Wie oft?</div><div class="nl-radio">' +
          '<label><input type="radio" name="nlfreq" value="zeitnah"' + (S.freq !== "taeglich" ? " checked" : "") + "> zeitnah (höchstens 1 Mail pro Stunde)</label>" +
          '<label><input type="radio" name="nlfreq" value="taeglich"' + (S.freq === "taeglich" ? " checked" : "") + "> 1× am Tag (abends)</label></div>" +
          '<div class="nl-titel">Worüber?</div>' + NL_THEMEN.map(function (t) {
            return '<div class="nl-thema' + (S.themen[t[0]] ? "" : " nl-aus") + '"><input type="checkbox" data-nlthema="' + t[0] + '"' + (S.themen[t[0]] ? " checked" : "") + "><div><b>" + t[1] + '</b><div class="kt-grau nl-klein">' + t[2] + "</div></div>" +
              (t[3] ? chips(t[3], t[3] === "spalten" ? r.alleSpalten : r.alleMannschaften) : "") + "</div>";
          }).join("") +
          '<div class="kt-zeile" style="margin-top:1rem"><button type="button" class="kt-btn" data-nl="speichern">Speichern</button>' +
          (r.mail ? '<button type="button" class="kt-btn leise" data-nl="ab">Alles abbestellen</button>' : "") + "</div>";
        function lesen() {
          S.mail = el.querySelector('[data-nl="mail"]').value.trim();
          S.freq = (el.querySelector("[name=nlfreq]:checked") || {}).value || "zeitnah";
          [].forEach.call(el.querySelectorAll("[data-nlthema]"), function (c) { S.themen[c.getAttribute("data-nlthema")] = c.checked; });
          ["spalten", "mannschaften"].forEach(function (n) { S[n] = [].filter.call(el.querySelectorAll('[data-nlchip="' + n + '"]'), function (c) { return c.checked; }).map(function (c) { return c.value; }); });
        }
        [].forEach.call(el.querySelectorAll("[data-nlchip]"), function (c) { c.addEventListener("change", function () { c.parentNode.classList.toggle("an", c.checked); }); });
        [].forEach.call(el.querySelectorAll("[data-nlthema]"), function (c) { c.addEventListener("change", function () { c.parentNode.classList.toggle("nl-aus", !c.checked); }); });
        function senden(extra, knopf) {
          lesen();
          knopf.disabled = true;
          var d = { mail: S.mail, freq: S.freq, themen: S.themen, spalten: S.spalten, mannschaften: S.mannschaften };
          for (var k in extra) d[k] = extra[k];
          api("n_speichern", d).then(function (a) {
            knopf.disabled = false;
            if (!a.ok) return meldung(el, a.fehler, "schlecht");
            nlKarte(el);
            setTimeout(function () { meldung(el, a.meldung, "gut"); }, 900);
          });
        }
        el.querySelector('[data-nl="speichern"]').addEventListener("click", function (ev) { senden({}, ev.target); });
        var n = el.querySelector('[data-nl="nochmal"]');
        if (n) n.addEventListener("click", function () { senden({ neuSenden: true }, n); });
        var ab = el.querySelector('[data-nl="ab"]');
        if (ab) ab.addEventListener("click", function () {
          if (confirm("Alle Benachrichtigungen abbestellen und die Adresse löschen?")) senden({ abbestellen: true }, ab);
        });
      }
      zeichnen();
    });
  }

  // Verwaltung → Reiter "Ränge" (nur Inhaber): alles bearbeiten, dann EINMAL speichern
  var RANG_OFFEN = null;      // ungespeicherte Ränge-Änderungen -> beim Verlassen nachfragen
  window.addEventListener("beforeunload", function (ev) { if (RANG_OFFEN && RANG_OFFEN.S && RANG_OFFEN.S.geaendert) { ev.preventDefault(); ev.returnValue = ""; } });
  function raengeVerwaltung(teil, R, fertig) {
    if (!teil) return;
    if (!R) { teil.innerHTML = '<p class="kt-klein links">Lädt …</p>'; return; }
    if (R.fehlerText) { teil.innerHTML = '<p class="kt-warn">' + esc(R.fehlerText) + "</p>"; return; }
    var jahr = new Date().getFullYear();
    if (!R.S) R.S = { liste: R.liste.map(function (r) { return { id: r.id, name: r.name, farbe: r.farbe }; }),
                      zuw: R.zuw.map(function (z) { return { id: z.id, benutzer: z.benutzer, name: z.name, rang: z.rang, seit: z.seit || "", bis: z.bis || "" }; }),
                      geaendert: false, neuNr: 0 };
    var S = R.S;
    RANG_OFFEN = R;
    function geaendert() {
      S.geaendert = true;
      var k = teil.querySelector(".rg-speichern"); if (k) k.hidden = false;
    }
    function farbWahl(name, wert) {
      return '<span class="rg-farben">' + R.farben.map(function (f) {
        return '<label title="' + f + '"><input type="radio" name="' + name + '" value="' + f + '"' + (f === wert ? " checked" : "") + '><i style="background:' + f + '"></i></label>';
      }).join("") + "</span>";
    }
    var rangName = {}; S.liste.forEach(function (r) { rangName[r.id] = r.name; });
    var pos = {}; S.liste.forEach(function (r, i) { pos[r.id] = i; });
    function sortiert(l) { return l.slice().sort(function (a, b) { return (pos[a.rang] - pos[b.rang]) || String(a.seit).localeCompare(String(b.seit)) || a.name.localeCompare(b.name, "de"); }); }
    function zuwZeilen(liste) {
      return liste.map(function (z) {
        return '<tr data-zid="' + esc(z.id) + '"><td><b>' + esc(z.name) + "</b></td><td>" + esc(rangName[z.rang] || "?") + "</td>" +
          '<td><input class="nl-feld rg-jahr" data-feld="seit" value="' + esc(z.seit) + '" placeholder="seit" inputmode="numeric" maxlength="4"></td>' +
          '<td><input class="nl-feld rg-jahr" data-feld="bis" value="' + esc(z.bis) + '" placeholder="bis" inputmode="numeric" maxlength="4"></td>' +
          '<td class="kt-akt">' + (z.bis ? "" : '<button type="button" class="kt-mini" data-rg="abgeben" title="bis = ' + jahr + '">Abgegeben</button>') +
          '<button type="button" class="kt-mini rot" data-rg="zuw_weg">Entfernen</button></td></tr>';
      }).join("");
    }
    var aktuell = sortiert(S.zuw.filter(function (z) { return !z.bis; })), ehem = sortiert(S.zuw.filter(function (z) { return z.bis; }));
    var kopf = "<tr><th>Person</th><th>Rang</th><th>seit</th><th>bis</th><th></th></tr>";
    var rangZeilen = S.liste.map(function (r, i) {
      return '<tr data-rid="' + esc(r.id) + '"><td><input class="nl-feld" data-feld="name" value="' + esc(r.name) + '" maxlength="40"></td><td>' + farbWahl("f-" + r.id, r.farbe) + "</td>" +
        '<td class="kt-akt"><button type="button" class="kt-mini" data-rg="hoch"' + (i ? "" : " disabled") + ' title="nach oben">↑</button>' +
        '<button type="button" class="kt-mini" data-rg="runter"' + (i < S.liste.length - 1 ? "" : " disabled") + ' title="nach unten">↓</button>' +
        '<button type="button" class="kt-mini rot" data-rg="rang_weg">Löschen</button></td></tr>';
    }).join("");
    teil.innerHTML =
      '<div class="kt-karte"><h3 style="margin-top:0">Zuweisen</h3><div class="kt-zeile">' +
      '<select class="nl-feld" data-rg="person"><option value="">Person wählen …</option>' + R.nutzer.map(function (x) { return '<option value="' + esc(x.benutzer) + '">' + esc(x.name) + "</option>"; }).join("") + "</select>" +
      '<select class="nl-feld" data-rg="rang"><option value="">Rang wählen …</option>' + S.liste.map(function (r) { return '<option value="' + esc(r.id) + '">' + esc(r.name) + "</option>"; }).join("") + "</select>" +
      '<input class="nl-feld rg-jahr" data-rg="neu_seit" placeholder="seit" inputmode="numeric" maxlength="4">' +
      '<input class="nl-feld rg-jahr" data-rg="neu_bis" placeholder="bis" inputmode="numeric" maxlength="4">' +
      '<button type="button" class="kt-btn leise" data-rg="zuweisen">+ Zuweisen</button></div>' +
      '<p class="kt-klein links">Nur registrierte Mitglieder. „seit“/„bis“ = Jahr, beides optional. Ohne „bis“ = aktuell, mit „bis“ = ehemalig („ehem. …“).</p></div>' +
      '<div class="kt-karte kt-tabelle-rahmen"><h3 style="margin-top:0">Aktuell</h3>' + (aktuell.length ? '<table class="kt-tab">' + kopf + zuwZeilen(aktuell) + "</table>" : '<p class="kt-klein links">Noch niemand.</p>') + "</div>" +
      (ehem.length ? '<div class="kt-karte kt-tabelle-rahmen"><h3 style="margin-top:0">Ehemalige</h3><table class="kt-tab">' + kopf + zuwZeilen(ehem) + "</table></div>" : "") +
      '<div class="kt-karte kt-tabelle-rahmen"><h3 style="margin-top:0">Ränge</h3><table class="kt-tab">' + rangZeilen + "</table>" +
      '<div class="kt-zeile" style="margin-top:.8rem"><input class="nl-feld" data-rg="neu_name" placeholder="Neuer Rang, z. B. Materialwart" maxlength="40">' + farbWahl("f-neu", R.farben[0]) +
      '<button type="button" class="kt-btn leise" data-rg="neu">+ Rang</button></div>' +
      '<p class="kt-klein links">Die Reihenfolge gilt auch auf der Website (Über uns → Vorstand &amp; Ämter). Löschen entfernt auch alle Zuweisungen dieses Rangs.</p></div>' +
      '<div class="rg-speichern"' + (S.geaendert ? "" : " hidden") + '><span>Ungespeicherte Änderungen</span>' +
      '<button type="button" class="kt-btn leise" data-rg="verwerfen">Verwerfen</button><button type="button" class="kt-btn gruen" data-rg="speichern">Alles speichern</button></div>' +
      '<p class="kt-klein links">Auf der Website (Spielerseite, Über uns) erscheinen Änderungen mit dem nächsten Build – nachts von selbst oder sofort mit „Alles aktualisieren“.</p>';
    function neu() { raengeVerwaltung(teil, R, fertig); }
    function rangVon(el) { var id = el.closest("tr").getAttribute("data-rid"); return S.liste.filter(function (r) { return r.id === id; })[0]; }
    function zuwVon(el) { var id = el.closest("tr").getAttribute("data-zid"); return S.zuw.filter(function (z) { return z.id === id; })[0]; }
    // Eingaben direkt in den Zwischenstand (ohne neu zu zeichnen)
    [].forEach.call(teil.querySelectorAll("tr[data-rid] input"), function (inp) {
      inp.addEventListener(inp.type === "radio" ? "change" : "input", function () {
        var r = rangVon(inp);
        if (inp.type === "radio") r.farbe = inp.value; else r.name = inp.value;
        geaendert();
      });
    });
    [].forEach.call(teil.querySelectorAll("tr[data-zid] input"), function (inp) {
      inp.addEventListener("input", function () { zuwVon(inp)[inp.getAttribute("data-feld")] = inp.value.trim(); geaendert(); });
      inp.addEventListener("change", function () { if (inp.getAttribute("data-feld") === "bis") neu(); });   // aktuell <-> ehemalig umsortieren
    });
    [].forEach.call(teil.querySelectorAll("button[data-rg]"), function (b) {
      b.addEventListener("click", function () {
        var akt = b.getAttribute("data-rg");
        if (akt === "neu") {
          var n = teil.querySelector('[data-rg="neu_name"]').value.trim(), f = teil.querySelector('[name="f-neu"]:checked');
          if (!n) return meldung(teil.closest("#kt-seite") || teil, "Name für den neuen Rang fehlt.", "schlecht");
          S.neuNr++; S.liste.push({ id: "neu" + S.neuNr, name: n, farbe: f ? f.value : R.farben[0] });
        } else if (akt === "zuweisen") {
          var p = teil.querySelector('[data-rg="person"]'), rg = teil.querySelector('[data-rg="rang"]');
          if (!p.value || !rg.value) return meldung(teil.closest("#kt-seite") || teil, "Bitte Person und Rang wählen.", "schlecht");
          S.neuNr++;
          S.zuw.push({ id: "neu" + S.neuNr, benutzer: p.value, name: p.options[p.selectedIndex].text, rang: rg.value,
                       seit: teil.querySelector('[data-rg="neu_seit"]').value.trim(), bis: teil.querySelector('[data-rg="neu_bis"]').value.trim() });
        } else if (akt === "hoch" || akt === "runter") {
          var r = rangVon(b), i = S.liste.indexOf(r), j = akt === "hoch" ? i - 1 : i + 1;
          S.liste[i] = S.liste[j]; S.liste[j] = r;
        } else if (akt === "rang_weg") {
          var r2 = rangVon(b), mit = S.zuw.filter(function (z) { return z.rang === r2.id; }).length;
          if (mit && !confirm("Rang „" + r2.name + "“ löschen? " + mit + " Zuweisung(en) gehen mit weg.")) return;
          S.liste = S.liste.filter(function (x) { return x !== r2; });
          S.zuw = S.zuw.filter(function (z) { return z.rang !== r2.id; });
        } else if (akt === "abgeben") {
          zuwVon(b).bis = String(jahr);
        } else if (akt === "zuw_weg") {
          if (!confirm("Zuweisung entfernen? (Wer das Amt abgegeben hat: lieber „Abgegeben“ – dann bleibt er als ehemalig sichtbar.)")) return;
          var z = zuwVon(b); S.zuw = S.zuw.filter(function (x) { return x !== z; });
        } else if (akt === "verwerfen") {
          if (!confirm("Alle ungespeicherten Änderungen verwerfen?")) return;
          R.S = null; return neu();
        } else if (akt === "speichern") {
          b.disabled = true; b.textContent = "Speichert …";
          return api("m_rang", { aktion: "alles", liste: S.liste, zuw: S.zuw.map(function (z) { return { id: z.id, benutzer: z.benutzer, rang: z.rang, seit: z.seit, bis: z.bis }; }) })
            .then(function (x) {
              if (!x.ok) { b.disabled = false; b.textContent = "Alles speichern"; return meldung(teil.closest("#kt-seite") || teil, x.fehler, "schlecht"); }
              S.geaendert = false;
              fertig(x);      // lädt neu (Zwischenstand wird verworfen)
            });
        }
        S.geaendert = true; neu();
      });
    });
  }

  // Verwaltung → Reiter "Termine" (Recht "termine"): anlegen, ändern, absagen/verschieben, Serien, Protokoll
  function termineVerwaltung(teil, T, fertig) {
    if (!teil) return;
    if (!T) { teil.innerHTML = '<p class="kt-klein links">Lädt …</p>'; return; }
    if (T.fehlerText) { teil.innerHTML = '<p class="kt-warn">' + esc(T.fehlerText) + "</p>"; return; }
    var MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
    var E = T.edit || null;       // Termin, der gerade bearbeitet wird
    function titel(t) { for (var i = 0; i < T.spalten.length; i++) if (t[T.spalten[i]]) return t[T.spalten[i]]; return ""; }
    function spaltenVon(t) { return T.spalten.filter(function (s) { return t[s]; }); }
    function linkVon(t) { var l = t.links || {}; for (var k in l) if (l[k]) return l[k]; return ""; }
    function dmy(k) { return k ? ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(k + "T12:00:00").getDay()] + ", " + k.slice(8, 10) + "." + k.slice(5, 7) + "." + k.slice(0, 4) : ""; }
    function iso(t) { var s = t.datum_sort || ""; return s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8); }
    function isoBis(t) { var s = t.bis || ""; return s ? s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8) : ""; }
    var w = E || {};
    var formular =
      '<div class="kt-karte tm-form"><h3 style="margin-top:0">' + (E ? "Termin bearbeiten" : "Neuer Termin") + "</h3>" +
      '<div class="tm-raster">' +
      '<label>Datum<input class="nl-feld tm-kal-feld" data-tf="datum" data-kal readonly placeholder="Datum wählen" data-iso="' + esc(E ? iso(E) : "") + '" value="' + esc(dmy(E ? iso(E) : "")) + '"></label>' +
      '<label>bis (mehrtägig)<input class="nl-feld tm-kal-feld" data-tf="bis" data-kal readonly placeholder="optional" data-iso="' + esc(E ? isoBis(E) : "") + '" value="' + esc(dmy(E ? isoBis(E) : "")) + '"></label>' +
      '<label>Uhrzeit<input class="nl-feld" type="time" data-tf="uhrzeit" value="' + esc(w.uhrzeit || "") + '"></label>' +
      '<label class="tm-breit">Titel<input class="nl-feld" data-tf="titel" maxlength="80" value="' + esc(E ? titel(E) : "") + '" placeholder="z. B. Vereinsabend, Weihnachtsblitz"></label>' +
      '<label class="tm-breit">Link (optional)<input class="nl-feld" data-tf="link" value="' + esc(E ? linkVon(E) : "") + '" placeholder="https://… (Ausschreibung, chess-results …)"></label>' +
      '<label class="tm-breit">Ort (optional)<input class="nl-feld" data-tf="ort" maxlength="100" value="' + esc(w.ort || "") + '" placeholder="z. B. Gymnasium Kirchheim – ohne Link wird daraus ein Google-Maps-Link"></label>' +
      "</div>" +
      '<div class="tm-spalten"><span>Spalte(n):</span>' + T.spalten.map(function (s) {
        return '<label><input type="checkbox" data-tsp="' + esc(s) + '"' + (E && E[s] ? " checked" : "") + "> " + esc(s) + "</label>";
      }).join("") + "</div>" +
      (E ? "" : '<div class="tm-serie"><label>Wiederholen <select class="nl-feld" data-tf="serie"><option value="">nein</option><option value="woche">jede Woche</option>' +
        '<option value="2wochen">alle 2 Wochen</option><option value="monat">jeden Monat (gleicher Wochentag, z. B. 2. Freitag)</option></select></label>' +
        '<label>bis <input class="nl-feld tm-kal-feld" data-tf="serie_bis" data-kal readonly placeholder="Enddatum" data-iso="' + esc("") + '" value="' + esc(dmy("")) + '"></label></div>') +
      (E && E.status ? '<label class="tm-zurueck"><input type="checkbox" data-tf="normal"> wieder als normalen Termin zeigen (statt „' + esc(E.status) + "“)</label>" : "") +
      '<div class="kt-zeile"><button type="button" class="kt-btn gruen" data-tm="speichern">' + (E ? "Änderung speichern" : "Termin anlegen") + "</button>" +
      (E ? '<button type="button" class="kt-btn leise" data-tm="abbrechen">Abbrechen</button>' : "") + "</div>" +
      '<p class="kt-klein links">Mehrere Spalten = derselbe Termin steht bei allen. Mannschaftsspiele (MMM) kommen automatisch vom Bezirk und stehen nicht hier.</p></div>';

    var gruppen = {}, reihen = [];
    T.termine.forEach(function (t) {
      var k = (t.datum_sort || "").slice(0, 6);
      if (!gruppen[k]) { gruppen[k] = []; reihen.push(k); }
      gruppen[k].push(t);
    });
    var liste = reihen.map(function (k) {
      return '<h3 class="tm-monat">' + MON[+k.slice(4, 6) - 1] + " " + k.slice(0, 4) + "</h3>" + gruppen[k].map(function (t) {
        var st = t.status === "abgesagt" ? '<span class="kt-tag aus">abgesagt</span>' : t.status === "verschoben" ? '<span class="kt-tag aus">verschoben' + (t.neu ? " auf " + esc(t.neu) : "") + "</span>" : "";
        var bis = t.bis ? " – " + t.bis.slice(6, 8) + "." + t.bis.slice(4, 6) + "." : "";
        return '<div class="kt-karte tm-zeile' + (t.status ? " tm-weg" : "") + '" data-tid="' + esc(t.id) + '">' +
          '<div class="tm-wann"><b>' + esc(t.wochentag || "") + " " + esc(t.datum || "") + bis + "</b>" + (t.uhrzeit ? "<br>" + esc(t.uhrzeit) + " Uhr" : "") + "</div>" +
          '<div class="tm-was"><b class="tm-titel">' + esc(titel(t)) + "</b> " + st + (t.serie ? ' <span class="kt-grau">(Serie)</span>' : "") +
          '<br><span class="kt-grau">' + spaltenVon(t).map(esc).join(", ") + (t.ort ? " · " + esc(t.ort) : "") + (linkVon(t) ? ' · <a href="' + esc(linkVon(t)) + '" target="_blank" rel="noopener">Link</a>' : "") + "</span></div>" +
          '<div class="kt-akt tm-knoepfe"><button type="button" class="kt-mini" data-tm="bearbeiten">Bearbeiten</button>' +
          (t.status ? '<button type="button" class="kt-mini" data-tm="normal">Wieder normal</button>'
            : '<button type="button" class="kt-mini" data-tm="absagen">Absagen</button><button type="button" class="kt-mini" data-tm="verschieben">Verschieben</button>') +
          '<button type="button" class="kt-mini rot" data-tm="loeschen">Löschen</button>' +
          (t.serie ? '<button type="button" class="kt-mini rot" data-tm="serie_weg">Serie ab hier löschen</button>' : "") + "</div></div>";
      }).join("");
    }).join("");
    var log = (T.log || []).slice(0, 25).map(function (x) {
      var d = new Date(x.wann), wann = ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + ". " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
      return '<li><span class="kt-grau">' + wann + " · " + esc(x.wer) + "</span> " + esc(x.text) +
        (x.rueck ? ' <button type="button" class="kt-mini" data-tm="rueck" data-nr="' + x.nr + '">Rückgängig</button>' : "") + "</li>";
    }).join("");
    teil.innerHTML = '<div data-lv-verw></div>' + formular + (liste || '<p class="kt-klein links">Keine kommenden Termine.</p>') +
      '<h3 style="margin-top:2rem">Protokoll</h3>' + (log ? '<ul class="tm-log">' + log + "</ul>" : '<p class="kt-klein links">Noch keine Änderungen.</p>') +
      '<p class="kt-klein links">Jede Änderung startet den Website-Build – nach ein paar Minuten ist sie online.</p>';

    liveVerwaltung(teil.querySelector("[data-lv-verw]"));
    function senden(knopf, daten) {
      if (knopf) knopf.disabled = true;
      api("m_termin", daten).then(function (r) { if (knopf) knopf.disabled = false; if (r.ok) T.edit = null; fertig(r); });
    }
    function wert(n) { var x = teil.querySelector('[data-tf="' + n + '"]'); return x ? (x.type === "checkbox" ? x.checked : x.hasAttribute("data-kal") ? x.getAttribute("data-iso") || "" : x.value.trim()) : ""; }
    // ---- eigener Kalender: groß, deutsch, zeigt vorhandene Termine (damit nichts doppelt belegt wird)
    var BELEGT = {};                       // "YYYY-MM-DD" -> ["Vereinsabend (Verein)", …]
    T.termine.forEach(function (t) {
      var von = iso(t), bis = t.bis ? isoBis(t) : von, d = new Date(von + "T12:00:00"), ende = new Date(bis + "T12:00:00"), n = 0;
      while (d <= ende && n++ < 40) {
        var k = d.toISOString().slice(0, 10);
        (BELEGT[k] = BELEGT[k] || []).push(titel(t) + " (" + spaltenVon(t).join(", ") + ")" + (t.status ? " – " + t.status : "") + (t.uhrzeit ? " · " + t.uhrzeit : ""));
        d.setDate(d.getDate() + 1);
      }
    });
    var POP = null;
    function kalZu() { if (POP) { POP.remove(); POP = null; document.removeEventListener("mousedown", kalAussen, true); } }
    function kalAussen(e) { if (POP && !POP.contains(e.target) && !e.target.hasAttribute("data-kal")) kalZu(); }
    function belegtHinweis(feld) {
      var h = feld.parentNode.querySelector(".tm-belegt"), k = feld.getAttribute("data-iso");
      if (!h) { h = document.createElement("span"); h.className = "tm-belegt"; feld.parentNode.appendChild(h); }
      var b = k && feld.getAttribute("data-tf") === "datum" ? (BELEGT[k] || []).filter(function (x) { return !E || x.indexOf(titel(E)) !== 0; }) : [];
      h.innerHTML = b.length ? "An dem Tag steht schon: " + b.map(esc).join("; ") : "";
    }
    function kalAuf(feld) {
      kalZu();
      var jz = new Date(), heute = jz.getFullYear() + "-" + ("0" + (jz.getMonth() + 1)).slice(-2) + "-" + ("0" + jz.getDate()).slice(-2);
      var gew = feld.getAttribute("data-iso");
      var start = gew || (feld.getAttribute("data-tf") !== "datum" && wert("datum")) || heute;
      var J = +start.slice(0, 4), M = +start.slice(5, 7) - 1;
      POP = document.createElement("div"); POP.className = "tm-kal";
      function malen() {
        var erster = new Date(J, M, 1), off = (erster.getDay() + 6) % 7, tage = new Date(J, M + 1, 0).getDate();
        var z = '<div class="tm-kal-kopf"><button type="button" data-k="-1" aria-label="Monat zurück">‹</button><b>' + MON[M] + " " + J +
          '</b><button type="button" data-k="1" aria-label="Monat vor">›</button></div><div class="tm-kal-raster">' +
          ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(function (w) { return '<span class="tm-kal-wt">' + w + "</span>"; }).join("");
        for (var i = 0; i < off; i++) z += "<span></span>";
        for (var t = 1; t <= tage; t++) {
          var k = J + "-" + ("0" + (M + 1)).slice(-2) + "-" + ("0" + t).slice(-2), b = BELEGT[k];
          z += '<button type="button" data-tag="' + k + '" class="' + (k === gew ? "gew " : "") + (k === heute ? "heute " : "") + (b ? "belegt" : "") + '"' +
            (b ? ' title="' + esc(b.join("\n")) + '"' : "") + ">" + t + (b ? '<i></i>' : "") + "</button>";
        }
        z += '</div><div class="tm-kal-fuss"><span class="kt-grau"><i class="tm-kal-punkt"></i> schon belegt (antippen zeigt was)</span>' +
          '<span><button type="button" data-k="heute">Heute</button>' + (feld.getAttribute("data-tf") !== "datum" ? '<button type="button" data-k="leer">Leeren</button>' : "") + "</span></div>" +
          '<div class="tm-kal-info"></div>';
        POP.innerHTML = z;
      }
      malen();
      POP.addEventListener("click", function (e) {
        e.preventDefault();                                  // liegt im <label>: sonst öffnet der Klick den Kalender neu
        var b = e.target.closest("button"); if (!b) return;
        var k = b.getAttribute("data-k"), tag = b.getAttribute("data-tag");
        if (k === "-1" || k === "1") { M += +k; if (M < 0) { M = 11; J--; } if (M > 11) { M = 0; J++; } malen(); return; }
        if (k === "heute") tag = heute;
        if (k === "leer") tag = "";
        if (tag != null) {
          feld.setAttribute("data-iso", tag); feld.value = dmy(tag); belegtHinweis(feld); kalZu();
        }
      });
      POP.addEventListener("mouseover", function (e) {
        var b = e.target.closest("[data-tag]"), info = POP.querySelector(".tm-kal-info");
        if (info) info.textContent = b && BELEGT[b.getAttribute("data-tag")] ? dmy(b.getAttribute("data-tag")) + ": " + BELEGT[b.getAttribute("data-tag")].join("; ") : "";
      });
      feld.parentNode.style.position = "relative";
      feld.parentNode.appendChild(POP);
      setTimeout(function () { document.addEventListener("mousedown", kalAussen, true); }, 0);
    }
    [].forEach.call(teil.querySelectorAll("[data-kal]"), function (f) {
      f.addEventListener("click", function () { kalAuf(f); });
      f.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); kalAuf(f); } if (e.key === "Escape") kalZu(); });
      belegtHinweis(f);
    });
    function finde(el) { var id = el.closest("[data-tid]").getAttribute("data-tid"); return T.termine.filter(function (t) { return t.id === id; })[0]; }
    function datumAusText(s) {          // "19.2.2027" / "19.02." / "2027-02-19" -> "2027-02-19"
      s = (s || "").trim(); var m;
      if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return s;
      if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?$/))) {
        var j = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : String(new Date().getFullYear());
        var iso = j + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
        if (!m[3] && iso < new Date().toISOString().slice(0, 10)) iso = (+j + 1) + iso.slice(4);
        return iso;
      }
      return null;
    }
    [].forEach.call(teil.querySelectorAll("button[data-tm]"), function (b) {
      b.addEventListener("click", function () {
        var a = b.getAttribute("data-tm"), t;
        if (a === "speichern") {
          return senden(b, { aktion: "speichern", termin: { id: E ? E.id : "", datum: wert("datum"), bis: wert("bis"), uhrzeit: wert("uhrzeit"), titel: wert("titel"),
            link: wert("link"), ort: wert("ort"), statusZuruecksetzen: !!wert("normal"),
            spalten: [].map.call(teil.querySelectorAll("[data-tsp]:checked"), function (x) { return x.getAttribute("data-tsp"); }) },
            serie: { art: wert("serie"), bis: wert("serie_bis") } });
        }
        if (a === "abbrechen") { T.edit = null; return termineVerwaltung(teil, T, fertig); }
        if (a === "rueck") {
          if (!confirm("Diese Änderung rückgängig machen?")) return;
          return senden(b, { aktion: "rueckgaengig", nr: +b.getAttribute("data-nr") });
        }
        t = finde(b);
        if (a === "bearbeiten") { T.edit = t; termineVerwaltung(teil, T, fertig); teil.querySelector(".tm-form").scrollIntoView({ behavior: "smooth" }); return; }
        if (a === "absagen") { if (confirm("„" + titel(t) + "“ am " + t.datum + " absagen? Er bleibt durchgestrichen sichtbar.")) senden(b, { aktion: "status", id: t.id, status: "abgesagt" }); return; }
        if (a === "normal") return senden(b, { aktion: "status", id: t.id, status: "" });
        if (a === "verschieben") {
          var neu = prompt("„" + titel(t) + "“ verschieben auf welches Datum? (z. B. 19.02.2027)\nLeer lassen = nur als „verschoben“ markieren, neuer Termin folgt.", "");
          if (neu === null) return;
          var iso = neu.trim() ? datumAusText(neu) : "";
          if (iso === null) return alert("Datum nicht erkannt – bitte z. B. 19.02.2027 eingeben.");
          var zeit = iso ? prompt("Uhrzeit am neuen Tag? (leer = wie bisher" + (t.uhrzeit ? ", " + t.uhrzeit : "") + ")", t.uhrzeit || "") : "";
          return senden(b, { aktion: "status", id: t.id, status: "verschoben", neu: iso, uhrzeit: zeit === null ? undefined : (zeit || t.uhrzeit || "") });
        }
        if (a === "loeschen") { if (confirm("„" + titel(t) + "“ am " + t.datum + " endgültig löschen?\n(Fällt er nur aus: lieber „Absagen“ – dann sehen alle, dass er nicht stattfindet.)")) senden(b, { aktion: "loeschen", id: t.id }); return; }
        if (a === "serie_weg") { if (confirm("Alle Termine dieser Serie ab " + t.datum + " löschen?")) senden(b, { aktion: "loeschen", id: t.id, serie: true }); return; }
      });
    });
  }

  // Verwaltung → Reiter "Mitgliederdaten": Stand aus WISO MeinVerein (wöchentlich von wiso.py). Kontaktdaten eines
  // Mitglieds nur auf Klick und nur mit Recht "mitgliederdaten" (jeder Abruf wird protokolliert).
  var MD_ALLE = false, MD_OFFEN = {}, MD_DETAIL = {}, MD_SUCHE = "";
  function mdDetailHtml(r) {
    if (!r) return '<p class="kt-klein links">Lädt …</p>';
    if (!r.ok) return '<p class="kt-warn">' + esc(r.fehler) + "</p>";
    var m = r.mitglied, g = r.gemeldet;
    function zeile(t, w) { return "<dt>" + t + "</dt><dd>" + (w || '<span class="md-fehlt">fehlt</span>') + "</dd>"; }
    return '<dl class="md-detail">' +
      zeile("E-Mail", m.mail ? '<a href="mailto:' + esc(m.mail) + '">' + esc(m.mail) + "</a>" : "") +
      zeile("Telefon", m.tel.map(function (t) { return '<a href="tel:' + esc(t.replace(/[^\d+]/g, "")) + '">' + esc(t) + "</a>"; }).join(" · ")) +
      zeile("Adresse", m.str || m.ort ? esc(m.str) + "<br>" + esc((m.plz + " " + m.ort).trim()) : "") +
      zeile("Geburtstag", esc(datumDe(m.g))) +
      zeile("Mitglied", (m.seit ? "seit " + esc(datumDe(m.seit)) : "") + (m.ende ? " · Austritt " + esc(datumDe(m.ende)) : "") || "–") +
      zeile("Beitrag", esc(m.zahlart || "–") + " · SEPA-Mandat " + (m.mandat ? "vorhanden" : "<b>keins</b>")) +
      zeile("Antrag", m.antrag ? "in WISO abgelegt" : "") +
      (m.slug ? zeile("Website", '<a href="' + PFAD + "spieler/" + esc(m.slug) + '.html">Profil ansehen</a>') : "") +
      "</dl>" +
      (g && g.daten ? '<div class="md-gemeldet"><b>Selbst gemeldet am ' + esc(zeitKurz(g.z)) + "</b> – noch in WISO eintragen:<br>" +
        Object.keys(g.daten).map(function (k) { return esc(k) + ": " + esc(g.daten[k]); }).join("<br>") + "</div>" : "");
  }
  function mitgliederdatenVerwaltung(teil, M) {
    if (!teil) return;
    if (!M || M.fehlerText || !M.details) return mdUebersicht(teil, M);
    teil.innerHTML = '<div class="ml-umschalter" role="tablist">' +
      '<button type="button" data-ml-ans="uebersicht"' + (ML_ANSICHT === "uebersicht" ? ' class="an"' : "") + ">Übersicht (was fehlt)</button>" +
      '<button type="button" data-ml-ans="liste"' + (ML_ANSICHT === "liste" ? ' class="an"' : "") + ">Liste &amp; PDF</button></div><div data-ml-inhalt></div>";
    [].forEach.call(teil.querySelectorAll("[data-ml-ans]"), function (b) {
      b.addEventListener("click", function () { ML_ANSICHT = b.getAttribute("data-ml-ans"); mitgliederdatenVerwaltung(teil, M); });
    });
    var inhalt = teil.querySelector("[data-ml-inhalt]");
    if (ML_ANSICHT === "liste") mlAnzeigen(inhalt); else mdUebersicht(inhalt, M);
  }
  function mdUebersicht(teil, M) {
    if (!teil) return;
    if (!M) { teil.innerHTML = '<p class="kt-klein links">Lädt …</p>'; return; }
    if (M.fehlerText) { teil.innerHTML = '<p class="kt-warn">' + esc(M.fehlerText) + "</p>"; return; }
    if (M.leer) { teil.innerHTML = '<p class="kt-klein links">Noch keine Daten. Sie kommen mit dem nächsten update_all (einmal pro Woche aus WISO MeinVerein).</p>'; return; }
    var felder = M.felder.filter(function (f) { return M.zaehl[f]; });
    var such = MD_SUCHE.toLowerCase();
    var zeilen = M.liste.filter(function (x) { return (MD_ALLE || such || x.fehlt.length) && (!such || x.name.toLowerCase().indexOf(such) >= 0); });
    var unvoll = M.liste.filter(function (x) { return x.fehlt.length; }).length;
    var gem = M.liste.filter(function (x) { return x.gemeldet.length; }).length;
    var sp = felder.length + 1;
    teil.innerHTML =
      '<p class="kt-klein links" style="margin-top:0">Stand ' + esc(datumDe(new Date(M.stand).toISOString())) + " · " + M.liste.length + " aktuelle Mitglieder in WISO MeinVerein · " +
      "<b>" + unvoll + "</b> mit fehlenden Angaben" + (gem ? " · <b>" + gem + "</b> haben selbst etwas gemeldet (orange)" : "") + "</p>" +
      '<div class="md-zahlen">' + (felder.length ? felder.map(function (f) { return '<span class="md-zahl"><b>' + M.zaehl[f] + "</b> " + esc(f) + "</span>"; }).join("") : '<span class="kt-gut">Nichts fehlt.</span>') + "</div>" +
      '<div class="kt-zeile md-werkzeug"><input class="nl-feld" type="search" data-md-suche placeholder="Name suchen …" value="' + esc(MD_SUCHE) + '">' +
      '<label class="kt-check" style="margin:0"><input type="checkbox" data-md-alle' + (MD_ALLE ? " checked" : "") + "> <span>Auch vollständige zeigen</span></label></div>" +
      (zeilen.length ? '<div class="kt-karte kt-tabelle-rahmen"><table class="kt-tab md-tab"><thead><tr><th>Name</th>' + felder.map(function (f) { return "<th>" + esc(f) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        zeilen.map(function (x) {
          var name = M.details ? '<button type="button" class="md-name" data-md="' + esc(x.id) + '" aria-expanded="' + (MD_OFFEN[x.id] ? "true" : "false") + '">' + esc(x.name) + "</button>"
            : x.slug ? '<a href="' + PFAD + "spieler/" + esc(x.slug) + '.html">' + esc(x.name) + "</a>" : esc(x.name);
          return "<tr><td>" + name + (x.konto ? ' <span class="kt-tag mitglied" title="hat ein Website-Konto und sieht in „Mein Profil“, was fehlt">Konto</span>' : "") +
            (x.ende ? ' <span class="kt-grau">· Austritt ' + esc(datumDe(x.ende)) + "</span>" : "") + "</td>" +
            felder.map(function (f) {
              return x.fehlt.indexOf(f) < 0 ? '<td class="md-ok">✓</td>' : x.gemeldet.indexOf(f) >= 0 ? '<td class="md-gem" title="selbst gemeldet – noch in WISO eintragen">gemeldet</td>' : '<td class="md-fehlt">fehlt</td>';
            }).join("") + "</tr>" +
            (MD_OFFEN[x.id] ? '<tr class="md-auf"><td colspan="' + sp + '">' + mdDetailHtml(MD_DETAIL[x.id]) + "</td></tr>" : "");
        }).join("") + "</tbody></table></div>" : '<p class="kt-klein links">Keine Treffer.</p>') +
      '<p class="kt-klein links">Quelle: Liste „Aktuelle Mitglieder“ in WISO MeinVerein, Abgleich einmal pro Woche über update_all. ' +
      (M.details ? "Klick auf einen Namen zeigt die Kontaktdaten (ohne IBAN). Jeder Abruf wird protokolliert. "
        : "Kontaktdaten sieht nur, wer das Recht <b>mitgliederdaten</b> hat. ") +
      "Wer ein Website-Konto hat, sieht in „Mein Profil“, was bei ihm fehlt, und kann es dort eintragen – das kommt als Mail an " + "sgafk1952@gmail.com" + ". " +
      (M.ohneWebsite ? M.ohneWebsite + " Mitglieder aus WISO stehen nicht in der Website-Mitgliederliste." : "") + "</p>" +
      (M.protokoll && M.protokoll.length ? '<details class="md-protokoll"><summary class="kt-klein links">Protokoll: wer hat zuletzt Kontaktdaten angesehen</summary><ul class="mt-liste">' +
        M.protokoll.map(function (p) { return "<li>" + esc(zeitKurz(p.z)) + " · <b>" + esc(p.wer) + "</b> → " + esc(p.wen) + "</li>"; }).join("") + "</ul></details>" : "");
    var c = teil.querySelector("[data-md-alle]");
    c.addEventListener("change", function () { MD_ALLE = c.checked; mdUebersicht(teil, M); });
    var su = teil.querySelector("[data-md-suche]");
    su.addEventListener("input", function () {
      MD_SUCHE = su.value; mdUebersicht(teil, M);
      var neu = teil.querySelector("[data-md-suche]"); neu.focus(); neu.setSelectionRange(neu.value.length, neu.value.length);
    });
    [].forEach.call(teil.querySelectorAll("[data-md]"), function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-md");
        MD_OFFEN[id] = !MD_OFFEN[id];
        if (MD_OFFEN[id] && !MD_DETAIL[id]) api("m_mitglied_daten", { id: id }).then(function (r) { MD_DETAIL[id] = r; mdUebersicht(teil, M); });
        mdUebersicht(teil, M);
      });
    });
  }

  // Verwaltung → Mitgliederdaten → "Liste & PDF": alle Mitglieder (ohne Bankdaten) mit Spaltenwahl, Filtern und
  // PDF (A3 quer, pdf-lib im Browser). Nur mit Recht "mitgliederdaten"; das Laden der Liste wird protokolliert.
  var ML_ANSICHT = "uebersicht", ML_DATEN = null, ML_WAHL = null, ML_OPT = { aktiv: true, nurbuhl: false, nurdsb: false, unvoll: false, jugend: false, abw: false, gebmonat: "", klasse: "", sort: "name" };
  var ML_MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  function mlMonat(m) { return m.geb ? +String(m.geb).slice(5, 7) : 0; }
  // Altersklassen nach Jahrgang (wie DSJ und Bezirk): Stichtag 1. Januar des Jahres, in dem die Saison endet.
  //   Jugend U8 … U20: Jahrgang ≥ Saisonende − N (2026/27: U14 = Jahrgang 2013 und jünger)
  //   Senioren: vor dem 1. Januar des Saisonendes 60 geworden (2026/27: Jahrgang 1966 und älter)
  //   dazwischen eigene Stufen (20–29, 30–39 …), gleich gerechnet: Alter = Saisonstart − Jahrgang
  var ML_SAISON_AB_MONAT = 8;                       // ab August zählt die neue Saison
  var ML_JUGEND = [8, 10, 12, 14, 16, 18, 20];
  var ML_STUFEN = [[20, 29], [30, 39], [40, 49], [50, 59]];
  var ML_SENIOREN_AB = 60;
  function mlSaisonStart() { var h = new Date(); return h.getMonth() + 1 >= ML_SAISON_AB_MONAT ? h.getFullYear() : h.getFullYear() - 1; }
  function mlKlassen() {
    var k = ML_JUGEND.map(function (n) { return "U" + n; });
    return k.concat(ML_STUFEN.map(function (s) { return s[0] + "–" + s[1]; }), ["Senioren"]);
  }
  function mlKlasse(m) {                            // -> Index in mlKlassen() oder -1 (ohne Geburtstag)
    if (!m.geb) return -1;
    var s = mlSaisonStart(), a = s - +String(m.geb).slice(0, 4);   // Alter am 31.12. des Saisonstarts
    for (var i = 0; i < ML_JUGEND.length; i++) if (a <= ML_JUGEND[i] - 1) return i;
    if (a >= ML_SENIOREN_AB) return ML_JUGEND.length + ML_STUFEN.length;
    for (var j = 0; j < ML_STUFEN.length; j++) if (a >= ML_STUFEN[j][0] && a <= ML_STUFEN[j][1]) return ML_JUGEND.length + j;
    return -1;
  }
  function mlKlasseText(m) { var i = mlKlasse(m); return i < 0 ? "" : mlKlassen()[i]; }
  // Zwischenüberschriften in der Liste (nur bei Sortierung nach Monat oder Altersklasse)
  function mlGruppe(m) {
    if (ML_OPT.sort === "monat") return mlMonat(m) ? ML_MONATE[mlMonat(m) - 1] : "ohne Geburtstag";
    if (ML_OPT.sort === "klasse") {
      var i = mlKlasse(m), s = mlSaisonStart();
      if (i < 0) return "ohne Geburtstag";
      var k = mlKlassen()[i];
      if (i < ML_JUGEND.length) return k + " · Jahrgang " + (s + 1 - ML_JUGEND[i]) + " und jünger";
      if (k === "Senioren") return "Senioren (ab " + ML_SENIOREN_AB + ") · Jahrgang " + (s - ML_SENIOREN_AB) + " und älter";
      var st = ML_STUFEN[i - ML_JUGEND.length];
      return k + " Jahre · Jahrgang " + (s - st[1]) + "–" + (s - st[0]);
    }
    return null;
  }
  function mlLeer(s) { return !String(s == null ? "" : s).trim(); }
  function mlDatum(s) { return s ? String(s).slice(0, 10).split("-").reverse().join(".") : ""; }
  function mlAlter(geb, bis) {
    if (!geb) return null;
    var g = new Date(geb + "T12:00:00"), b = bis || new Date();
    var a = b.getFullYear() - g.getFullYear();
    if (b.getMonth() < g.getMonth() || (b.getMonth() === g.getMonth() && b.getDate() < g.getDate())) a--;
    return a;
  }
  function mlStand(s) { var d = new Date(typeof s === "number" ? s : String(s)); return isNaN(d) ? "" : ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + d.getFullYear(); }
  function mlTel(m) { return (m.tel || []).join(" / "); }
  function mlMandatNoetig(m) { return m.status !== "nurdsb" && !/^über /.test(m.zahlart || ""); }
  function mlFehlend(m) {
    if (m.status === "nurdsb") return [];
    var f = [];
    if (mlLeer(m.geb)) f.push("Geburtstag");
    if (mlLeer(m.str) || mlLeer(m.plz) || mlLeer(m.ort)) f.push("Adresse");
    if (!(m.tel || []).length) f.push("Telefon");
    if (mlLeer(m.mail)) f.push("E-Mail");
    if (mlMandatNoetig(m) && !m.mandat) f.push("SEPA-Mandat");
    if (!m.antrag) f.push("Antrag");
    return f;
  }
  function mlPruefe(m) {
    if (m.status === "nurdsb") return [];
    var p = [];
    if (!mlLeer(m.plz) && !/^\d{5}$/.test(String(m.plz).trim())) p.push("PLZ " + m.plz);
    if (!mlLeer(m.mail) && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(m.mail).trim())) p.push("E-Mail ungültig");
    (m.tel || []).forEach(function (t) { if (String(t).replace(/\D/g, "").length < 6 && p.indexOf("Telefon zu kurz") < 0) p.push("Telefon zu kurz"); });
    var a = mlAlter(m.geb);
    if (a !== null && (a < 4 || a > 100)) p.push("Geburtstag unplausibel");
    if (m.geschlecht === "keine Angabe") p.push("Geschlecht fehlt");
    if ((m.anrede === "Herr" && m.geschlecht === "weiblich") || (m.anrede === "Frau" && m.geschlecht === "männlich")) p.push("Anrede passt nicht zum Geschlecht");
    return p;
  }
  function mlAbw(m) {
    if (m.status === "nurdsb") return "nicht in Buhl";
    if (!m.dsbnr) return "nicht beim DSB";
    if (String(m.nr) !== String(m.dsbnr)) return "Nr. " + (m.nr || "–") + " / DSB " + m.dsbnr;
    return "";
  }
  // Tage bis zum nächsten Geburtstag (0 = heute), null ohne Datum; 29.02. zählt in Nicht-Schaltjahren als 28.02.
  function mlBisGeb(geb) {
    if (!geb) return null;
    var g = String(geb).slice(0, 10).split("-"), h = new Date(); h.setHours(12, 0, 0, 0);
    function am(j) { var d = new Date(j, +g[1] - 1, +g[2], 12); if (d.getMonth() !== +g[1] - 1) d = new Date(j, +g[1] - 1, 28, 12); return d; }
    var n = am(h.getFullYear()); if (n < h) n = am(h.getFullYear() + 1);
    return Math.round((n - h) / 864e5);
  }
  function mlNaechsterGeb(m) {
    var t = mlBisGeb(m.geb); if (t === null) return "";
    var g = String(m.geb).slice(0, 10).split("-"), d = new Date(); d.setDate(d.getDate() + t);
    return g[2] + "." + g[1] + ". – wird " + (d.getFullYear() - +g[0]) + (t === 0 ? " (heute)" : t === 1 ? " (morgen)" : " (in " + t + " Tagen)");
  }
  function mlJung(m) { var a = mlAlter(m.geb); return a !== null && a < 18; }
  var ML_SPALTEN = [
    { g: "Person", k: "nr", t: "Nr.", s: 1, w: function (m) { return m.nr || ""; }, p: 1 },
    { g: "Person", k: "anrede", t: "Anrede", s: 1, w: function (m) { return m.anrede; } },
    { g: "Person", k: "titel", t: "Titel", s: 1, w: function (m) { return m.titel; } },
    { g: "Person", k: "vorname", t: "Vorname", s: 1, w: function (m) { return m.vorname; }, p: 1 },
    { g: "Person", k: "nachname", t: "Nachname", s: 1, w: function (m) { return m.nachname; }, p: 1 },
    { g: "Person", k: "geschlecht", t: "Geschlecht", w: function (m) { return m.geschlecht === "keine Angabe" ? "" : m.geschlecht; }, p: 1 },
    { g: "Person", k: "geb", t: "Geburtstag", w: function (m) { return mlDatum(m.geb); }, p: 1 },
    { g: "Person", k: "naechster", t: "Nächster Geburtstag", w: mlNaechsterGeb },
    { g: "Person", k: "klasse", t: "Altersklasse", w: mlKlasseText },
    { g: "Person", k: "alter", t: "Alter", w: function (m) { var a = mlAlter(m.geb); return a === null ? "" : String(a); } },
    { g: "Adresse", k: "str", t: "Straße", s: 1, w: function (m) { return m.str; }, p: 1 },
    { g: "Adresse", k: "plz", t: "PLZ", s: 1, w: function (m) { return m.plz; }, p: 1 },
    { g: "Adresse", k: "ort", t: "Ort", s: 1, w: function (m) { return m.ort; }, p: 1 },
    { g: "Adresse", k: "land", t: "Land", w: function (m) { return m.land; } },
    { g: "Kontakt", k: "tel", t: "Telefon", s: 1, w: mlTel, p: 1 },
    { g: "Kontakt", k: "mail", t: "E-Mail", s: 1, w: function (m) { return m.mail; }, p: 1 },
    { g: "Kontakt", k: "mail2", t: "E-Mail 2", w: function (m) { return m.mail2; } },
    { g: "Mitgliedschaft", k: "eintritt", t: "Eintritt", w: function (m) { return mlDatum(m.eintritt); }, p: 1 },
    { g: "Mitgliedschaft", k: "jahre", t: "Mitgliedsjahre", w: function (m) { return m.eintritt ? String(mlAlter(m.eintritt)) : ""; } },
    { g: "Mitgliedschaft", k: "beitrag", t: "Beitragsart", w: function (m) { return m.beitrag; } },
    { g: "Mitgliedschaft", k: "antrag", t: "Antrag", w: function (m) { return m.antrag ? "vorhanden" : ""; }, p: 1 },
    { g: "Beitrag", k: "zahlart", t: "Zahlart", s: 1, w: function (m) { return m.zahlart; } },
    { g: "Beitrag", k: "mandat", t: "SEPA-Mandat", s: 1, w: function (m) { return m.mandat ? "vorhanden" : ""; }, p: mlMandatNoetig },
    { g: "Beitrag", k: "inhaber", t: "Kontoinhaber", w: function (m) { return m.inhaber; } },
    { g: "Beitrag", k: "ibank", t: "IBAN (gekürzt)", w: function (m) { return m.ibanK; } },
    { g: "Schach", k: "dsbnr", t: "Nr. DSB", w: function (m) { return m.dsbnr || ""; } },
    { g: "Schach", k: "dsbstatus", t: "DSB-Status", w: function (m) { return m.dsbstatus; } },
    { g: "Schach", k: "dwz", t: "DWZ", w: function (m) { return m.dwz ? String(m.dwz) : ""; } },
    { g: "Schach", k: "elo", t: "Elo", w: function (m) { return m.elo ? String(m.elo) : ""; } },
    { g: "Schach", k: "fide", t: "FIDE-Titel", w: function (m) { return m.fide; } },
    { g: "Schach", k: "mannschaft", t: "Mannschaft(en)", w: function (m) { return (m.mannschaften || []).join(", "); } },
    { g: "Schach", k: "konto", t: "Website-Konto", w: function (m) { return m.konto ? "ja" : "nein"; } },
    { g: "Prüfung", k: "abw", t: "Abweichung Buhl/DSB", w: mlAbw },
    { g: "Prüfung", k: "anzfehlt", t: "Anzahl fehlender Angaben", w: function (m) { return String(mlFehlend(m).length); } },
    { g: "Prüfung", k: "auff", t: "Auffälligkeiten", w: function (m) { return mlFehlend(m).map(function (x) { return x + " fehlt"; }).concat(mlPruefe(m)).join("; "); } }
  ];
  var ML_LINKS = { vorname: 1, nachname: 1 };
  function mlBuhl(m, club) { return "https://web.meinverein.de/club/" + club + "/members/member/" + m.id + "/edit"; }
  // Zelle: { txt, art: "" | "fehlt" | "abw" | "warn" }
  function mlZelle(s, m) {
    var txt = s.w(m) || "";
    if (s.k === "nr" && m.dsbnr && String(m.nr) !== String(m.dsbnr)) return { txt: (m.nr || "–") + "  (DSB " + m.dsbnr + ")", art: "abw" };
    if (s.k === "abw" && txt) return { txt: txt, art: "abw" };
    if (s.k === "plz" && txt && !/^\d{5}$/.test(txt)) return { txt: txt, art: "warn" };
    if (s.k === "mail" && txt && mlPruefe(m).indexOf("E-Mail ungültig") >= 0) return { txt: txt, art: "warn" };
    if (s.k === "auff" && txt) return { txt: txt, art: "warn" };
    var pflicht = typeof s.p === "function" ? s.p(m) : !!s.p;
    if (mlLeer(txt) && pflicht && m.status !== "nurdsb") return { txt: "fehlt", art: "fehlt" };
    return { txt: txt, art: "" };
  }
  function mlSpaltenGewaehlt() {
    if (!ML_WAHL) { ML_WAHL = {}; ML_SPALTEN.forEach(function (s) { if (s.s) ML_WAHL[s.k] = true; }); }
    return ML_SPALTEN.filter(function (s) { return ML_WAHL[s.k]; });
  }
  function mlMitglieder(L) {
    var o = ML_OPT;
    var l = L.mitglieder.filter(function (m) { return o[m.status]; });
    if (o.unvoll) l = l.filter(function (m) { return mlFehlend(m).length || mlPruefe(m).length; });
    if (o.jugend) l = l.filter(mlJung);
    if (o.abw) l = l.filter(function (m) { return mlAbw(m); });
    if (o.gebmonat) l = l.filter(function (m) { return mlMonat(m) === +o.gebmonat; });
    if (o.klasse !== "") l = l.filter(function (m) { return mlKlasse(m) === +o.klasse; });
    function nameCmp(a, b) { return (a.nachname + " " + a.vorname).localeCompare(b.nachname + " " + b.vorname, "de"); }
    function luecken(m) { return mlFehlend(m).length + mlPruefe(m).length; }
    l.sort(o.sort === "nr" ? function (a, b) { return (+a.nr || 1e9) - (+b.nr || 1e9) || nameCmp(a, b); }
      : o.sort === "fehlt" ? function (a, b) { return luecken(b) - luecken(a) || nameCmp(a, b); }
      : o.sort === "monat" ? function (a, b) { var x = a.geb ? String(a.geb).slice(5, 10) : "99", y = b.geb ? String(b.geb).slice(5, 10) : "99"; return x < y ? -1 : x > y ? 1 : nameCmp(a, b); }
      : o.sort === "klasse" ? function (a, b) { var x = mlKlasse(a), y = mlKlasse(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || String(b.geb || "").localeCompare(String(a.geb || "")) || nameCmp(a, b); }
      : o.sort === "geb" ? function (a, b) { var x = mlBisGeb(a.geb), y = mlBisGeb(b.geb); return (x === null ? 1e4 : x) - (y === null ? 1e4 : y) || nameCmp(a, b); } : nameCmp);
    return l;
  }
  function mlListe(teil, L) {
    var sp = mlSpaltenGewaehlt(), ml = mlMitglieder(L), o = ML_OPT;
    var buhl = L.mitglieder.filter(function (m) { return m.status !== "nurdsb"; });
    function n(f) { return buhl.filter(f).length; }
    var gruppen = [];
    ML_SPALTEN.forEach(function (s) { var g = gruppen.filter(function (x) { return x.g === s.g; })[0]; if (!g) gruppen.push(g = { g: s.g, l: [] }); g.l.push(s); });
    function check(id, text, an) { return '<label class="kt-check ml-check"><input type="checkbox" data-ml-opt="' + id + '"' + (an ? " checked" : "") + "> <span>" + text + "</span></label>"; }
    function radio(v, text) { return '<label class="kt-check ml-check"><input type="radio" name="ml-sort" data-ml-sort="' + v + '"' + (o.sort === v ? " checked" : "") + "> <span>" + text + "</span></label>"; }
    teil.innerHTML =
      '<div class="kt-karte"><h3 class="ml-h">Spalten</h3><div class="ml-gruppen">' +
      gruppen.map(function (g) {
        return '<div><b class="ml-gtitel">' + esc(g.g) + "</b>" + g.l.map(function (s) {
          return '<label class="kt-check ml-check"><input type="checkbox" data-ml-sp="' + s.k + '"' + (ML_WAHL[s.k] ? " checked" : "") + "> <span>" + esc(s.t) + "</span></label>";
        }).join("") + "</div>";
      }).join("") + "</div>" +
      '<div class="kt-zeile"><button type="button" class="kt-btn leise" data-ml-wahl="standard">Standard</button><button type="button" class="kt-btn leise" data-ml-wahl="alle">Alle</button><button type="button" class="kt-btn leise" data-ml-wahl="keine">Keine</button><button type="button" class="kt-btn leise" data-ml-wahl="geb">Geburtstagsliste</button></div></div>' +
      '<div class="kt-karte"><div class="ml-gruppen">' +
      '<div><b class="ml-gtitel">Mitglieder</b>' + check("aktiv", "Aktive (laut DSB)", o.aktiv) + check("nurbuhl", "Nur in Buhl, nicht beim DSB", o.nurbuhl) + check("nurdsb", "Nur beim DSB, nicht in Buhl", o.nurdsb) + "</div>" +
      '<div><b class="ml-gtitel">Filter</b>' + check("unvoll", "nur Unvollständige", o.unvoll) + check("jugend", "nur Jugend (unter 18)", o.jugend) + check("abw", "nur Abweichungen Buhl/DSB", o.abw) + '<div class="ml-monatzeile">Geburtstage im<select class="ml-monatwahl" data-ml-monat><option value="">allen Monaten</option>' +
        ML_MONATE.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (+o.gebmonat === i + 1 ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></div>" +
        '<div class="ml-monatzeile">Altersklasse<select class="ml-monatwahl" data-ml-klasse><option value="">alle</option>' +
        mlKlassen().map(function (n, i) { return '<option value="' + i + '"' + (o.klasse !== "" && +o.klasse === i ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></div></div>" +
      '<div><b class="ml-gtitel">Sortierung</b>' + radio("name", "Name") + radio("nr", "Mitgliedsnummer") + radio("fehlt", "meiste Lücken zuerst") + radio("monat", "Geburtstag nach Monaten") + radio("klasse", "Altersklasse") + radio("geb", "nächster Geburtstag") + "</div>" +
      '<div><b class="ml-gtitel">Überblick</b><div class="md-zahlen">' +
      '<span class="md-zahl"><b>' + n(function (m) { return m.status === "aktiv"; }) + "</b> aktiv</span>" +
      '<span class="md-zahl ml-rot"><b>' + n(function (m) { return mlFehlend(m).length || mlPruefe(m).length; }) + "</b> unvollständig</span>" +
      '<span class="md-zahl ml-rot"><b>' + L.mitglieder.filter(function (m) { return mlAbw(m); }).length + "</b> Abweichungen</span>" +
      '<span class="md-zahl"><b>' + n(mlJung) + "</b> Jugend</span></div></div>" +
      "</div></div>" +
      '<div class="kt-zeile ml-aktion"><button type="button" class="kt-btn" data-ml-pdf' + (sp.length && ml.length ? "" : " disabled") + ">PDF öffnen (A3 quer)</button>" +
      '<span class="kt-klein">' + ml.length + " Mitglieder · " + sp.length + " Spalten</span></div>" +
      '<div class="kt-karte kt-tabelle-rahmen ml-rahmen"><table class="kt-tab ml-tab"><thead><tr>' + sp.map(function (s) { return "<th>" + esc(s.t) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      ml.map(function (m, i) {
        var gr = mlGruppe(m), mk = gr !== null && (i === 0 || mlGruppe(ml[i - 1]) !== gr) ? '<tr class="ml-monat"><td colspan="' + sp.length + '">' + esc(gr) + "</td></tr>" : "";
        return mk + '<tr class="' + (m.status === "nurdsb" ? "ml-grau" : "") + '">' + sp.map(function (s) {
          var z = mlZelle(s, m), h = esc(z.txt);
          if (ML_LINKS[s.k] && m.id && z.txt) h = '<a href="' + esc(mlBuhl(m, L.club)) + '" target="_blank" rel="noopener" title="in Buhl bearbeiten">' + h + "</a>";
          return '<td class="ml-' + (z.art || "n") + '">' + h + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="kt-klein links">Stand ' + esc(mlStand(L.stand)) + " (wöchentlich aus Buhl + DSB). Die volle IBAN gibt es hier bewusst nicht – nur gekürzt; vollständig steht sie in Buhl. " +
      "Klick auf Vor- oder Nachname öffnet das Mitglied in Buhl (nur mit Buhl-Zugang). Das Laden dieser Liste wird protokolliert.</p>";

    [].forEach.call(teil.querySelectorAll("[data-ml-sp]"), function (c) { c.addEventListener("change", function () { ML_WAHL[c.getAttribute("data-ml-sp")] = c.checked; mlListe(teil, L); }); });
    [].forEach.call(teil.querySelectorAll("[data-ml-opt]"), function (c) { c.addEventListener("change", function () { ML_OPT[c.getAttribute("data-ml-opt")] = c.checked; mlListe(teil, L); }); });
    var kw = teil.querySelector("[data-ml-klasse]");
    if (kw) kw.addEventListener("change", function () { ML_OPT.klasse = kw.value; mlListe(teil, L); });
    var mw = teil.querySelector("[data-ml-monat]");
    if (mw) mw.addEventListener("change", function () { ML_OPT.gebmonat = mw.value; mlListe(teil, L); });
    [].forEach.call(teil.querySelectorAll("[data-ml-sort]"), function (c) { c.addEventListener("change", function () { ML_OPT.sort = c.getAttribute("data-ml-sort"); mlListe(teil, L); }); });
    [].forEach.call(teil.querySelectorAll("[data-ml-wahl]"), function (b) {
      b.addEventListener("click", function () {
        var w = b.getAttribute("data-ml-wahl");
        ML_SPALTEN.forEach(function (s) { ML_WAHL[s.k] = w === "alle" ? true : w === "keine" ? false : w === "geb" ? ["vorname", "nachname", "geb", "naechster", "mail", "mannschaft"].indexOf(s.k) >= 0 : !!s.s; });
        if (w === "geb") { ML_OPT.sort = "monat"; ML_OPT.nurbuhl = true; }
        mlListe(teil, L);
      });
    });
    var knopf = teil.querySelector("[data-ml-pdf]");
    knopf.addEventListener("click", function () {
      knopf.disabled = true;
      mlPdfLib().then(function () { return mlPdf(L, mlSpaltenGewaehlt(), mlMitglieder(L)); }).then(function (bytes) {
        knopf.disabled = false;
        window.open(URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })), "_blank");
      }, function () { knopf.disabled = false; alert("PDF konnte nicht erstellt werden."); });
    });
  }
  var ML_PDFLIB = null;
  function mlPdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return ML_PDFLIB || (ML_PDFLIB = new Promise(function (ok, fehler) {
      var s = document.createElement("script"); s.src = PFAD + "pdf-lib.min.js"; s.onload = ok; s.onerror = function () { ML_PDFLIB = null; fehler(); };
      document.head.appendChild(s);
    }));
  }
  // Standardschrift kann nur WinAnsi: Zeichen außerhalb ersetzen
  function mlAnsi(s) { return String(s).replace(/[^\x20-\x7E\xA0-\xFF\u20AC\u2013\u2014\u201E\u201C\u201D\u2019\u2026\u2022]/g, "?"); }
  function mlPdf(L, sp, ml) {
    var P = window.PDFLib, rgb = P.rgb;
    return P.PDFDocument.create().then(function (doc) {
      doc.setTitle("Mitgliederliste SG AFK – vertraulich");
      return Promise.all([doc.embedFont(P.StandardFonts.Helvetica), doc.embedFont(P.StandardFonts.HelveticaBold), doc.embedFont(P.StandardFonts.HelveticaOblique)]).then(function (fo) {
        var f = fo[0], fb = fo[1], fi = fo[2];
        var W = 1190.55, H = 841.89, R = 28, BREIT = W - 2 * R, PAD = 4;
        var BLAU = rgb(0.106, 0.165, 0.29), ZEBRA = rgb(0.965, 0.972, 0.984), ROTH = rgb(0.992, 0.925, 0.918),
          ROT = rgb(0.753, 0.224, 0.169), ORANGE = rgb(0.706, 0.325, 0.035), GRAU = rgb(0.42, 0.45, 0.5),
          SCHWARZ = rgb(0.12, 0.16, 0.2), LINIE = rgb(0.85, 0.87, 0.9);
        var zellen = ml.map(function (m) { return sp.map(function (s) { var z = mlZelle(s, m); z.txt = mlAnsi(z.txt); return z; }); });
        var kopf = sp.map(function (s) { return mlAnsi(s.t); });
        var fs = 8.5;
        function natuerlich(size) {
          return sp.map(function (s, j) {
            var m = fb.widthOfTextAtSize(kopf[j], size);
            zellen.forEach(function (r) { m = Math.max(m, (r[j].art === "fehlt" ? fi : f).widthOfTextAtSize(r[j].txt, size)); });
            return Math.min(220, Math.max(m, 10)) + 2 * PAD;
          });
        }
        function summe(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
        var w = natuerlich(fs), su = summe(w);
        if (su > BREIT) { fs = Math.max(6, fs * BREIT / su); w = natuerlich(fs); su = summe(w); }
        if (su > BREIT || sp.length > 3) w = w.map(function (x) { return x * BREIT / su; });
        var tb = summe(w);
        function passe(txt, font, max) {
          if (font.widthOfTextAtSize(txt, fs) <= max) return txt;
          while (txt.length > 1 && font.widthOfTextAtSize(txt + "…", fs) > max) txt = txt.slice(0, -1);
          return txt + "…";
        }
        var ZH = fs * 2, KH = fs * 2.3, seiten = [], seite, y;
        var auswahl = [ML_OPT.aktiv && "aktive Mitglieder (DSB)", ML_OPT.nurbuhl && "nur in Buhl", ML_OPT.nurdsb && "nur beim DSB"].filter(Boolean).join(", ");
        var filter = [ML_OPT.unvoll && "nur Unvollständige", ML_OPT.jugend && "nur Jugend", ML_OPT.abw && "nur Abweichungen", ML_OPT.gebmonat && "Geburtstage im " + ML_MONATE[ML_OPT.gebmonat - 1], ML_OPT.klasse !== "" && "Altersklasse " + mlKlassen()[+ML_OPT.klasse], ML_OPT.sort === "klasse" && "nach Altersklasse (Saison " + mlSaisonStart() + "/" + String(mlSaisonStart() + 1).slice(2) + ")", ML_OPT.sort === "geb" && "sortiert nach nächstem Geburtstag", ML_OPT.sort === "monat" && "nach Geburtsmonat"].filter(Boolean).join(", ");
        function neueSeite(erste) {
          seite = doc.addPage([W, H]); seiten.push(seite); y = H - R;
          if (erste) {
            seite.drawText("Mitgliederliste SG AFK", { x: R, y: y - 16, size: 16, font: fb, color: BLAU });
            seite.drawText(mlAnsi(auswahl + (filter ? " – " + filter : "") + " – " + ml.length + " Mitglieder"), { x: R, y: y - 31, size: 9.5, font: f, color: GRAU });
            y -= 44;
          }
          seite.drawRectangle({ x: R, y: y - KH, width: tb, height: KH, color: BLAU });
          var x = R;
          sp.forEach(function (s, j) { seite.drawText(passe(kopf[j], fb, w[j] - 2 * PAD), { x: x + PAD, y: y - KH + KH * 0.36, size: fs, font: fb, color: rgb(1, 1, 1) }); x += w[j]; });
          y -= KH;
        }
        neueSeite(true);
        zellen.forEach(function (r, i) {
          var gr = mlGruppe(ml[i]);
          if (gr !== null && (i === 0 || mlGruppe(ml[i - 1]) !== gr)) {
            if (y - 2 * ZH < R + 20) neueSeite(false);
            seite.drawRectangle({ x: R, y: y - ZH, width: tb, height: ZH, color: rgb(0.86, 0.91, 0.97) });
            seite.drawText(mlAnsi(gr), { x: R + PAD, y: y - ZH + ZH * 0.32, size: fs, font: fb, color: BLAU });
            y -= ZH;
          }
          if (y - ZH < R + 20) neueSeite(false);
          if (i % 2) seite.drawRectangle({ x: R, y: y - ZH, width: tb, height: ZH, color: ZEBRA });
          var grau = ml[i].status === "nurdsb", x = R;
          r.forEach(function (z, j) {
            if (z.art === "fehlt") seite.drawRectangle({ x: x, y: y - ZH, width: w[j], height: ZH, color: ROTH });
            var font = z.art === "fehlt" ? fi : z.art === "abw" ? fb : f;
            var farbe = z.art === "fehlt" || z.art === "abw" ? ROT : z.art === "warn" ? ORANGE : grau ? GRAU : SCHWARZ;
            if (z.txt) seite.drawText(passe(z.txt, font, w[j] - 2 * PAD), { x: x + PAD, y: y - ZH + ZH * 0.32, size: fs, font: font, color: farbe });
            if (z.txt && ML_LINKS[sp[j].k] && ml[i].id) {
              seite.node.addAnnot(doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, y - ZH, x + w[j], y], Border: [0, 0, 0],
                A: { Type: "Action", S: "URI", URI: P.PDFString.of(mlBuhl(ml[i], L.club)) } })));
            }
            x += w[j];
          });
          seite.drawLine({ start: { x: R, y: y - ZH }, end: { x: R + tb, y: y - ZH }, thickness: 0.4, color: LINIE });
          y -= ZH;
        });
        var stand = "Stand: " + mlStand(L.stand);
        seiten.forEach(function (p, i) {
          var fy = R - 12, nr = "Seite " + (i + 1) + " von " + seiten.length;
          p.drawText("vertraulich – nur für Berechtigte", { x: R, y: fy, size: 8, font: fb, color: ROT });
          p.drawText(stand, { x: W / 2 - f.widthOfTextAtSize(stand, 8) / 2, y: fy, size: 8, font: f, color: GRAU });
          p.drawText(nr, { x: W - R - f.widthOfTextAtSize(nr, 8), y: fy, size: 8, font: f, color: GRAU });
        });
        return doc.save();
      });
    });
  }
  var ML_TEIL = null;
  function mlAnzeigen(teil) {
    ML_TEIL = teil;
    if (!ML_DATEN) {
      teil.innerHTML = '<p class="kt-klein links">Lädt …</p>';
      ML_DATEN = "laedt";
      api("m_mitgliederliste").then(function (x) { ML_DATEN = x; if (ML_TEIL && document.body.contains(ML_TEIL)) mlAnzeigen(ML_TEIL); });
      return;
    }
    if (ML_DATEN === "laedt") { teil.innerHTML = '<p class="kt-klein links">Lädt …</p>'; return; }
    var x = ML_DATEN;
    if (!x.ok) { teil.innerHTML = '<p class="kt-warn">' + esc(x.fehler === "Unbekannte Anfrage" ? "Das Apps Script kennt die Liste noch nicht – einmal update_all laufen lassen." : x.fehler || "Nicht geladen") + "</p>"; ML_DATEN = null; return; }
    if (x.leer || x.alt) { teil.innerHTML = '<p class="kt-klein links">Die Liste kommt mit dem nächsten WISO-Abgleich (einmal pro Woche über update_all, sofort mit <b>py wiso.py</b> in der Mitgliederverwaltung).</p>'; return; }
    mlListe(teil, x);
  }

  // Verwaltung → Reiter "Mails" (nur Inhaber)
  function mailsVerwaltung(teil, M, laden, fertig) {
    if (!teil) return;
    if (!M) { teil.innerHTML = '<p class="kt-klein links">Lädt …</p>'; return; }
    if (M.fehlerText) { teil.innerHTML = '<p class="kt-warn">' + esc(M.fehlerText) + "</p>"; return; }
    var st = M.letzter;
    var zahl = NL_THEMEN.map(function (t) { return t[1] + ": " + (M.themen[t[0]] || 0); }).join(" · ");
    teil.innerHTML =
      '<div class="kt-karte"><h3 style="margin-top:0">Stand</h3>' +
      "<p><b>" + M.abonnenten + "</b> bestätigte Abonnenten" + (M.unbestaetigt ? ", " + M.unbestaetigt + " noch nicht bestätigt" : "") + " · <b>" + M.warteschlange + "</b> Neuigkeiten warten</p>" +
      '<p class="kt-klein links">' + esc(zahl) + "</p>" +
      (st ? '<p class="kt-klein links">Letzter Lauf: ' + zeitKurz(st.zeit) + (st.fehler ? ' – <span class="kt-warn">' + esc(st.fehler) + "</span>" : " – " + (st.mails || 0) + " Mails" + (st.rest != null ? ", heute noch " + st.rest + " möglich" : "")) + "</p>" : "") +
      '<div class="kt-zeile"><button type="button" class="kt-btn leise" data-m="test">Testmail an mich</button><button type="button" class="kt-btn leise" data-m="jetzt">Jetzt verschicken</button></div>' +
      '<p class="kt-klein links">Absender: <b>' + esc(M.absender || "sgafk1952@gmail.com") + '</b> (Google erlaubt ca. 100 Empfänger pro Tag)</p></div>';
    function aktion(art, daten, knopf) {
      knopf.disabled = true;
      var d = { aktion: art };
      for (var k in daten) d[k] = daten[k];
      api("n_admin", d).then(function (r) {
        knopf.disabled = false;
        if (r.ok && art === "jetzt") r.meldung = r.mails ? r.mails + " Mails verschickt." : (r.info || "Nichts zu verschicken.");
        fertig(r);
      });
    }
    teil.querySelector('[data-m="test"]').addEventListener("click", function (ev) { aktion("test", {}, ev.target); });
    teil.querySelector('[data-m="jetzt"]').addEventListener("click", function (ev) { aktion("jetzt", {}, ev.target); });
  }

  // ---------- Seite "vorstand.html": Vorstands-Ordner (Google Drive des Vereinskontos, Ordner.gs) ----------
  var VO_MAX = 25 * 1024 * 1024;
  function voDatum(ms) { var d = new Date(ms); return zweistellig(d.getDate()) + "." + zweistellig(d.getMonth() + 1) + "." + d.getFullYear(); }
  function voGroesse(b) { return !b ? "" : b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1).replace(".", ",") + " MB"; }
  function voArt(d) {
    var n = d.name.toLowerCase(), t = d.typ || "";
    if (/pdf$/.test(t) || /\.pdf$/.test(n)) return "PDF";
    if (/document|word/.test(t) || /\.(docx?|odt|rtf)$/.test(n)) return "DOC";
    if (/spreadsheet|excel/.test(t) || /\.(xlsx?|ods|csv)$/.test(n)) return "XLS";
    if (/presentation|powerpoint/.test(t) || /\.(pptx?|odp)$/.test(n)) return "PPT";
    if (/^image\//.test(t)) return "BILD";
    if (/zip|compressed/.test(t) || /\.(zip|7z|rar)$/.test(n)) return "ZIP";
    return (n.match(/\.(\w{1,4})$/) || [0, "DATEI"])[1].toUpperCase();
  }
  function seiteVorstand(box, a) {
    if (!a) { box.innerHTML = '<div class="kt-karte"><p>Bitte zuerst <a href="#" data-login>anmelden</a>.</p></div>'; box.querySelector("[data-login]").addEventListener("click", function (ev) { ev.preventDefault(); fenster("login"); }); return; }
    if (!a.ich.darf.vorstand) { box.innerHTML = '<div class="kt-karte"><p>Der Vorstands-Ordner ist nur für Vorstandsmitglieder (Recht „vorstands-ordner“).</p></div>'; return; }
    var aktuell = (location.hash || "").slice(1), stand = null;
    function laden(id, still) {
      if (!still) box.innerHTML = '<div class="kt-karte"><p class="kt-klein links">Lädt …</p></div>';
      return schnell("vo:" + (id || ""), function () { return api("o_liste", { ordner: id || "" }); }, function (r) {
        if (!r || !r.ok) return box.innerHTML = '<div class="kt-karte"><p class="kt-warn">' + esc((r && r.fehler) || "Nicht geladen") + "</p></div>";
        stand = r; zeichnen(r);
      });
    }
    function geh(id) { aktuell = id || ""; history.replaceState(null, "", location.pathname + (aktuell ? "#" + aktuell : "")); laden(aktuell); }
    function zeichnen(r) {
      var pfad = '<nav class="vo-pfad"><a href="#" data-geh="">Vorstands-Ordner</a>' + r.pfad.map(function (p) {
        return ' <span>›</span> <a href="#" data-geh="' + esc(p.id) + '">' + esc(p.name) + "</a>"; }).join("") + "</nav>";
      var zeilen = r.ordner.map(function (o) {
        return '<li class="vo-zeile vo-ordner"><a href="#" data-geh="' + esc(o.id) + '"><span class="vo-icon">▸</span><span class="vo-name">' + esc(o.name) + "</span></a>" +
          '<span class="vo-info">' + voDatum(o.zeit) + '</span><button type="button" class="vo-weg" data-weg="' + esc(o.id) + '" data-name="' + esc(o.name) + '" title="Ordner löschen">×</button></li>';
      }).concat(r.dateien.map(function (d) {
        return '<li class="vo-zeile"><a href="#" data-datei="' + esc(d.id) + '" title="' + esc(d.notiz) + '"><span class="vo-icon vo-art">' + esc(voArt(d)) + '</span><span class="vo-name">' + esc(d.name) + "</span></a>" +
          '<span class="vo-info">' + (d.google ? "Google" : voGroesse(d.groesse)) + " · " + voDatum(d.zeit) + "</span>" +
          '<button type="button" class="vo-weg" data-weg="' + esc(d.id) + '" data-name="' + esc(d.name) + '" title="Datei löschen">×</button></li>';
      })).join("");
      box.innerHTML = '<div class="kt-karte">' + pfad +
        '<div class="kt-zeile vo-knoepfe"><label class="kt-btn">Dateien hochladen<input type="file" multiple hidden data-hoch></label>' +
        '<button type="button" class="kt-btn leise" data-neu>Neuer Ordner</button>' +
        '<a class="kt-btn leise" href="' + esc(r.drive) + '" target="_blank" rel="noopener">In Google Drive öffnen</a></div>' +
        '<p class="kt-klein links vo-status" hidden></p>' +
        (zeilen ? '<ul class="vo-liste">' + zeilen + "</ul>" : '<p class="kt-klein links">Dieser Ordner ist leer.</p>') +
        "</div>" + '<p class="kt-klein links">Nur sichtbar für den Inhaber und Mitglieder mit dem Recht „vorstands-ordner“. Klick auf eine Datei: PDFs und Bilder öffnen sich, alles andere wird heruntergeladen. Gelöschtes liegt noch 30 Tage im Papierkorb von Google Drive.</p>';
      box.querySelectorAll("[data-geh]").forEach(function (x) { x.addEventListener("click", function (ev) { ev.preventDefault(); geh(x.getAttribute("data-geh")); }); });
      box.querySelectorAll("[data-datei]").forEach(function (x) { x.addEventListener("click", function (ev) { ev.preventDefault(); oeffnen(x); }); });
      box.querySelectorAll("[data-weg]").forEach(function (x) { x.addEventListener("click", function () {
        if (!confirm("„" + x.getAttribute("data-name") + "“ löschen?")) return;
        x.disabled = true;
        api("o_weg", { id: x.getAttribute("data-weg") }).then(fertig);
      }); });
      box.querySelector("[data-neu]").addEventListener("click", function () {
        var n = prompt("Name des neuen Ordners:");
        if (n && n.trim()) api("o_neu", { ordner: r.id, name: n.trim() }).then(fertig);
      });
      box.querySelector("[data-hoch]").addEventListener("change", function (ev) { hochladen(Array.prototype.slice.call(ev.target.files || []), r.id); });
    }
    function status(t) { var p = box.querySelector(".vo-status"); if (p) { p.hidden = !t; p.textContent = t || ""; } }
    function fertig(r) {
      laden(aktuell, true).then(function () { if (r) meldung(box, r.ok ? r.meldung : r.fehler, r.ok ? "gut" : "schlecht"); });
    }
    function hochladen(liste, ordner) {
      var ok = 0, fehler = [];
      function naechste(i) {
        if (i >= liste.length) { fertig({ ok: !fehler.length, meldung: ok + (ok === 1 ? " Datei" : " Dateien") + " hochgeladen.", fehler: fehler.join(" · ") }); return; }
        var f = liste[i];
        if (f.size > VO_MAX) { fehler.push(f.name + ": zu groß (höchstens 25 MB)"); return naechste(i + 1); }
        status("Lade hoch: " + f.name + " (" + (i + 1) + "/" + liste.length + ") …");
        var rd = new FileReader();
        rd.onload = function () {
          var b64 = String(rd.result).split(",")[1] || "";
          api("o_hoch", { ordner: ordner, name: f.name, typ: f.type || "application/octet-stream", daten: b64 }).then(function (r) {
            if (r.ok) ok++; else fehler.push(f.name + ": " + r.fehler);
            naechste(i + 1);
          });
        };
        rd.onerror = function () { fehler.push(f.name + ": nicht lesbar"); naechste(i + 1); };
        rd.readAsDataURL(f);
      }
      naechste(0);
    }
    function oeffnen(x) {
      var fenster2 = null, name = x.querySelector(".vo-name").textContent;
      status("Öffne „" + name + "“ …");
      api("o_datei", { id: x.getAttribute("data-datei") }).then(function (r) {
        status("");
        if (!r.ok) return meldung(box, r.fehler, "schlecht");
        var bin = atob(r.daten), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([arr], { type: r.typ }));
        if (/^(application\/pdf|image\/)/.test(r.typ)) fenster2 = window.open(url, "_blank");
        if (!fenster2) { var l = document.createElement("a"); l.href = url; l.download = r.name; document.body.appendChild(l); l.click(); l.remove(); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      });
    }
    laden(aktuell);
  }

  // ---------- Seite "mail.html": Links aus den Benachrichtigungs-Mails (bestätigen / abbestellen) ----------
  function seiteMail(box) {
    var q = new URLSearchParams(location.search), b = q.get("b") || "", art = q.has("ok") ? "ok" : q.has("ab") ? "ab" : "", w = q.get(art) || "";
    var weiter = '<p class="kt-klein links"><a href="' + PFAD + 'mein-profil.html#benachrichtigungen">Zu den Einstellungen</a> · <a href="' + PFAD + '">Zur Startseite</a></p>';
    function ergebnis(r) {
      box.innerHTML = '<div class="kt-karte"><p class="kt-meldung ' + (r.ok && r.gueltig !== false ? "gut" : "schlecht") + '">' + esc(r.ok ? r.text : r.fehler) + "</p>" + weiter + "</div>";
    }
    if (!art || !b || !w) return ergebnis({ ok: false, fehler: "Dieser Link ist unvollständig. Bitte den Link aus der Mail komplett öffnen." });
    function schicken() {
      box.innerHTML = '<div class="kt-karte"><p class="kt-klein links">Einen Moment …</p></div>';
      apiRoh("n_link", { art: art, b: b, w: w }).then(ergebnis);
    }
    if (art === "ok") return schicken();
    box.innerHTML = '<div class="kt-karte"><p>Möchtest du alle E-Mail-Benachrichtigungen abbestellen? Deine Adresse wird dann gelöscht.</p>' +
      '<div class="kt-zeile"><button type="button" class="kt-btn rot" data-ab>Ja, abbestellen</button></div>' + weiter + "</div>";
    box.querySelector("[data-ab]").addEventListener("click", schicken);
  }

  // ---------- Profil: Berichte, in denen du vorkommst ----------
  var MEINE = null;
  function meineDaten() {
    if (!MEINE) MEINE = fetch(PFAD + "spieler/meine.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).catch(function () { return { berichte: {} }; });
    return MEINE;
  }
  function meineBerichteKarte(el, a, M) {
    var l = (M.berichte || {})[a.ich.slug] || [];
    if (!l.length) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = "<h2>Berichte, in denen du vorkommst</h2><ul class=\"mt-liste\">" + l.map(function (b) {
      return '<li><a href="' + PFAD + esc(b.link) + '">' + (b.datum ? "<b>" + esc(datumDe(b.datum)) + "</b> " : "") + esc(b.titel) + "</a></li>";
    }).join("") + "</ul>";
  }

  // "Nur für Mitglieder": Knöpfe im Schloss (sperre.py) öffnen Anmelden/Registrieren
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest(".ms-login");
    if (!b) return;
    ev.preventDefault();
    [].forEach.call(document.querySelectorAll("dialog[open]"), function (d) { d.close(); });   // Team-Fenster/Spielerkarte liegen sonst darüber
    fenster(b.getAttribute("data-ans") === "reg" ? "reg" : "login");
  });

  // ---------- Live-Turnier (chess-results über das Apps Script) ----------
  var LIVE_FARBE_VEREIN = /aschheim|feldkirchen|kirchheim|\bafk\b/i;   // eigene Spieler in der Tabelle hervorheben
  function liveReiter() {
    var nav = document.querySelector(".kopf nav");
    if (!nav) return;
    fetch(PFAD + "live.json?" + Math.floor(Date.now() / 60000), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; }).then(function (j) {
        if (!j || !j.aktiv) return;
        var heute = new Date(), iso = heute.getFullYear() + "-" + ("0" + (heute.getMonth() + 1)).slice(-2) + "-" + ("0" + heute.getDate()).slice(-2);
        if (j.bis && iso > j.bis) return;
        var hier = /live(-en)?\.html$/.test(location.pathname);
        var a = el('<a class="nav-live' + (j.art === "wochen" ? " ruhig" : "") + '" href="' + PFAD + 'live.html"' + (hier ? ' aria-current="page"' : "") +
          ' title="' + esc(j.name || "") + '"><span class="live-punkt"></span>' + (j.art === "wochen" ? "" : "LIVE") + '<span class="nav-live-name">' + (j.art === "wochen" ? "" : " · ") + esc(j.kurz || j.name || "Turnier") + "</span></a>");
        var erst = nav.querySelector(":scope > a, :scope > .nav-gruppe");
        nav.insertBefore(a, erst ? erst.nextSibling : null);
        // Handy: Navigation steckt im Burger -> schmale Leiste unter dem Kopf
        var kopf = document.querySelector("header.kopf");
        if (kopf && !hier) kopf.insertAdjacentElement("afterend", el('<a class="lv-leiste' + (j.art === "wochen" ? " ruhig" : "") + '" href="' + PFAD + 'live.html"><span class="live-punkt"></span>' +
          (j.art === "wochen" ? "" : "LIVE: ") + esc(j.kurz || j.name || "Turnier") + " – Paarungen →</a>"));
      });
  }
  function liveNorm(s) {
    return String(s || "").toLowerCase().replace(/\b(gm|im|fm|cm|wgm|wim|wfm|wcm|nm|ag|af)\b/g, " ").replace(/[^a-zäöüß\s-]/g, " ")
      .split(/[\s-]+/).filter(function (x) { return x.length > 1; });
  }
  function liveGleich(name, ich) {
    var a = liveNorm(name), b = liveNorm(ich);
    return b.length >= 2 && b.every(function (x) { return a.indexOf(x) >= 0; });
  }
  function seiteLive(box, konto) {
    var D = null, REITER = "runde", ALT = {}, LETZTE = 0, TIMER = null, TITEL = document.title, FEHLER = 0, NACH = 0;
    var ICH = konto && konto.ich ? konto.ich.name : "";
    box.innerHTML = '<p class="kt-klein links">Lädt den aktuellen Stand …</p>';
    function spalten(t) {          // leere Spalten weg
      var nutz = t.kopf.map(function (_, i) { return t.zeilen.some(function (z) { return (z[i] || "").trim(); }); });
      return nutz;
    }
    function idx(kopf, re) { var r = []; kopf.forEach(function (k, i) { if (re.test(k)) r.push(i); }); return r; }
    var EIGENE = {};
    function eigeneMerken(t) {
      if (!t) return;
      var n = idx(t.kopf, /^(name|teilnehmer|spieler|weiß|weiss|schwarz|white|black)/i)[0], v = idx(t.kopf, /verein|club|ort/i)[0];
      if (n == null || v == null) return;
      t.zeilen.forEach(function (z) { if (LIVE_FARBE_VEREIN.test(z[v] || "")) EIGENE[z[n]] = 1; });
    }
    function tabelle(t, mitIch) {
      if (!t) return '<p class="kt-klein links">Noch nichts da – sobald die Runde bei chess-results ausgelost ist, erscheint sie hier von selbst.</p>';
      var nutz = spalten(t), namen = idx(t.kopf, /^(name|teilnehmer|spieler|weiß|weiss|schwarz|white|black)/i);
      var paarung = t.kopf.some(function (k) { return /ergebnis|result/i.test(k); });
      var neben = t.kopf.map(function (k) { return /^(nr|snr|elo|dwz|land|wtg\d*|typ|gr|fed|rtg|ratg|fideid|fide-id)\.?$/i.test(k.trim()) || (paarung && /^(pkt|pts)\.?$/i.test(k.trim())); });
      var kopf = t.kopf.map(function (k, i) { return nutz[i] ? "<th" + (neben[i] ? ' class="lv-neben"' : "") + ">" + esc(k) + "</th>" : ""; }).join("");
      var body = t.zeilen.map(function (z) {
        var mein = mitIch && ICH && namen.some(function (i) { return liveGleich(z[i], ICH); });
        var eigen = namen.some(function (i) { return EIGENE[z[i]]; });
        return '<tr class="' + (mein ? "lv-ich" : eigen ? "lv-eigen" : "") + '">' + z.map(function (c, i) {
          if (!nutz[i]) return "";
          var n = namen.indexOf(i) >= 0;
          return '<td class="' + (n ? "name" + (EIGENE[c] ? " eigen" : "") : "") + (neben[i] ? " lv-neben" : "") + '">' + esc(c) + "</td>";
        }).join("") + "</tr>";
      }).join("");
      return '<div class="lv-tab-rahmen"><table class="lv-tab"><thead><tr>' + kopf + "</tr></thead><tbody>" + body + "</tbody></table></div>";
    }
    function meinBrett(p) {
      if (!ICH || !p) return "";
      var namen = idx(p.kopf, /^(name|teilnehmer|spieler|weiß|weiss|schwarz|white|black)/i), br = idx(p.kopf, /^(br|bo|brett|tisch)\.?$/i)[0], erg = idx(p.kopf, /ergebnis|result|erg/i)[0];
      for (var j = 0; j < p.zeilen.length; j++) {
        var z = p.zeilen[j];
        for (var k = 0; k < namen.length; k++) {
          if (liveGleich(z[namen[k]], ICH)) {
            var gegner = z[namen[1 - k]] || "spielfrei", weiss = k === 0;
            return '<div class="lv-mein"><span class="kt-grau">Runde ' + D.runde + " · dein Brett</span><b>Brett " + esc(br != null ? z[br] : "?") + "</b>" +
              "<span>Du spielst mit <b>" + (weiss ? "Weiß" : "Schwarz") + "</b> gegen <b>" + esc(gegner) + "</b>" +
              (erg != null && z[erg] && /\d|½|\+/.test(z[erg]) ? " · Ergebnis " + esc(z[erg]) : "") + "</span></div>";
          }
        }
      }
      return "";
    }
    function zeichnen() {
      if (!D) return;
      if (!D.aktiv) { box.innerHTML = '<div class="kt-karte"><p style="margin:0">Gerade läuft kein Live-Turnier. Die Ergebnisse vergangener Turniere stehen unter <a href="' + PFAD + 'turniere.html">Turniere</a>.</p></div>'; return; }
      eigeneMerken(D.tabelle);
      var status = D.fertig ? '<span class="lv-chip fertig">Endstand</span>'
        : D.runde > D.gewertet ? '<span class="lv-chip an"><span class="live-punkt"></span>Runde ' + D.runde + " läuft</span>"
        : '<span class="lv-chip">Warten auf Runde ' + (D.runde + 1) + "</span>";
      var runden = [];
      for (var i = 1; i <= Math.max(D.runde, D.gewertet); i++) runden.push(i);
      box.innerHTML =
        '<div class="lv-kopf"><div><div class="lv-name">' + esc(D.name) + "</div>" +
        '<div class="lv-runde">' + (D.runde ? "Runde " + D.runde + (D.gesamt ? " von " + D.gesamt : "") : "Noch nicht ausgelost") + " " + status + "</div></div>" +
        '<div class="lv-stand kt-grau">aktualisiert <span data-lv-alter>gerade eben</span><br><a href="' + esc(D.link) + '" target="_blank" rel="noopener">bei chess-results ↗</a></div></div>' +
        meinBrett(D.paarungen) +
        '<div class="kt-reiter lv-reiter">' +
        '<button type="button" data-lv="runde"' + (REITER === "runde" ? ' class="an"' : "") + ">Paarungen R" + (D.runde || "–") + "</button>" +
        '<button type="button" data-lv="tabelle"' + (REITER === "tabelle" ? ' class="an"' : "") + ">" + (D.start ? "Teilnehmer" : "Tabelle" + (D.gewertet === 1 ? " nach R1" : "")) + "</button>" +
        (runden.length > 1 ? '<button type="button" data-lv="frueher"' + (REITER === "frueher" ? ' class="an"' : "") + ">Frühere Runden</button>" : "") + "</div>" +
        '<div data-lv-teil="runde"' + (REITER === "runde" ? "" : " hidden") + ">" + tabelle(D.paarungen, true) + "</div>" +
        '<div data-lv-teil="tabelle"' + (REITER === "tabelle" ? "" : " hidden") + ">" +
        (D.gewertet > 1 ? '<div class="lv-runden"><span class="kt-grau" style="align-self:center">Stand nach</span>' +
          runden.filter(function (r) { return r <= D.gewertet; }).map(function (r) {
            return '<button type="button" class="kt-mini' + ((NACH || D.gewertet) === r ? " an" : "") + '" data-lv-nach="' + r + '">R' + r + "</button>";
          }).join("") + "</div>" : "") +
        '<div data-lv-tab>' + (NACH && NACH < D.gewertet ? '<p class="kt-klein links">Lädt …</p>' : tabelle(D.tabelle, true)) + "</div></div>" +
        '<div data-lv-teil="frueher"' + (REITER === "frueher" ? "" : " hidden") + '><div class="lv-runden">' +
        runden.filter(function (r) { return r !== D.runde; }).map(function (r) { return '<button type="button" class="kt-mini" data-lv-rd="' + r + '">R' + r + "</button>"; }).join("") +
        '</div><div data-lv-alt><p class="kt-klein links">Runde wählen.</p></div></div>' +
        '<p class="kt-klein links">' + (D.takt >= 86400 ? "Der Stand wird einmal am Tag von chess-results geholt."
          : "Die Seite aktualisiert sich von selbst (" + ({ 30: "alle 30 Sekunden", 60: "jede Minute", 300: "alle 5 Minuten", 3600: "jede Stunde" }[D.takt] || "regelmäßig") + ") – du musst nichts neu laden.") +
        (Object.keys(EIGENE).length ? " Fett: Spieler der SG AFK." : "") + "</p>";
      [].forEach.call(box.querySelectorAll("[data-lv]"), function (b) {
        b.addEventListener("click", function () { REITER = b.getAttribute("data-lv"); zeichnen(); });
      });
      [].forEach.call(box.querySelectorAll("[data-lv-nach]"), function (b) {
        b.addEventListener("click", function () {
          var n = +b.getAttribute("data-lv-nach");
          NACH = n >= D.gewertet ? 0 : n;
          zeichnen();
        });
      });
      if (NACH && NACH < D.gewertet && REITER === "tabelle") standNach(NACH);
      [].forEach.call(box.querySelectorAll("[data-lv-rd]"), function (b) {
        b.addEventListener("click", function () {
          var rd = +b.getAttribute("data-lv-rd"), ziel = box.querySelector("[data-lv-alt]");
          [].forEach.call(box.querySelectorAll("[data-lv-rd]"), function (x) { x.classList.toggle("an", x === b); });
          if (ALT[rd]) { ziel.innerHTML = "<h3>Runde " + rd + "</h3>" + tabelle(ALT[rd], true); return; }
          ziel.innerHTML = '<p class="kt-klein links">Lädt Runde ' + rd + " …</p>";
          api("live", { rd: rd }).then(function (x) { if (x.ok) { ALT[rd] = x.paarungen; ziel.innerHTML = "<h3>Runde " + rd + "</h3>" + tabelle(x.paarungen, true); } else ziel.innerHTML = '<p class="kt-warn">' + esc(x.fehler || "Fehler") + "</p>"; });
        });
      });
    }
    // Tabelle nach Runde n: chess-results liefert nur den aktuellen Stand -> aus den Paarungen R1..n selbst rechnen
    function rundeHolen(rd) {
      if (ALT[rd]) return Promise.resolve(ALT[rd]);
      return api("live", { rd: rd }).then(function (x) { if (x.ok && x.paarungen) ALT[rd] = x.paarungen; return x.ok ? x.paarungen : null; });
    }
    function wert(t) { t = String(t || "").trim(); return t === "½" ? 0.5 : t === "+" ? 1 : t === "-" ? 0 : parseFloat(t.replace(",", ".").replace("½", ".5")) || 0; }
    function standNach(n) {
      var ziel = box.querySelector("[data-lv-tab]");
      var rd = []; for (var i = 1; i <= n; i++) rd.push(i);
      Promise.all(rd.map(rundeHolen)).then(function (alle) {
        if (NACH !== n) return;                                  // inzwischen andere Runde gewählt
        var P = {};
        function sp(name) { if (!(name in P)) P[name] = 0; }
        alle.forEach(function (p) {
          if (!p) return;
          var nm = idx(p.kopf, /^(name|teilnehmer|spieler|weiß|weiss|schwarz|white|black)/i), e = idx(p.kopf, /ergebnis|result|erg/i)[0];
          if (nm.length < 2 || e == null) return;
          p.zeilen.forEach(function (z) {
            var w = (z[nm[0]] || "").trim(), b = (z[nm[1]] || "").trim(), r = (z[e] || "").trim();
            if (!w) return;
            sp(w);
            var frei = !b || /spielfrei|bye|nicht ausgelost|not paired/i.test(b);
            var m = r.match(/^([0-9½+-]|[01][.,]5)\s*[-:]\s*([0-9½+-]|[01][.,]5)$/);
            if (frei) { P[w] += wert(m ? m[1] : r); return; }
            sp(b);
            if (!m) return;                                     // noch nicht gespielt
            var teile = [m[1], m[2]];
            P[w] += wert(teile[0]); P[b] += wert(teile[1]);
          });
        });
        var liste = Object.keys(P).map(function (n2) { return { n: n2, p: P[n2] }; })
          .sort(function (a, b) { return b.p - a.p || a.n.localeCompare(b.n); });
        function zahl(x) { return String(x).replace(".5", "½").replace(/^0½$/, "½"); }
        var rang = 0;
        var t = { kopf: ["Rg.", "Name", "Pkt."], zeilen: liste.map(function (x, i) {
          if (!i || x.p !== liste[i - 1].p) rang = i + 1;          // punktgleich = gleicher Platz
          return [String(rang), x.n, zahl(x.p)];
        }) };
        ziel.innerHTML = tabelle(t, true) + '<p class="kt-klein links">Stand nach Runde ' + n + " – aus den Paarungen berechnet. Punktgleiche stehen alphabetisch; die Feinwertung gibt es nur in der aktuellen Tabelle von chess-results.</p>";
      });
    }
    function hinweisNeueRunde(r) {
      var t = el('<div class="lv-toast">Runde ' + r + " ist ausgelost!</div>");
      document.body.appendChild(t); setTimeout(function () { t.remove(); }, 6000);
      try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
      var an = 0, blink = setInterval(function () { document.title = an++ % 2 ? TITEL : "● Runde " + r + " ist da"; if (an > 12 || !document.hidden && an > 4) { clearInterval(blink); document.title = TITEL; } }, 1000);
    }
    function holen() {
      api("live").then(function (x) {
        if (!x || !x.ok) { FEHLER++; if (!D) box.innerHTML = '<p class="kt-warn">Gerade nicht erreichbar (' + esc((x && x.fehler) || "keine Verbindung") + "). Neuer Versuch läuft …</p>"; }
        else {
          FEHLER = 0;
          if (D && D.aktiv && x.runde > (D.runde || 0) && x.paarungen) { hinweisNeueRunde(x.runde); REITER = "runde"; }
          D = x; LETZTE = Date.now(); zeichnen();
        }
        clearTimeout(TIMER);
        var takt = Math.min(D && D.takt ? D.takt : 30, 3600) * 1000 * (FEHLER ? Math.min(4, 1 + FEHLER) : 1);
        if (D && (D.fertig || !D.aktiv)) takt = 300000;
        TIMER = setTimeout(holen, document.hidden ? Math.max(takt, 60000) : takt);
      });
    }
    setInterval(function () {
      var s = box.querySelector("[data-lv-alter]"); if (!s || !LETZTE) return;
      var sek = Math.round((Date.now() - LETZTE) / 1000);
      s.textContent = sek < 10 ? "gerade eben" : "vor " + (sek < 60 ? sek + " s" : Math.round(sek / 60) + " min");
    }, 5000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - LETZTE > 20000) holen(); });
    holen();
  }
  // Verwaltung -> Termine: Kasten "Live-Turnier"
  function liveVerwaltung(ziel) {
    if (!ziel) return;
    ziel.innerHTML = '<div class="kt-karte lv-admin"><h3 style="margin-top:0">Live-Turnier</h3><p class="kt-klein links">Lädt …</p></div>';
    api("m_live", { aktion: "zeigen" }).then(function (x) {
      var k = x.ok ? x.live : null, heute = new Date().toISOString().slice(0, 10);
      var kasten = ziel.querySelector(".lv-admin");
      if (!x.ok) { kasten.innerHTML = '<h3 style="margin-top:0">Live-Turnier</h3><p class="kt-klein links">' + esc(x.fehler === "Unbekannte Anfrage" ? "Das Apps Script kennt das Live-Turnier noch nicht – einmal „Alles aktualisieren“." : x.fehler || "Nicht geladen") + "</p>"; return; }
      kasten.innerHTML = '<h3 style="margin-top:0">Live-Turnier' + (k ? ' <span class="lv-chip an"><span class="live-punkt"></span>läuft</span>' : "") + "</h3>" +
        (k ? '<p style="margin:.2rem 0 .8rem"><b>' + esc(k.name) + '</b> <span class="kt-grau">· bis ' + esc(k.bis) + " · " + (k.art === "wochen" ? "über Wochen" : "ein Abend") + '</span> · <a href="' + PFAD + 'live.html">Live-Seite ansehen</a></p>' : "") +
        '<div class="tm-raster"><label class="tm-breit">chess-results-Link<input class="nl-feld" data-lv-f="url" placeholder="https://chess-results.com/tnr1234567.aspx…" value="' + (k ? "https://chess-results.com/tnr" + esc(k.tnr) + ".aspx" : "") + '"></label>' +
        '<label>Name im Reiter (optional)<input class="nl-feld" data-lv-f="kurz" maxlength="24" placeholder="z. B. Weihnachtsblitz"></label>' +
        '<label>Art<select class="nl-feld" data-lv-f="art"><option value="abend"' + (!k || k.art !== "wochen" ? " selected" : "") + '>ein Abend (Reiter leuchtet)</option><option value="wochen"' + (k && k.art === "wochen" ? " selected" : "") + ">über Wochen, z. B. Vereinspokal (Reiter dezent)</option></select></label>" +
        '<label>sichtbar bis<input class="nl-feld" type="date" data-lv-f="bis" value="' + esc(k ? k.bis : heute) + '"></label>' +
        '<label>Aktualisieren<select class="nl-feld" data-lv-f="takt">' + [[30, "alle 30 Sekunden"], [60, "jede Minute"], [300, "alle 5 Minuten"], [3600, "jede Stunde"], [86400, "1× am Tag"]].map(function (o) {
          var an = k ? +k.takt === o[0] || (!k.takt && o[0] === (k.art === "wochen" ? 86400 : 30)) : o[0] === 30;
          return '<option value="' + o[0] + '"' + (an ? " selected" : "") + ">" + o[1] + "</option>";
        }).join("") + "</select></label></div>" +
        '<div class="kt-zeile"><button type="button" class="kt-btn gruen" data-lv-a="setzen">' + (k ? "Ändern" : "Live schalten") + "</button>" +
        (k ? '<button type="button" class="kt-btn rot" data-lv-a="beenden">Beenden</button>' : "") + "</div>" +
        '<p class="kt-klein links">Der Reiter „LIVE“ erscheint in ein, zwei Minuten oben in der Navigation und verschwindet nach dem „sichtbar bis“-Tag von selbst.</p>';
      kasten.querySelector('[data-lv-f="art"]').addEventListener("change", function () {
        kasten.querySelector('[data-lv-f="takt"]').value = this.value === "wochen" ? "86400" : "30";
      });
      [].forEach.call(kasten.querySelectorAll("[data-lv-a]"), function (b) {
        b.addEventListener("click", function () {
          var a = b.getAttribute("data-lv-a"), w = function (n) { return kasten.querySelector('[data-lv-f="' + n + '"]').value.trim(); };
          if (a === "beenden" && !confirm("Live-Turnier beenden? Der Reiter verschwindet.")) return;
          b.disabled = true;
          api("m_live", a === "beenden" ? { aktion: "beenden" } : { aktion: "setzen", url: w("url"), kurz: w("kurz"), art: w("art"), bis: w("bis"), takt: +w("takt") }).then(function (r) {
            b.disabled = false; meldung(document.getElementById("kt-seite") || ziel, r.ok ? r.meldung : r.fehler, r.ok ? "gut" : "schlecht");
            if (r.ok) liveVerwaltung(ziel);
          });
        });
      });
    });
  }

  // Termine-Tabelle: Kopfzeile klebt direkt unter dem (selbst klebenden) Seitenkopf
  (function () {
    var t = document.getElementById("termine-druck"), kopf = document.querySelector("header.kopf");
    if (!t || !kopf) return;
    function setzen() { document.documentElement.style.setProperty("--tab-top", Math.max(0, Math.round(kopf.getBoundingClientRect().bottom) - 1) + "px"); }
    setzen();
    window.addEventListener("scroll", setzen, { passive: true });
    window.addEventListener("resize", setzen);
  })();
  // Vereinsunterlagen: Formulare, die im Browser ein PDF erzeugen (pdf-lib). Nichts wird gespeichert oder verschickt.
  // Leere Felder werden als Schreiblinie gedruckt – man kann online ausfüllen oder leer drucken und von Hand schreiben.
  var FO_VEREIN = "Schachgemeinschaft Aschheim / Feldkirchen / Kirchheim e.V.";
  var FO_ANSCHRIFT = "Am Gangsteig 19, 85551 Kirchheim · vorstand@sg-afk.de";
  var FO_FORMULARE = [
    { id: "antrag", titel: "Mitgliedsantrag", text: "Aufnahme in den Verein – mit SEPA-Lastschrift und Foto-Einwilligung.",
      felder: [
        { k: "art", t: "Mitgliedschaft", typ: "radio", optionen: ["Aktives Mitglied", "Passives Mitglied"] },
        { k: "foerder", t: "Zusätzlich Fördermitglied (monatlicher Betrag)", typ: "text", platz: "z. B. 5 €" },
        { k: "nachname", t: "Name" }, { k: "vorname", t: "Vorname" },
        { k: "strasse", t: "Straße, Hausnr.", breit: 1 }, { k: "plz", t: "PLZ" }, { k: "ort", t: "Ort" },
        { k: "geb", t: "Geburtstag", platz: "TT.MM.JJJJ" }, { k: "geburtsort", t: "Geburtsort" },
        { k: "staat", t: "Staatsangehörigkeit" }, { k: "tel", t: "Telefon" }, { k: "mail", t: "E-Mail", breit: 1 },
        { k: "inhaber", t: "Kontoinhaber", breit: 1 }, { k: "iban", t: "IBAN", breit: 1 }, { k: "bic", t: "BIC" },
        { k: "fotos", t: "Fotos auf der Website und in Berichten", typ: "radio", optionen: ["Ja, einverstanden", "Nein, bitte keine Fotos"] },
        { k: "ortdatum", t: "Ort, Datum" }
      ],
      pdf: function (d) {
        return [
          { art: "text", txt: "Ich beantrage die Mitgliedschaft in der " + FO_VEREIN + " und erkenne die Satzung an." },
          { art: "kaestchen", items: [["Aktives Mitglied", d.art === "Aktives Mitglied"], ["Passives Mitglied", d.art === "Passives Mitglied"],
            ["Zusätzlich Fördermitglied, monatlich: " + (d.foerder || "________"), !!d.foerder]] },
          { art: "felder", paare: [["Name", d.nachname], ["Vorname", d.vorname], ["Straße, Hausnr.", d.strasse, 1], ["PLZ", d.plz], ["Ort", d.ort],
            ["Geburtstag", d.geb], ["Geburtsort", d.geburtsort], ["Staatsangeh.", d.staat], ["Telefon", d.tel], ["E-Mail", d.mail, 1]] },
          { art: "text", txt: "Bankverbindung: Die Einzugsermächtigung durch Lastschrift für die Mitgliedsbeiträge wird für folgendes Konto widerruflich erteilt:", fett: "Bankverbindung:" },
          { art: "felder", paare: [["Kontoinhaber", d.inhaber, 1], ["IBAN", d.iban, 1], ["BIC", d.bic]] },
          { art: "text", klein: 1, fett: "Fotos:", txt: "Fotos: Bei Turnieren und Vereinsabenden entstehen Fotos. Ich bin damit einverstanden, dass Fotos, auf denen ich (bei Minderjährigen: mein Kind) zu sehen bin, auf der Vereinswebsite und in Berichten des Vereins veröffentlicht werden. Die Einwilligung ist freiwillig und kann jederzeit formlos widerrufen werden." },
          { art: "kaestchen", items: [["Ja, einverstanden", d.fotos === "Ja, einverstanden"], ["Nein, bitte keine Fotos", d.fotos === "Nein, bitte keine Fotos"]] },
          { art: "unterschrift", links: ["Ort, Datum", d.ortdatum], rechts: ["Unterschrift – bei Minderjährigen eines Erziehungsberechtigten, bei abweichendem Konto auch des Kontoinhabers", ""] }
        ];
      } },
    { id: "austritt", titel: "Austrittserklärung", text: "Kündigung der Mitgliedschaft (wirksam zum Ende des Monats, Satzung § 5).",
      felder: [
        { k: "nachname", t: "Name" }, { k: "vorname", t: "Vorname" }, { k: "geb", t: "Geburtstag", platz: "TT.MM.JJJJ" },
        { k: "strasse", t: "Straße, Hausnr.", breit: 1 }, { k: "plzort", t: "PLZ, Ort", breit: 1 },
        { k: "zum", t: "Austritt zum", typ: "radio", optionen: ["Ende des laufenden Monats", "Ende des Monats:"] }, { k: "monat", t: "Monat (falls später)", platz: "z. B. Juni 2027" },
        { k: "grund", t: "Grund (freiwillig)", typ: "textarea", breit: 1 }, { k: "ortdatum", t: "Ort, Datum" }
      ],
      pdf: function (d) {
        var zum = d.zum === "Ende des Monats:" && d.monat ? "zum Ende des Monats " + d.monat : "zum Ende des laufenden Monats";
        return [
          { art: "felder", paare: [["Name", d.nachname], ["Vorname", d.vorname], ["Geburtstag", d.geb], ["", ""], ["Straße, Hausnr.", d.strasse, 1], ["PLZ, Ort", d.plzort, 1]] },
          { art: "text", txt: "Hiermit erkläre ich meinen Austritt aus der " + FO_VEREIN + " " + zum + "." },
          { art: "text", klein: 1, txt: "Der Austritt wird laut Satzung zum Ende des Monats wirksam, in dem er der Vorstandschaft schriftlich angezeigt wurde. Anteilige Beiträge werden nicht zurückerstattet. Ein erteiltes SEPA-Lastschriftmandat endet mit der Mitgliedschaft." },
          d.grund ? { art: "text", txt: "Grund: " + d.grund, fett: "Grund:" } : null,
          { art: "unterschrift", links: ["Ort, Datum", d.ortdatum], rechts: ["Unterschrift – bei Minderjährigen eines Erziehungsberechtigten", ""] },
          { art: "text", klein: 1, txt: "Bitte unterschrieben an die Vorstandschaft geben oder an " + FO_ANSCHRIFT + "." }
        ];
      } },
    { id: "vollmacht", titel: "Stimmenvollmacht", text: "Vertretung bei der Mitgliederversammlung.",
      felder: [
        { k: "gname", t: "Vollmachtgeber: Name" }, { k: "gadr", t: "Vollmachtgeber: Adresse" },
        { k: "bname", t: "Bevollmächtigte/r: Name" }, { k: "badr", t: "Bevollmächtigte/r: Adresse" },
        { k: "mvdatum", t: "Datum der Versammlung" }, { k: "mvort", t: "Ort der Versammlung" }, { k: "ortdatum", t: "Ort, Datum" }
      ],
      pdf: function (d) {
        return [
          { art: "text", txt: "Hiermit bevollmächtige ich" },
          { art: "felder", paare: [["Name", d.gname, 1], ["Adresse", d.gadr, 1]] },
          { art: "text", txt: "die nachfolgend genannte Person, mich bei der Mitgliederversammlung der " + FO_VEREIN + " zu vertreten:" },
          { art: "felder", paare: [["Name", d.bname, 1], ["Adresse", d.badr, 1]] },
          { art: "felder", paare: [["Datum der Versammlung", d.mvdatum], ["Ort", d.mvort]] },
          { art: "text", txt: "Die oder der Bevollmächtigte ist berechtigt, mich vollumfänglich zu vertreten, das Wort zu ergreifen, Anträge zu stellen sowie an Abstimmungen und Wahlen teilzunehmen. Diese Vollmacht gilt ausschließlich für die oben genannte Mitgliederversammlung." },
          { art: "unterschrift", links: ["Ort, Datum", d.ortdatum], rechts: ["Unterschrift Vollmachtgeber/in", ""] },
          { art: "unterschrift", links: ["", ""], rechts: ["Unterschrift Bevollmächtigte/r", ""] }
        ];
      } },
    { id: "auslagen", titel: "Auslagenerstattung", text: "Rechnung an den Verein, z. B. Startgeld, Fahrtkosten, Material.",
      felder: [
        { k: "name", t: "Name" }, { k: "anlass", t: "Anlass", platz: "z. B. OIS 2026" },
        { k: "pos", t: "Positionen", typ: "positionen", breit: 1 },
        { k: "inhaber", t: "Kontoinhaber", breit: 1 }, { k: "iban", t: "IBAN", breit: 1 }, { k: "ortdatum", t: "Ort, Datum" }
      ],
      pdf: function (d) {
        var zeilen = (d.pos || []).filter(function (p) { return p.grund || p.betrag; });
        return [
          { art: "felder", paare: [["Name", d.name], ["Anlass", d.anlass]] },
          { art: "text", txt: "Ich bitte um Erstattung folgender Auslagen, die ich für den Verein vorgestreckt habe (Belege liegen bei):" },
          { art: "tabelle", zeilen: zeilen, leer: zeilen.length ? 0 : 5 },
          { art: "text", txt: "Bitte überweisen an:" },
          { art: "felder", paare: [["Kontoinhaber", d.inhaber, 1], ["IBAN", d.iban, 1]] },
          { art: "unterschrift", links: ["Ort, Datum", d.ortdatum], rechts: ["Unterschrift", ""] },
          { art: "text", klein: 1, txt: "Vom Verein auszufüllen:  sachlich richtig ________   genehmigt (Vorstand) ________   ausgezahlt am ________" }
        ];
      } },
    { id: "fotos", titel: "Foto-Einwilligung", text: "Für bestehende Mitglieder: Fotos auf der Website ja oder nein.",
      felder: [
        { k: "name", t: "Name des Mitglieds", breit: 1 }, { k: "erz", t: "bei Minderjährigen: Name Erziehungsberechtigte/r", breit: 1 },
        { k: "fotos", t: "Fotos", typ: "radio", optionen: ["Ja, einverstanden", "Nein, bitte keine Fotos"] }, { k: "ortdatum", t: "Ort, Datum" }
      ],
      pdf: function (d) {
        return [
          { art: "felder", paare: [["Mitglied", d.name, 1], ["Erziehungsberecht.", d.erz, 1]] },
          { art: "text", txt: "Bei Turnieren, Mannschaftskämpfen und Vereinsabenden entstehen Fotos. Ich bin damit einverstanden, dass Fotos, auf denen ich (bei Minderjährigen: mein Kind) zu sehen bin, auf der Vereinswebsite mein-afk.net und in Berichten des Vereins veröffentlicht werden. Namen werden nur in Verbindung mit Ergebnissen genannt." },
          { art: "kaestchen", items: [["Ja, einverstanden", d.fotos === "Ja, einverstanden"], ["Nein, bitte keine Fotos von mir / meinem Kind", d.fotos === "Nein, bitte keine Fotos"]] },
          { art: "text", klein: 1, txt: "Die Einwilligung ist freiwillig. Sie kann jederzeit formlos (z. B. per Mail an vorstand@sg-afk.de) widerrufen werden; bereits veröffentlichte Fotos werden dann von der Website entfernt." },
          { art: "unterschrift", links: ["Ort, Datum", d.ortdatum], rechts: ["Unterschrift – bei Minderjährigen eines Erziehungsberechtigten", ""] }
        ];
      } },
    { id: "einladung", titel: "Einladung zur Mitgliederversammlung", vorstand: 1, keinLeer: 1, luftig: 1.5,
      text: "Nur für den Vorstand: Datum, Ort und Tagesordnung eintragen, PDF erstellen und verschicken.",
      kopfTitel: function (d) { return "Einladung zur " + (d.art === "außerordentliche" ? "außerordentlichen" : "ordentlichen") + " Mitgliederversammlung"; },
      felder: [
        { k: "art", t: "Art der Versammlung", typ: "radio", optionen: ["ordentliche", "außerordentliche"], wert: "ordentliche" },
        { k: "ortdatum", t: "Ort und Datum des Schreibens", platz: "z. B. Kirchheim, 22.05.2027" },
        { k: "termin", t: "Termin der Versammlung", platz: "z. B. Freitag, 16. Juli 2027, um 18:30 Uhr" },
        { k: "ort", t: "Versammlungsort (eine Zeile pro Zeile im PDF)", typ: "textarea", zeilen: 2,
          wert: "Gymnasium Kirchheim, Heimstettner Str. 3, 85551 Kirchheim\nOberstufengebäude, Räume 081 & 082 (geöffnete Zwischenwand)" },
        { k: "top", t: "Tagesordnung (ein Punkt pro Zeile)", typ: "textarea", zeilen: 9,
          wert: ["Begrüßung durch den 1. Vorsitzenden", "Feststellung der ordnungsgemäßen Einberufung und der Beschlussfähigkeit der Mitgliederversammlung",
            "Bericht der Vorstandsmitglieder", "Bericht des Kassenprüfers", "Aussprache mit dem aktuellen Vorstand", "Neuwahl des Vorstandes",
            "Verschiedenes", "Schlusswort des neu gewählten Vorstandes"].join("\n") },
        { k: "vollmacht", t: "Hinweis auf die Stimmenvollmacht", typ: "radio", optionen: ["mit Hinweis", "ohne Hinweis"], wert: "mit Hinweis" },
        { k: "zusatz", t: "Zusätzlicher Hinweis (freiwillig)", typ: "textarea", platz: "z. B. Anträge bitte bis 1. Juli schriftlich an den Vorstand" },
        { k: "gruss", t: "Unterschrift (Name)", wert: "Andreas Schwarz" }, { k: "amt", t: "Amt", wert: "1. Vorsitzender" },
        { k: "tel", t: "Telefon (freiwillig)", wert: "0179/7533981" }
      ],
      pdf: function (d) {
        var art = d.art === "außerordentliche" ? "außerordentliche" : "ordentliche";
        return [
          { art: "zweispaltig", links: ["Geschäftsanschrift: Am Gangsteig 19, 85551 Kirchheim", (d.amt || "1. Vorsitzender") + ": " + (d.gruss || "") + (d.tel ? " · Tel. " + d.tel : "")], rechts: d.ortdatum || "" },
          { art: "text", txt: "Liebe Schachfreundinnen und Schachfreunde," },
          { art: "text", txt: "unsere diesjährige " + art + " Mitgliederversammlung findet statt am" },
          { art: "kasten", titel: d.termin || "", zeilen: (d.ort || "").split("\n").filter(function (z) { return z.trim(); }) },
          { art: "text", txt: "Die Tagesordnung umfasst folgende Punkte:" },
          { art: "liste", punkte: (d.top || "").split("\n").map(function (z) { return z.trim(); }).filter(Boolean) },
          d.vollmacht !== "ohne Hinweis" ? { art: "hinweis", txt: "Wer nicht teilnehmen kann, darf sich mit einer Stimmenvollmacht vertreten lassen – das Formular gibt es im Mitgliederbereich der Website unter „Vereinsunterlagen“: mein-afk.net/unterlagen.html#vollmacht",
            link: "https://mein-afk.net/unterlagen.html#vollmacht" } : null,
          d.zusatz ? { art: "hinweis", txt: d.zusatz } : null,
          { art: "text", txt: "Mit der Bitte um pünktliches Erscheinen und mit schachfreundlichen Grüßen" },
          { art: "gruss", name: d.gruss || "", amt: d.amt || "" }
        ];
      } }
  ];

  // ---------- Oberfläche ----------
  function seiteUnterlagen(box) {
    if (!token()) return bitteAnmelden(box, "Nur für angemeldete Mitglieder.");
    // Direktlink auf ein Formular, z. B. unterlagen.html#vollmacht
    box.innerHTML = '<p class="kt-klein links">Lädt …</p>';
    ich().then(function (a) {
      FO_VORSTAND = !!(a && a.ich && a.ich.darf && (a.ich.darf.vorstand || a.ich.darf.verwaltung));
      var f = FO_FORMULARE.filter(function (x) { return "#" + x.id === location.hash && (!x.vorstand || FO_VORSTAND); })[0];
      if (f) foFormular(box, f); else foListe(box);
    });
  }
  var FO_VORSTAND = false;
  function foListe(teil) {
    teil.innerHTML = '<div class="fo-raster">' + FO_FORMULARE.filter(function (f) { return !f.vorstand || FO_VORSTAND; }).map(function (f) {
      return '<button type="button" class="kt-karte fo-karte" data-fo="' + f.id + '"><b>' + esc(f.titel) + '</b><span class="kt-klein">' + esc(f.text) + "</span></button>";
    }).join("") + '<a class="kt-karte fo-karte" href="' + PFAD + 'dokumente/partiezettel.pdf" target="_blank"><b>Partiezettel</b><span class="kt-klein">A4 quer, zwei Zettel zum Ausdrucken und Schneiden.</span></a>' +
      '<a class="kt-karte fo-karte" href="' + PFAD + 'dokumente/satzung.pdf" target="_blank"><b>Satzung</b><span class="kt-klein">Fassung vom 11. Juli 2014 (PDF).</span></a></div>' +
      '<p class="kt-klein links">Alle Formulare kann man online ausfüllen oder leer drucken. Was du hier einträgst, bleibt in deinem Browser – es wird nichts gespeichert oder verschickt.</p>';
    [].forEach.call(teil.querySelectorAll("[data-fo]"), function (b) {
      b.addEventListener("click", function () { foFormular(teil, FO_FORMULARE.filter(function (f) { return f.id === b.getAttribute("data-fo"); })[0]); });
    });
  }
  function foFeldHtml(f) {
    var id = "fo-" + f.k, kopf = '<label class="fo-l" for="' + id + '">' + esc(f.t) + "</label>";
    if (f.typ === "radio") return '<div class="fo-f fo-breit"><span class="fo-l">' + esc(f.t) + "</span>" + f.optionen.map(function (o) {
      return '<label class="kt-check fo-r"><input type="radio" name="' + id + '" value="' + esc(o) + '"' + (f.wert === o ? " checked" : "") + '> <span>' + esc(o) + "</span></label>"; }).join("") + "</div>";
    if (f.typ === "textarea") return '<div class="fo-f fo-breit">' + kopf + '<textarea id="' + id + '" rows="' + (f.zeilen || 2) + '" placeholder="' + esc(f.platz || "") + '">' + esc(f.wert || "") + "</textarea></div>";
    if (f.typ === "positionen") return '<div class="fo-f fo-breit"><span class="fo-l">' + esc(f.t) + '</span><div class="fo-pos"></div><button type="button" class="kt-btn leise" data-fo-plus>+ Position</button></div>';
    return '<div class="fo-f' + (f.breit ? " fo-breit" : "") + '">' + kopf + '<input id="' + id + '" type="text" placeholder="' + esc(f.platz || "") + '" value="' + esc(f.wert || "") + '"></div>';
  }
  function foFormular(teil, f) {
    teil.innerHTML = '<button type="button" class="kt-btn leise" data-fo-zurueck>← alle Vereinsunterlagen</button>' +
      '<div class="kt-karte"><h3 class="fo-h">' + esc(f.titel) + '</h3><p class="kt-klein links">' + esc(f.text) + ''+ (f.keinLeer ? "" : " Leer gelassene Felder werden als Linie zum Ausfüllen von Hand gedruckt.") + '</p>' +
      '<div class="fo-form">' + f.felder.map(foFeldHtml).join("") + "</div>" +
      '<div class="kt-zeile"><button type="button" class="kt-btn" data-fo-pdf>PDF erstellen</button>' + (f.keinLeer ? "" : '<button type="button" class="kt-btn leise" data-fo-leer>Leeres Formular</button>') + "</div></div>";
    if (/unterlagen(\.html)?$/.test(location.pathname)) history.replaceState(null, "", "#" + f.id);
    teil.querySelector("[data-fo-zurueck]").addEventListener("click", function () {
      if (/unterlagen(\.html)?$/.test(location.pathname)) history.replaceState(null, "", location.pathname);
      foListe(teil);
    });
    var pos = teil.querySelector(".fo-pos");
    function zeile() {
      var z = document.createElement("div"); z.className = "fo-pz";
      z.innerHTML = '<input type="text" placeholder="Grund, z. B. Startgeld OIS 2026" data-pg><input type="text" placeholder="Betrag €" data-pb inputmode="decimal">';
      pos.appendChild(z);
    }
    if (pos) { zeile(); zeile(); zeile(); teil.querySelector("[data-fo-plus]").addEventListener("click", zeile); }
    function daten(leer) {
      var d = {};
      f.felder.forEach(function (x) {
        if (leer) return;
        if (x.typ === "radio") { var r = teil.querySelector('input[name="fo-' + x.k + '"]:checked'); d[x.k] = r ? r.value : ""; }
        else if (x.typ === "positionen") d[x.k] = [].map.call(teil.querySelectorAll(".fo-pz"), function (z) {
          return { grund: z.querySelector("[data-pg]").value.trim(), betrag: z.querySelector("[data-pb]").value.trim() }; });
        else d[x.k] = (teil.querySelector("#fo-" + x.k).value || "").trim();
      });
      return d;
    }
    function los(leer, knopf) {
      knopf.disabled = true;
      foPdfLib().then(function () { return foPdf(f, daten(leer)); }).then(function (b) {
        knopf.disabled = false; window.open(URL.createObjectURL(new Blob([b], { type: "application/pdf" })), "_blank");
      }, function (e) { knopf.disabled = false; alert("PDF konnte nicht erstellt werden."); });
    }
    teil.querySelector("[data-fo-pdf]").addEventListener("click", function () { los(false, this); });
    if (teil.querySelector("[data-fo-leer]")) teil.querySelector("[data-fo-leer]").addEventListener("click", function () { los(true, this); });
  }
  var FO_LIB = null;
  function foPdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return FO_LIB || (FO_LIB = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = PFAD + "pdf-lib.min.js"; s.onload = ok; s.onerror = function () { FO_LIB = null; no(); };
      document.head.appendChild(s);
    }));
  }

  // ---------- PDF ----------
  function foAnsi(s) { return String(s == null ? "" : s).replace(/[^\x20-\x7E\xA0-\xFF\u20AC\u2013\u2014\u201E\u201C\u201D\u2019\u2026\u2022]/g, "?"); }
  function foPdf(f, d) {
    var P = window.PDFLib, rgb = P.rgb;
    return P.PDFDocument.create().then(function (doc) {
      doc.setTitle(f.titel + " – SG AFK");
      return Promise.all([doc.embedFont(P.StandardFonts.Helvetica), doc.embedFont(P.StandardFonts.HelveticaBold),
        fetch(PFAD + "Logo.png").then(function (r) { return r.ok ? r.arrayBuffer() : null; }).catch(function () { return null; })]).then(function (x) {
        var F = x[0], FB = x[1];
        return (x[2] ? doc.embedPng(x[2]) : Promise.resolve(null)).then(function (logo) {
          var NAVY = rgb(0.11, 0.18, 0.32), BLAU = rgb(0.44, 0.64, 0.86), GRAU = rgb(0.36, 0.39, 0.46), SCHWARZ = rgb(0.1, 0.1, 0.12);
          var W = 595.28, H = 841.89, L = 62, R = W - 62, B = R - L, page = doc.addPage([W, H]), LU = f.luftig || 1, y = H - 56 - (LU > 1 ? 22 : 0);
          function wrap(t, font, size, w) {
            var out = [], z = "";
            String(t).split(/\s+/).forEach(function (wort) { var p = z ? z + " " + wort : wort; if (font.widthOfTextAtSize(p, size) > w && z) { out.push(z); z = wort; } else z = p; });
            if (z) out.push(z); return out;
          }
          function neueSeiteWennNoetig(h) { if (y - h < 70) { page = doc.addPage([W, H]); y = H - 60; } }
          // Kopf
          if (logo) { var s = 62 / logo.height; page.drawImage(logo, { x: R - logo.width * s, y: y - 50, width: logo.width * s, height: 62 }); }
          page.drawText(foAnsi(FO_VEREIN), { x: L, y: y - 8, size: 10.5, font: FB, color: NAVY });
          page.drawText(foAnsi(FO_ANSCHRIFT), { x: L, y: y - 22, size: 8.5, font: F, color: GRAU });
          var kt = foAnsi(f.kopfTitel ? f.kopfTitel(d) : f.titel), ks = 22;
          while (ks > 12 && FB.widthOfTextAtSize(kt, ks) > B - (logo ? 80 : 0)) ks -= 0.5;
          page.drawText(kt, { x: L, y: y - 52, size: ks, font: FB, color: NAVY });
          y -= 64; page.drawRectangle({ x: L, y: y, width: B, height: 2.2, color: BLAU }); y -= 22 * LU;
          (f.pdf(d) || []).forEach(function (bl) {
            if (!bl) return;
            if (bl.art === "text") {
              var size = bl.klein ? 8.8 : LU > 1 ? 11 : 10.5, zeilen = wrap(foAnsi(bl.txt), F, size, B);
              neueSeiteWennNoetig(zeilen.length * size * 1.45);
              zeilen.forEach(function (z, i) {
                if (i === 0 && bl.fett && z.indexOf(foAnsi(bl.fett)) === 0) {
                  page.drawText(foAnsi(bl.fett), { x: L, y: y, size: size, font: FB, color: SCHWARZ });
                  page.drawText(z.slice(foAnsi(bl.fett).length), { x: L + FB.widthOfTextAtSize(foAnsi(bl.fett), size), y: y, size: size, font: F, color: SCHWARZ });
                } else page.drawText(z, { x: L, y: y, size: size, font: F, color: bl.klein ? GRAU : SCHWARZ });
                y -= size * 1.45;
              });
              y -= 8 * LU;
            } else if (bl.art === "felder") {
              var sp = (B - 18) / 2, lw = 82, col = 0;
              bl.paare.forEach(function (p) {
                var breit = !!p[2]; if (breit && col === 1) { col = 0; y -= 25; }
                neueSeiteWennNoetig(25);
                var x0 = L + col * (sp + 18), w = breit ? B : sp;
                if (p[0]) {
                  page.drawText(foAnsi(p[0]) + ":", { x: x0, y: y, size: 9.5, font: F, color: GRAU });
                  page.drawLine({ start: { x: x0 + lw, y: y - 3 }, end: { x: x0 + w, y: y - 3 }, thickness: 0.6, color: SCHWARZ });
                  if (p[1]) page.drawText(foAnsi(p[1]), { x: x0 + lw + 4, y: y, size: 10.5, font: F, color: SCHWARZ });
                }
                if (breit || col === 1) { col = 0; y -= 25; } else col = 1;
              });
              if (col === 1) y -= 25;
              y -= 6;
            } else if (bl.art === "kaestchen") {
              neueSeiteWennNoetig(22 * Math.ceil(bl.items.length / 2));
              bl.items.forEach(function (it, i) {
                var x0 = L + (i % 2) * (B / 2 + 9);
                page.drawRectangle({ x: x0, y: y - 2, width: 9.5, height: 9.5, borderColor: SCHWARZ, borderWidth: 0.7 });
                if (it[1]) page.drawText("X", { x: x0 + 1.8, y: y - 0.3, size: 9, font: FB, color: SCHWARZ });
                page.drawText(foAnsi(it[0]), { x: x0 + 15, y: y, size: 10, font: F, color: SCHWARZ });
                if (i % 2 === 1 || i === bl.items.length - 1) y -= 20;
              });
              y -= 6;
            } else if (bl.art === "tabelle") {
              var zh = 20, n = bl.zeilen.length + bl.leer, summe = 0;
              neueSeiteWennNoetig(zh * (n + 2));
              page.drawRectangle({ x: L, y: y - 6, width: B, height: zh, color: rgb(0.93, 0.95, 0.98) });
              page.drawText("Grund / Beschreibung", { x: L + 6, y: y, size: 9.5, font: FB, color: NAVY });
              page.drawText("Betrag", { x: R - 70, y: y, size: 9.5, font: FB, color: NAVY });
              y -= zh;
              for (var i = 0; i < n; i++) {
                var z = bl.zeilen[i];
                if (z) {
                  page.drawText(foAnsi(z.grund), { x: L + 6, y: y, size: 10.5, font: F, color: SCHWARZ });
                  var b = parseFloat(String(z.betrag).replace(/[^\d,.-]/g, "").replace(",", "."));
                  if (!isNaN(b)) { summe += b; var bt = b.toFixed(2).replace(".", ",") + " €"; page.drawText(foAnsi(bt), { x: R - 6 - F.widthOfTextAtSize(foAnsi(bt), 10.5), y: y, size: 10.5, font: F, color: SCHWARZ }); }
                }
                page.drawLine({ start: { x: L, y: y - 6 }, end: { x: R, y: y - 6 }, thickness: 0.4, color: GRAU });
                y -= zh;
              }
              var st = bl.zeilen.length ? summe.toFixed(2).replace(".", ",") + " €" : "";
              page.drawText("Summe", { x: R - 140, y: y, size: 10.5, font: FB, color: SCHWARZ });
              if (st) page.drawText(foAnsi(st), { x: R - 6 - FB.widthOfTextAtSize(foAnsi(st), 10.5), y: y, size: 10.5, font: FB, color: SCHWARZ });
              page.drawLine({ start: { x: R - 80, y: y - 4 }, end: { x: R, y: y - 4 }, thickness: 0.8, color: SCHWARZ });
              y -= 30;
            } else if (bl.art === "zweispaltig") {
              bl.links.forEach(function (z, i) { page.drawText(foAnsi(z), { x: L, y: y - i * 12, size: 8.8, font: F, color: GRAU }); });
              if (bl.rechts) page.drawText(foAnsi(bl.rechts), { x: R - F.widthOfTextAtSize(foAnsi(bl.rechts), 10.5), y: y, size: 10.5, font: F, color: SCHWARZ });
              y -= bl.links.length * 12 + 22 * LU * LU;
            } else if (bl.art === "kasten") {
              var kh = (30 + bl.zeilen.length * 14) * (LU > 1 ? 1.2 : 1);
              neueSeiteWennNoetig(kh + 10);
              page.drawRectangle({ x: L, y: y - kh + 14, width: B, height: kh, color: rgb(0.89, 0.93, 0.98) });
              var tt = foAnsi(bl.titel);
              page.drawText(tt, { x: L + B / 2 - FB.widthOfTextAtSize(tt, 13) / 2, y: y - 6 - (LU > 1 ? 4 : 0), size: 13, font: FB, color: NAVY });
              bl.zeilen.forEach(function (z, i) { z = foAnsi(z); page.drawText(z, { x: L + B / 2 - F.widthOfTextAtSize(z, 10.5) / 2, y: y - 24 - (LU > 1 ? 7 : 0) - i * 14, size: 10.5, font: F, color: SCHWARZ }); });
              y -= kh + 10 * LU;
            } else if (bl.art === "liste") {
              bl.punkte.forEach(function (pkt, i) {
                var zl = wrap(foAnsi(pkt), F, 10.5, B - 30);
                neueSeiteWennNoetig(zl.length * 14);
                page.drawText((i + 1) + ".", { x: L + 8, y: y, size: 10.5, font: F, color: SCHWARZ });
                zl.forEach(function (z, j) { page.drawText(z, { x: L + 26, y: y - j * 14, size: 10.5, font: F, color: SCHWARZ }); });
                y -= zl.length * 14 + 3 * LU * LU;
              });
              y -= 8 * LU;
            } else if (bl.art === "hinweis") {
              var hz = wrap(foAnsi(bl.txt), F, 9.8, B - 14), hh = hz.length * 13.5;
              neueSeiteWennNoetig(hh + 8);
              page.drawRectangle({ x: L, y: y - hh + 10, width: 2, height: hh + 2, color: BLAU });
              hz.forEach(function (z, j) { page.drawText(z, { x: L + 12, y: y - j * 13.5, size: 9.8, font: F, color: SCHWARZ }); });
              if (bl.link) page.node.addAnnot(doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [L, y - hh + 8, R, y + 12], Border: [0, 0, 0],
                A: { Type: "Action", S: "URI", URI: P.PDFString.of(bl.link) } })));
              y -= hh + 10 * LU;
            } else if (bl.art === "gruss") {
              neueSeiteWennNoetig(50); y -= 16 * LU * LU;
              page.drawText(foAnsi(bl.name), { x: L, y: y, size: 10.5, font: F, color: SCHWARZ });
              page.drawText(foAnsi(bl.amt), { x: L, y: y - 13, size: 9, font: F, color: GRAU });
              y -= 30;
            } else if (bl.art === "unterschrift") {
              neueSeiteWennNoetig(70); y -= 34;
              [[bl.links, L], [bl.rechts, L + B / 2 + 9]].forEach(function (e) {
                if (!e[0][0]) return;
                var w = B / 2 - 9;
                if (e[0][1]) page.drawText(foAnsi(e[0][1]), { x: e[1] + 2, y: y + 4, size: 10.5, font: F, color: SCHWARZ });
                page.drawLine({ start: { x: e[1], y: y }, end: { x: e[1] + w, y: y }, thickness: 0.6, color: SCHWARZ });
                wrap(foAnsi(e[0][0]), F, 8, w).forEach(function (z, i) { page.drawText(z, { x: e[1], y: y - 11 - i * 10, size: 8, font: F, color: GRAU }); });
              });
              y -= 40;
            }
          });
          var fuss = "Eingetragen im Vereinsregister München unter VR 205610 · Sitz Aschheim · mein-afk.net";
          doc.getPages().forEach(function (pg) { pg.drawText(foAnsi(fuss), { x: W / 2 - F.widthOfTextAtSize(foAnsi(fuss), 7.5) / 2, y: 34, size: 7.5, font: F, color: GRAU }); });
          return doc.save();
        });
      });
    });
  }

  // ---------- Start ----------
  liveReiter();
  ich().then(function (a) {
    knopfZeigen(a);
    var seite = document.getElementById("kt-seite");
    if (seite) {
      var art = seite.getAttribute("data-seite");
      if (art === "profil") seiteProfil(seite);
      if (art === "verwaltung") seiteVerwaltung(seite);
      if (art === "listen") seiteListen(seite);
      if (art === "umfrage") seiteUmfrage(seite);
      if (art === "mitmachen") seiteMitmachen(seite);
      if (art === "mail") seiteMail(seite);
      if (art === "live") seiteLive(seite, a);
      if (art === "vorstand") seiteVorstand(seite, a);
      if (art === "unterlagen") seiteUnterlagen(seite);
    }
    spielerseite(a);
    startseite(a);
    listenHinweis(a);
    mitmachenReiter(a);
    // Andere Skripte (z. B. "Ich will hin") können die Anmeldung nutzen
    document.dispatchEvent(new CustomEvent("afk-konto", { detail: a }));
  });
  window.AFK_KONTO = { token: token, ich: ich, fenster: fenster, api: api };
})();
