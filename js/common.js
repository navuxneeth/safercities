/* Shared helpers for every page: report types, translations, and the Supabase REST calls.
   No framework and no Supabase SDK, to keep the download small on slow networks. */
(function () {
  "use strict";

  var cfg = window.SC_CONFIG || {};

  // ---------- Report types ----------
  // Icons are simple strokes. Each type also has a text label, so colour is never the only cue.
  var ICONS = {
    streetlight: '<path d="M8 22V7a4 4 0 0 1 4-4h3"/><path d="M14 3h6l-1.5 4h-3z"/><path d="M5 22h6"/><path d="M17 9.5l1 1.5M15.5 10l.2 1.8"/>',
    footpath: '<path d="M7 3.5c1.6 0 2.6 1.8 2.6 4.1S8.6 12 7 12s-2.6-2-2.6-4.4S5.4 3.5 7 3.5z"/><path d="M17 9.5c1.6 0 2.6 1.8 2.6 4.1S18.6 18 17 18s-2.6-2-2.6-4.4 1-4.1 2.6-4.1z"/><path d="M5 15.5h4M15 21.5h4"/>',
    bus_stop: '<rect x="4" y="2.5" width="13" height="9" rx="2"/><path d="M10.5 11.5V22"/><path d="M7.5 6h6M7.5 8.5h4"/><path d="M14 22h6M19 17v5"/>',
    toilet: '<circle cx="12" cy="5" r="2.2"/><path d="M9.6 9h4.8l2.4 7h-2.3v6h-5v-6H7.2z"/>',
    crossing: '<path d="M3 5h18M3 19h18"/><path d="M5.5 8v8M9.8 8v8M14.2 8v8M18.5 8v8"/>',
    garbage: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1.2 14h9.6L18 7"/><path d="M10 11v6M14 11v6"/>',
    other: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v6"/><path d="M12 16.5v.2"/>',
  };

  var TYPES = [
    { id: "streetlight", label: "Broken or dark streetlight", short: "Streetlight", color: "#a14a08" },
    { id: "footpath", label: "Missing or broken footpath", short: "Footpath", color: "#6d28d9" },
    { id: "bus_stop", label: "Dark or unsafe bus stop", short: "Bus stop", color: "#0369a1" },
    { id: "toilet", label: "No usable public toilet", short: "Toilet", color: "#0f766e" },
    { id: "crossing", label: "Unsafe road crossing", short: "Crossing", color: "#b4123a" },
    { id: "garbage", label: "Garbage dumped", short: "Garbage", color: "#4d7c0f" },
    { id: "other", label: "Something else", short: "Other", color: "#475569" },
  ];
  var TYPE_BY_ID = {};
  TYPES.forEach(function (t) { TYPE_BY_ID[t.id] = t; });

  function icon(id, cls) {
    return '<svg class="' + (cls || "type-icon") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[id] || ICONS.other) + "</svg>";
  }

  // ---------- Translations ----------
  // English text lives in the HTML. Other languages load from /i18n/<lang>.json and replace [data-i18n] text.
  // To add Marathi: copy i18n/en.json to i18n/mr.json, translate the values, add "mr" to AVAILABLE.
  var AVAILABLE = ["en"];
  var dict = {};
  function pickLang() {
    var q = new URLSearchParams(location.search).get("lang");
    var saved = null;
    try { saved = localStorage.getItem("sc-lang"); } catch (e) { /* storage blocked */ }
    var lang = q || saved || "en";
    return AVAILABLE.indexOf(lang) >= 0 ? lang : "en";
  }
  function t(key, fallback) { return dict[key] || fallback; }
  function applyTranslations() {
    var lang = pickLang();
    document.documentElement.lang = lang === "en" ? "en-IN" : lang;
    if (lang === "en") return Promise.resolve();
    return fetch("/i18n/" + lang + ".json").then(function (r) { return r.json(); }).then(function (d) {
      dict = d;
      document.querySelectorAll("[data-i18n]").forEach(function (el) {
        var v = d[el.getAttribute("data-i18n")];
        if (v) el.textContent = v;
      });
    }).catch(function () { /* stay in English */ });
  }

  // ---------- Supabase over plain REST ----------
  var ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  function headers(extra) {
    var h = { apikey: cfg.supabaseAnonKey, Authorization: "Bearer " + cfg.supabaseAnonKey };
    for (var k in extra || {}) h[k] = extra[k];
    return h;
  }
  function errorFrom(res) {
    return res.text().then(function (txt) {
      var msg = txt;
      try { msg = JSON.parse(txt).message || txt; } catch (e) { /* not JSON */ }
      throw new Error(msg || ("Request failed (" + res.status + ")"));
    });
  }

  var reportsPromise = null;
  function listReports() {
    if (!ready) return Promise.resolve([]);
    if (!reportsPromise) {
      reportsPromise = fetch(cfg.supabaseUrl + "/rest/v1/public_reports?select=id,created_at,type,note,lat,lng,photo_path,status&order=created_at.desc&limit=5000", { headers: headers() })
        .then(function (r) { return r.ok ? r.json() : errorFrom(r); });
    }
    return reportsPromise;
  }

  function uploadPhoto(blob, path) {
    return fetch(cfg.supabaseUrl + "/storage/v1/object/" + cfg.photoBucket + "/" + path, {
      method: "POST",
      headers: headers({ "Content-Type": "image/jpeg", "x-upsert": "false" }),
      body: blob,
    }).then(function (r) { return r.ok ? path : errorFrom(r); });
  }

  function insertReport(row) {
    return fetch(cfg.supabaseUrl + "/rest/v1/reports", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify(row),
    }).then(function (r) { return r.ok ? true : errorFrom(r); });
  }

  function photoUrl(path) {
    return path ? cfg.supabaseUrl + "/storage/v1/object/public/" + cfg.photoBucket + "/" + path : null;
  }

  // ---------- Public data files ----------
  var cache = {};
  function getJSON(url) {
    if (!cache[url]) cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); });
    return cache[url];
  }

  // ---------- Ward lookup (point in polygon) ----------
  function inRing(x, y, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function wardFor(wards, lat, lng) {
    for (var f = 0; f < wards.features.length; f++) {
      var g = wards.features[f].geometry;
      var polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (var p = 0; p < polys.length; p++) {
        if (inRing(lng, lat, polys[p][0])) {
          var hole = false;
          for (var h = 1; h < polys[p].length; h++) if (inRing(lng, lat, polys[p][h])) hole = true;
          if (!hole) return wards.features[f].properties;
        }
      }
    }
    return null;
  }

  // ---------- Small formatting helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
    catch (e) { return iso; }
  }
  function num(n) { return Number(n).toLocaleString("en-IN"); }

  window.SC = {
    TYPES: TYPES, TYPE_BY_ID: TYPE_BY_ID, icon: icon, t: t,
    ready: ready, listReports: listReports, uploadPhoto: uploadPhoto, insertReport: insertReport, photoUrl: photoUrl,
    getJSON: getJSON, wardFor: wardFor, esc: esc, fmtDate: fmtDate, num: num,
    PUNE_CENTER: [18.5204, 73.8567],
    BOUNDS: { latMin: 18.35, latMax: 18.7, lngMin: 73.65, lngMax: 74.1 },
  };

  applyTranslations();
})();
