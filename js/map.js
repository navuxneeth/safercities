(function () {
  "use strict";
  var esc = SC.esc;
  var q = new URLSearchParams(location.search);
  var lat = parseFloat(q.get("lat")), lng = parseFloat(q.get("lng")), z = parseInt(q.get("z"), 10);
  var start = isFinite(lat) && isFinite(lng) ? [lat, lng] : SC.PUNE_CENTER;

  var map = L.map("map", { preferCanvas: true }).setView(start, isFinite(z) ? z : 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Wards: DataMeet (CC BY-SA)',
  }).addTo(map);
  if (isFinite(lat)) L.circle(start, { radius: 30, color: "#1d4ed8", weight: 2, fill: false }).addTo(map);

  function checkbox(container, opts) {
    var label = document.createElement("label");
    label.className = "layer" + (opts.disabled ? " soon" : "");
    label.innerHTML = '<input type="checkbox"' + (opts.checked ? " checked" : "") + (opts.disabled ? " disabled" : "") + ">" +
      '<span class="swatch' + (opts.square ? " square" : "") + '" style="background:' + opts.color + '"></span>' +
      "<span>" + esc(opts.label) + '</span><span class="count">' + esc(opts.count == null ? "" : opts.count) + "</span>";
    container.appendChild(label);
    var input = label.querySelector("input");
    if (opts.onChange) input.addEventListener("change", function () { opts.onChange(input.checked); });
    return label;
  }

  // ---------- Wards ----------
  var wardScale = ["#e8f3f0", "#b9dcd5", "#7fbfb3", "#3f9a8c", "#0b6e66"];
  function wardColor(pct) {
    if (pct == null || isNaN(pct)) return "#cccccc";
    return wardScale[Math.min(4, Math.floor(pct / 20))];
  }
  var wardsData = null, wardLayer = null, reportsByWard = {};
  function wardPopup(p) {
    return "<strong>Ward " + p.ward + ": " + esc(p.name || "") + "</strong><br>" +
      "Roads with usable footpaths: " + (p.pct_usable_footpath != null ? p.pct_usable_footpath + "%" : "no data") + " (PMC, 2017)<br>" +
      "Public toilets in PMC list: " + p.toilets + "<br>" +
      "Bus stops (PMPML): " + p.bus_stops + "<br>" +
      "Traffic signals: " + p.signals + "<br>" +
      "Citizen reports: " + (reportsByWard[p.ward] || 0) +
      '<br><span class="small muted">Ward lines are the 2012 to 2017 boundaries.</span>';
  }
  var wardsReady = SC.getJSON("/data/public/wards-2012.geojson").then(function (gj) {
    wardsData = gj;
    wardLayer = L.geoJSON(gj, {
      style: function (f) {
        return { color: "#3d5a5c", weight: 1, opacity: 0.7, fillColor: wardColor(f.properties.pct_usable_footpath), fillOpacity: 0.38 };
      },
      onEachFeature: function (f, layer) { layer.bindPopup(function () { return wardPopup(f.properties); }); },
    });
    return gj;
  });

  // ---------- Point layers from public data ----------
  var cityDefs = [
    { id: "toilets", label: "Public toilets", color: "#0f766e", checked: true },
    { id: "bus-stops", label: "Bus stops", color: "#0369a1", checked: false },
    { id: "signals", label: "Traffic signals", color: "#a16207", checked: false },
    { id: "facilities", label: "Civic facilities", color: "#7c3aed", checked: false },
    { id: "gov-offices", label: "Government offices", color: "#64748b", checked: false },
    { id: "fire-stations", label: "Fire stations", color: "#dc2626", checked: false },
  ];
  var city = document.getElementById("city-layers");

  var wardsBox = checkbox(city, {
    label: "Ward footpath shading", color: "#3f9a8c", square: true, checked: true, count: 76,
    onChange: function (on) {
      wardsReady.then(function () { on ? wardLayer.addTo(map) : map.removeLayer(wardLayer); });
      document.getElementById("ward-legend").hidden = !on;
    },
  });
  wardsReady.then(function () { wardLayer.addTo(map); wardLayer.bringToBack(); document.getElementById("ward-legend").hidden = false; })
    .catch(function () { wardsBox.querySelector(".count").textContent = "failed to load"; });

  SC.getJSON("/data/public/catalogue.json").then(function (cat) {
    var byId = {};
    cat.forEach(function (d) { byId[d.id] = d; });

    cityDefs.forEach(function (def) {
      var meta = byId[def.id] || {};
      var layer = null;
      function load() {
        if (layer) return Promise.resolve(layer);
        return SC.getJSON("/data/public/" + def.id + ".json").then(function (d) {
          layer = L.layerGroup(d.rows.map(function (r) {
            return L.circleMarker([r[0], r[1]], { radius: 5, color: "#ffffff", weight: 1.5, fillColor: def.color, fillOpacity: 0.95 })
              .bindPopup("<strong>" + esc(def.label) + "</strong><br>" + esc(r[2]) + '<br><span class="small muted">Source: ' + esc(meta.source || "") + "</span>");
          }));
          return layer;
        });
      }
      checkbox(city, {
        label: def.label, color: def.color, checked: def.checked, count: meta.count != null ? SC.num(meta.count) : "",
        onChange: function (on) { if (on) load().then(function (l) { l.addTo(map); }); else if (layer) map.removeLayer(layer); },
      });
      if (def.checked) load().then(function (l) { l.addTo(map); });
    });

    var soon = document.getElementById("soon-layers");
    cat.filter(function (d) { return d.status === "coming-soon"; }).forEach(function (d) {
      var l = checkbox(soon, { label: d.title, color: "#cbd5e1", disabled: true, count: "no map data" });
      l.title = d.note || d.source || "";
    });
  });

  // ---------- Citizen reports ----------
  var reportBox = document.getElementById("report-layers");
  var note = document.getElementById("reports-note");
  var groups = {};
  SC.TYPES.forEach(function (t) { groups[t.id] = L.layerGroup().addTo(map); });

  function reportPopup(r) {
    var t = SC.TYPE_BY_ID[r.type] || SC.TYPE_BY_ID.other;
    var html = "<strong>" + esc(t.label) + "</strong><br><span class=\"small muted\">Reported " + esc(SC.fmtDate(r.created_at)) + "</span>";
    if (r.status === "fixed") html += "<br><strong>Marked fixed</strong>";
    if (r.note) html += "<br>" + esc(r.note);
    var url = SC.photoUrl(r.photo_path);
    if (url) html += '<br><img src="' + esc(url) + '" alt="Photo sent with this report" width="240" loading="lazy">';
    return html;
  }

  SC.listReports().then(function (rows) {
    var counts = {};
    rows.forEach(function (r) {
      var t = SC.TYPE_BY_ID[r.type] ? r.type : "other";
      counts[t] = (counts[t] || 0) + 1;
      L.circleMarker([r.lat, r.lng], { radius: 8, color: "#ffffff", weight: 2, fillColor: SC.TYPE_BY_ID[t].color, fillOpacity: 1 })
        .bindPopup(function () { return reportPopup(r); }, { maxWidth: 260 })
        .addTo(groups[t]);
    });
    SC.TYPES.forEach(function (t) {
      checkbox(reportBox, {
        label: t.label, color: t.color, checked: true, count: counts[t.id] || 0,
        onChange: function (on) { on ? groups[t.id].addTo(map) : map.removeLayer(groups[t.id]); },
      });
    });
    if (!SC.ready) note.textContent = "Reporting is not switched on yet, so there are no citizen reports to show.";
    else if (!rows.length) note.textContent = "No reports yet. Be the first.";
    wardsReady.then(function (gj) {
      rows.forEach(function (r) {
        var w = SC.wardFor(gj, r.lat, r.lng);
        if (w) reportsByWard[w.ward] = (reportsByWard[w.ward] || 0) + 1;
      });
    });
  }).catch(function (e) {
    note.textContent = "Could not load reports right now (" + e.message + ").";
  });

  if (window.matchMedia("(max-width: 48rem)").matches) document.getElementById("layers-details").open = false;
})();
