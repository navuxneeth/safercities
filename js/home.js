(function () {
  "use strict";
  function set(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  SC.getJSON("/data/public/catalogue.json").then(function (cat) {
    cat.forEach(function (d) {
      if (d.id === "toilets") set("c-toilets", SC.num(d.count));
      if (d.id === "bus-stops") set("c-stops", SC.num(d.count));
    });
  }).catch(function () { set("c-toilets", "?"); set("c-stops", "?"); });

  if (!SC.ready) {
    set("c-total", "0");
    set("c-week", "0");
    document.getElementById("not-live").hidden = false;
    return;
  }
  SC.listReports().then(function (rows) {
    var weekAgo = Date.now() - 7 * 864e5;
    set("c-total", SC.num(rows.length));
    set("c-week", SC.num(rows.filter(function (r) { return new Date(r.created_at).getTime() > weekAgo; }).length));
  }).catch(function () { set("c-total", "?"); set("c-week", "?"); });
})();
