(function () {
  "use strict";
  var esc = SC.esc;
  SC.getJSON("/data/public/catalogue.json").then(function (cat) {
    document.getElementById("datasets").innerHTML = cat.map(function (d) {
      var soon = d.status === "coming-soon";
      var rows = [
        ["Source", d.source],
        ["Date", d.date || (soon ? "" : "Not stated")],
        [soon ? "Status" : "Points or areas", soon ? "Not on the map yet" : SC.num(d.count)],
        ["Removed", d.dropped],
        ["Notes", d.note],
        ["Licence", d.license],
      ].filter(function (r) { return r[1]; });
      var links = [];
      if (d.file) links.push('<a href="/' + esc(d.file) + '" download>Cleaned file</a>');
      if (d.raw) links.push('<a href="/' + esc(d.raw) + '" download>Original file</a>');
      return '<article class="card dataset"><h3>' + esc(d.title) + (soon ? ' <span class="tag soon">Coming soon</span>' : ' <span class="tag">On the map</span>') + "</h3>" +
        "<dl>" + rows.map(function (r) { return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>" +
        (links.length ? "<p>" + links.join(" | ") + "</p>" : "") + "</article>";
    }).join("");
  }).catch(function () {
    document.getElementById("datasets").innerHTML = '<p class="note">Could not load the list. Please reload.</p>';
  });
})();
