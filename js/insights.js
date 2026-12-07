(function () {
  "use strict";
  var esc = SC.esc;
  var $ = function (id) { return document.getElementById(id); };

  function bars(el, items, opts) {
    opts = opts || {};
    if (!items.length) { el.innerHTML = '<p class="muted">' + esc(opts.empty || "Nothing to show yet.") + "</p>"; return; }
    var max = Math.max.apply(null, items.map(function (i) { return i.value; })) || 1;
    el.innerHTML = items.map(function (i) {
      var pct = Math.max(2, Math.round((i.value / max) * 100));
      return '<div class="bar"><span>' + esc(i.label) + '</span><span class="track" aria-hidden="true"><span class="fill" style="width:' + pct + "%" + (i.color ? ";background:" + i.color : "") + '"></span></span><span class="val">' + esc(i.display != null ? i.display : SC.num(i.value)) + "</span></div>";
    }).join("");
  }

  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    }).join("\n");
  }
  function download(name, text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  Promise.all([SC.getJSON("/data/public/wards-2012.geojson"), SC.listReports().catch(function () { return null; })]).then(function (res) {
    var wards = res[0], reports = res[1] || [];
    var failed = res[1] === null;
    var W = wards.features.map(function (f) { var p = Object.assign({}, f.properties); p.reports = 0; return p; });
    var byNum = {};
    W.forEach(function (w) { byNum[w.ward] = w; });

    reports.forEach(function (r) {
      var w = SC.wardFor(wards, r.lat, r.lng);
      r._ward = w ? w.ward : null;
      if (w) byNum[w.ward].reports++;
    });

    // ---------- Most requested fixes ----------
    var noReports = !SC.ready ? "Reporting is not switched on yet, so there are no citizen reports to group."
      : failed ? "Could not load reports right now. Please try again later."
      : "No reports yet. Once people report, the biggest problems will show up here.";
    var cells = {};
    reports.filter(function (r) { return r.status !== "fixed"; }).forEach(function (r) {
      var key = r.type + ":" + Math.round(r.lat / 0.0014) + ":" + Math.round(r.lng / 0.0014);
      var c = cells[key] || (cells[key] = { type: r.type, n: 0, lat: 0, lng: 0, ward: r._ward, latest: r.created_at });
      c.n++; c.lat += r.lat; c.lng += r.lng;
      if (r.created_at > c.latest) c.latest = r.created_at;
    });
    var fixes = Object.keys(cells).map(function (k) { var c = cells[k]; c.lat /= c.n; c.lng /= c.n; return c; })
      .sort(function (a, b) { return b.n - a.n || (b.latest > a.latest ? 1 : -1); }).slice(0, 12);
    if (!fixes.length) $("fixes").innerHTML = '<p class="note calm">' + esc(noReports) + "</p>";
    else $("fixes").innerHTML = '<ol class="fix-list">' + fixes.map(function (c) {
      var t = SC.TYPE_BY_ID[c.type] || SC.TYPE_BY_ID.other;
      var w = c.ward ? byNum[c.ward] : null;
      return '<li><span class="n" aria-label="' + c.n + ' reports">' + c.n + "</span><strong>" + esc(t.label) + "</strong>" +
        '<span class="small muted">' + (w ? "Ward " + w.ward + ", " + esc(w.name) : "Outside the mapped wards") +
        ". Latest " + esc(SC.fmtDate(c.latest)) + '. <a href="/map?lat=' + c.lat.toFixed(5) + "&lng=" + c.lng.toFixed(5) + '&z=17">See on map</a></span></li>';
    }).join("") + "</ol>";

    // ---------- Reports by type and ward ----------
    var typeCount = {};
    reports.forEach(function (r) { typeCount[r.type] = (typeCount[r.type] || 0) + 1; });
    bars($("by-type"), SC.TYPES.filter(function (t) { return typeCount[t.id]; }).map(function (t) {
      return { label: t.label, value: typeCount[t.id], color: t.color };
    }).sort(function (a, b) { return b.value - a.value; }), { empty: noReports });
    bars($("by-ward"), W.filter(function (w) { return w.reports; }).sort(function (a, b) { return b.reports - a.reports; }).slice(0, 10)
      .map(function (w) { return { label: w.ward + ". " + w.name, value: w.reports }; }), { empty: noReports });

    // ---------- City data patterns ----------
    bars($("low-footpath"), W.filter(function (w) { return w.pct_usable_footpath != null; })
      .sort(function (a, b) { return a.pct_usable_footpath - b.pct_usable_footpath; }).slice(0, 10)
      .map(function (w) { return { label: w.ward + ". " + w.name, value: w.pct_usable_footpath, display: w.pct_usable_footpath + "%", color: "#a14a08" }; }));
    bars($("stops-per-toilet"), W.filter(function (w) { return w.bus_stops >= 10; })
      .map(function (w) { return { w: w, v: w.bus_stops / Math.max(1, w.toilets) }; })
      .sort(function (a, b) { return b.v - a.v; }).slice(0, 10)
      .map(function (x) {
        return { label: x.w.ward + ". " + x.w.name, value: x.v, display: x.w.toilets ? Math.round(x.v) + " : 1" : x.w.bus_stops + " : 0", color: "#0369a1" };
      }));

    // ---------- Ward table ----------
    var cols = [
      { k: "ward", h: "Ward", num: true },
      { k: "name", h: "Name" },
      { k: "area", h: "Ward office area" },
      { k: "pct_usable_footpath", h: "Usable footpaths %", num: true },
      { k: "toilets", h: "Toilets", num: true },
      { k: "bus_stops", h: "Bus stops", num: true },
      { k: "signals", h: "Signals", num: true },
      { k: "reports", h: "Reports", num: true },
    ];
    var sortKey = "pct_usable_footpath", asc = true;
    var head = document.querySelector("#ward-table thead tr");
    head.innerHTML = cols.map(function (c) {
      return '<th scope="col" class="' + (c.num ? "num" : "") + '" aria-sort="none"><button type="button" data-k="' + c.k + '">' + esc(c.h) + "</button></th>";
    }).join("");
    function render() {
      var rows = W.slice().sort(function (a, b) {
        var x = a[sortKey], y = b[sortKey];
        if (x == null) return 1; if (y == null) return -1;
        var r = typeof x === "string" ? x.localeCompare(y) : x - y;
        return asc ? r : -r;
      });
      document.querySelector("#ward-table tbody").innerHTML = rows.map(function (w) {
        return "<tr>" + cols.map(function (c) {
          var v = w[c.k];
          return "<td" + (c.num ? ' class="num"' : "") + ">" + esc(v == null ? "no data" : v) + "</td>";
        }).join("") + "</tr>";
      }).join("");
      head.querySelectorAll("th").forEach(function (th) {
        var k = th.querySelector("button").getAttribute("data-k");
        th.setAttribute("aria-sort", k === sortKey ? (asc ? "ascending" : "descending") : "none");
      });
    }
    head.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var k = b.getAttribute("data-k");
      if (k === sortKey) asc = !asc; else { sortKey = k; asc = k === "name" || k === "area" || k === "ward" || k === "pct_usable_footpath"; }
      render();
    });
    render();

    $("dl-wards").addEventListener("click", function () {
      download("safercities-pune-wards.csv", csv([cols.map(function (c) { return c.h; })].concat(W.map(function (w) { return cols.map(function (c) { return w[c.k]; }); }))));
    });
    $("dl-reports").addEventListener("click", function () {
      if (!reports.length) { alert("There are no reports to download yet."); return; }
      download("safercities-pune-reports.csv", csv([["id", "created_at", "type", "note", "lat", "lng", "ward_2012", "status", "photo_url"]].concat(reports.map(function (r) {
        return [r.id, r.created_at, r.type, r.note, r.lat, r.lng, r._ward, r.status, SC.photoUrl(r.photo_path)];
      }))));
    });
  }).catch(function () {
    $("fixes").innerHTML = '<p class="note">Could not load the data. Please check your connection and reload.</p>';
  });
})();
