(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var startedAt = Date.now();
  var photoBlob = null;
  var skipPhoto = false;
  var pinSet = false;
  var marker, map;

  if (!SC.ready) $("offline-note").hidden = false;

  // ---------- Step 3: type picker ----------
  var types = $("types");
  SC.TYPES.forEach(function (t) {
    var id = "type-" + t.id;
    var input = document.createElement("input");
    input.type = "radio"; input.name = "type"; input.value = t.id; input.id = id;
    var label = document.createElement("label");
    label.htmlFor = id;
    label.innerHTML = '<span style="color:' + t.color + '">' + SC.icon(t.id) + "</span><span>" + SC.esc(SC.t("type." + t.id, t.label)) + "</span>";
    types.appendChild(input); types.appendChild(label);
  });

  // ---------- Step 1: photo, shrunk and re-encoded on the phone ----------
  // Drawing the image onto a canvas and saving a new JPEG drops all EXIF data, including GPS.
  function loadImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return createImageBitmap(file); });
    }
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  function shrink(file) {
    return loadImage(file).then(function (img) {
      var max = 1280;
      var w = img.width, h = img.height;
      var scale = Math.min(1, max / Math.max(w, h));
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("Could not read the photo")); }, "image/jpeg", 0.72);
      });
    });
  }
  $("photo").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    $("photo-btn").textContent = "Preparing photo...";
    shrink(file).then(function (blob) {
      photoBlob = blob;
      skipPhoto = false;
      $("skip-photo").setAttribute("aria-pressed", "false");
      var prev = $("photo-preview");
      prev.src = URL.createObjectURL(blob);
      prev.hidden = false;
      $("photo-btn").textContent = "Change photo";
    }).catch(function () {
      photoBlob = null;
      $("photo-btn").textContent = "Take or choose a photo";
      showError("That photo could not be read. Please try another one.");
    });
  });
  $("skip-photo").addEventListener("click", function () {
    skipPhoto = !skipPhoto;
    this.setAttribute("aria-pressed", String(skipPhoto));
    this.textContent = skipPhoto ? "Photo skipped. Tap to add one after all." : "It isn't safe to take a photo here. Skip it.";
    if (skipPhoto) { photoBlob = null; $("photo-preview").hidden = true; $("photo").value = ""; $("photo-btn").textContent = "Take or choose a photo"; }
  });

  // ---------- Step 2: location with a draggable pin ----------
  function inPune(lat, lng) {
    var b = SC.BOUNDS;
    return lat >= b.latMin && lat <= b.latMax && lng >= b.lngMin && lng <= b.lngMax;
  }
  function setStatus(msg) { $("loc-status").textContent = msg; }
  function placePin(lat, lng, zoom) {
    marker.setLatLng([lat, lng]);
    if (zoom) map.setView([lat, lng], zoom);
    pinSet = true;
  }
  function locate() {
    if (!navigator.geolocation) { setStatus("Your browser can't share location. Tap the map to set the spot."); return; }
    setStatus("Finding your location...");
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lng = pos.coords.longitude;
      if (!inPune(lat, lng)) {
        setStatus("You seem to be outside Pune. Tap the map to set the spot in Pune.");
        return;
      }
      placePin(lat, lng, 17);
      setStatus("Pin placed at your location (accurate to about " + Math.round(pos.coords.accuracy) + " m). Drag it if needed.");
    }, function () {
      setStatus("Location is off or blocked. Tap the map to set the spot.");
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }
  function initMap() {
    map = L.map("pin-map", { zoomControl: true }).setView(SC.PUNE_CENTER, 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    marker = L.marker(SC.PUNE_CENTER, { draggable: true, keyboard: true, title: "Report location", alt: "Report location pin" }).addTo(map);
    marker.on("dragend", function () {
      var p = marker.getLatLng();
      pinSet = true;
      setStatus(inPune(p.lat, p.lng) ? "Pin moved. This spot will be saved." : "That spot is outside Pune. Please move the pin into the city.");
    });
    map.on("click", function (e) {
      placePin(e.latlng.lat, e.latlng.lng);
      setStatus(inPune(e.latlng.lat, e.latlng.lng) ? "Pin moved. This spot will be saved." : "That spot is outside Pune. Please move the pin into the city.");
    });
    locate();
  }
  $("locate-btn").addEventListener("click", locate);
  // Leaflet loads with defer after this file is parsed only if order differs; wait for it to be safe.
  if (window.L) initMap(); else window.addEventListener("load", initMap);

  // ---------- Step 4: note counter ----------
  $("note").addEventListener("input", function () { $("note-count").textContent = this.value.length; });

  // ---------- Submit ----------
  function showError(msg) { $("form-error").textContent = msg; }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function lastSent() { try { return Number(localStorage.getItem("sc-last-report") || 0); } catch (e) { return 0; } }

  $("report-form").addEventListener("submit", function (e) {
    e.preventDefault();
    showError("");
    var typeEl = document.querySelector('input[name="type"]:checked');
    var p = marker ? marker.getLatLng() : null;

    if (!photoBlob && !skipPhoto) return showError("Please add a photo, or tap \"Skip it\" if it isn't safe to take one.");
    if (!pinSet || !p) return showError("Please confirm the spot on the map.");
    if (!inPune(p.lat, p.lng)) return showError("The pin is outside Pune. Please move it into the city.");
    if (!typeEl) return showError("Please pick what is wrong.");
    if ($("website").value) return showError("Something went wrong. Please reload the page.");
    if (Date.now() - startedAt < 4000) return showError("That was very fast. Please check your report and send again.");
    if (Date.now() - lastSent() < 60000) return showError("Please wait a minute before sending another report.");
    if (!SC.ready) return showError("Reporting is not switched on yet, so this report can't be sent. Please check back soon.");

    var btn = $("submit-btn");
    btn.disabled = true;
    var d = new Date();
    var folder = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
    var send = photoBlob
      ? ($("submit-status").textContent = "Sending photo...", SC.uploadPhoto(photoBlob, folder + "/" + uuid() + ".jpg"))
      : Promise.resolve(null);

    send.then(function (path) {
      $("submit-status").textContent = "Saving report...";
      return SC.insertReport({
        type: typeEl.value,
        note: $("note").value.trim() || null,
        lat: Math.round(p.lat * 1e6) / 1e6,
        lng: Math.round(p.lng * 1e6) / 1e6,
        photo_path: path,
      });
    }).then(function () {
      try { localStorage.setItem("sc-last-report", String(Date.now())); } catch (err) { /* ignore */ }
      $("report-form").hidden = true;
      $("done-map").href = "/map?lat=" + p.lat.toFixed(5) + "&lng=" + p.lng.toFixed(5) + "&z=17";
      var done = $("done");
      done.hidden = false;
      done.focus();
    }).catch(function (err) {
      btn.disabled = false;
      $("submit-status").textContent = "";
      showError("Could not send: " + err.message + ". Your report is still here, so you can try again.");
    });
  });
})();
