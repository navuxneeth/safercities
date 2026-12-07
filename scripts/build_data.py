"""
Clean the raw public files in data/raw/ into small JSON layers in data/public/.

Run from the repo root:
    pip install pandas openpyxl xlrd
    python3 scripts/build_data.py

Rules this script follows:
- Never invent data. Rows without usable coordinates are dropped and counted.
- Points outside the Pune area box are dropped and counted (one toilet row in the
  Dec 2025 file sits in Mumbai, for example).
- Every output records its source file and what was dropped, in data/public/catalogue.json.
"""
import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "public"
OUT.mkdir(parents=True, exist_ok=True)

# Generous box around Pune city and its edges. Anything outside is a data error.
LAT_MIN, LAT_MAX = 18.35, 18.70
LNG_MIN, LNG_MAX = 73.65, 74.10

catalogue = []


def in_pune(lat, lng):
    return LAT_MIN <= lat <= LAT_MAX and LNG_MIN <= lng <= LNG_MAX


def parse_pair(text):
    """'(18.52, 73.84)' -> (18.52, 73.84). Returns None if not parseable."""
    if not isinstance(text, str):
        return None
    nums = re.findall(r"-?\d+\.\d+", text)
    if len(nums) < 2:
        return None
    return float(nums[0]), float(nums[1])


def parse_dms(text):
    """18°30'24.0"N 73°51'56.2"E -> (lat, lng). Falls back to parse_pair."""
    if not isinstance(text, str):
        return None
    parts = re.findall(r"(\d+)°(\d+)'([\d.]+)\"?\s*([NSEW])", text)
    if len(parts) == 2:
        out = []
        for d, m, s, h in parts:
            v = int(d) + int(m) / 60 + float(s) / 3600
            out.append(-v if h in "SW" else v)
        return out[0], out[1]
    return parse_pair(text)


def r5(x):
    return round(float(x), 5)


def write_points(name, rows, meta):
    """rows: list of [lat, lng, label]. Written compact to save bytes on slow networks."""
    path = OUT / f"{name}.json"
    path.write_text(json.dumps({"fields": ["lat", "lng", "label"], "rows": rows},
                               ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    meta = dict(meta)
    meta.update({"id": name, "file": f"data/public/{name}.json", "count": len(rows)})
    catalogue.append(meta)
    print(f"{name}: {len(rows)} kept", meta.get("dropped", ""))


# ---------- 1. Public toilets (Dec 2025) ----------
t = pd.read_excel(RAW / "pmc-toilet-locations-dec-2025.xlsx", header=None).iloc[1:]
rows, bad, outside = [], 0, 0
for _, r in t.iterrows():
    p = parse_pair(str(r[2]))
    if not p:
        bad += 1
        continue
    if not in_pune(*p):
        outside += 1
        continue
    rows.append([r5(p[0]), r5(p[1]), str(r[1]).strip()])
write_points("toilets", rows, {
    "title": "Public toilets",
    "source": "Pune Municipal Corporation, toilet locations list (file dated Dec 2025)",
    "raw": "data/raw/pmc-toilet-locations-dec-2025.xlsx",
    "date": "Dec 2025",
    "dropped": f"{bad} rows without coordinates, {outside} rows outside Pune",
    "note": "The file only names toilets as 'facility N'. No opening hours, gender or condition.",
})

# ---------- 2. Bus stops (from PMPML route stop list) ----------
b = pd.read_excel(RAW / "pmpml-routes-and-stops.xlsx", sheet_name=1)
b = b.dropna(subset=["Latitude", "Longitude"])
seen, rows, outside = {}, [], 0
for _, r in b.iterrows():
    lat, lng = float(r["Latitude"]), float(r["Longitude"])
    if not in_pune(lat, lng):
        outside += 1
        continue
    name = str(r["Stop Name Marathi"]).strip()
    # The same stop appears once per route. Merge rows with the same name within ~100 m.
    key = (name, round(lat, 3), round(lng, 3))
    if key in seen:
        continue
    seen[key] = 1
    rows.append([r5(lat), r5(lng), name])
write_points("bus-stops", rows, {
    "title": "Bus stops (PMPML)",
    "source": "PMPML route and stop list (Route Master plus stop sheet)",
    "raw": "data/raw/pmpml-routes-and-stops.xlsx",
    "date": "Not stated in the file",
    "dropped": f"{outside} stop rows outside the Pune area box (PMPML also serves PCMC and beyond)",
    "note": "Stop names are in Marathi as in the source. One stop row per route was merged into one point per stop.",
})

# ---------- 3. Traffic signals ----------
s = pd.read_excel(RAW / "pmc-traffic-signals.xlsx")
rows, outside = [], 0
for _, r in s.dropna(subset=["latitude", "longitude"]).iterrows():
    lat, lng = float(r["latitude"]), float(r["longitude"])
    if not in_pune(lat, lng):
        outside += 1
        continue
    rows.append([r5(lat), r5(lng), "Traffic signal"])
write_points("signals", rows, {
    "title": "Traffic signals",
    "source": "Pune Municipal Corporation, traffic details (traffic signal sheet)",
    "raw": "data/raw/pmc-traffic-signals.xlsx",
    "date": "Not stated in the file",
    "dropped": f"{outside} rows outside Pune",
})

# ---------- 4. Civic facilities (auditoriums, markets, pools, CCTV...) ----------
f = pd.read_excel(RAW / "pmc-facilities-with-lat-long.xlsx", header=2).dropna(subset=["Facility Type/Category"])
rows, bad = [], 0
for _, r in f.iterrows():
    p = parse_pair(str(r["Location(lat,long)"]))
    if not p or not in_pune(*p):
        bad += 1
        continue
    rows.append([r5(p[0]), r5(p[1]), f"{str(r['Name of Facility']).strip()} ({str(r['Facility Type/Category']).strip()})"])
write_points("facilities", rows, {
    "title": "Civic facilities",
    "source": "Pune Municipal Corporation, details of facilities with latitude and longitude",
    "raw": "data/raw/pmc-facilities-with-lat-long.xlsx",
    "date": "Not stated in the file",
    "dropped": f"{bad} rows without usable coordinates",
    "note": "Mixed list: auditoriums, markets, swimming pools, water works, octroi points, a few CCTV points.",
})

# ---------- 5. Government offices ----------
g = pd.read_excel(RAW / "pmc-government-offices.xlsx").dropna(subset=["latitude", "longitude"])
rows = [[r5(r["latitude"]), r5(r["longitude"]), str(r["name"]).strip()]
        for _, r in g.iterrows() if in_pune(float(r["latitude"]), float(r["longitude"]))]
write_points("gov-offices", rows, {
    "title": "Government offices",
    "source": "Pune Municipal Corporation, government offices list",
    "raw": "data/raw/pmc-government-offices.xlsx",
    "date": "Not stated in the file",
    "dropped": f"{len(g) - len(rows)} rows outside Pune",
})

# ---------- 6. Fire stations ----------
fb = pd.read_excel(RAW / "pmc-fire-stations.xlsx", header=1).dropna(subset=["Location(lat,long)"])
rows, bad = [], 0
for _, r in fb.iterrows():
    p = parse_dms(str(r["Location(lat,long)"]))
    if not p or not in_pune(*p):
        bad += 1
        continue
    rows.append([r5(p[0]), r5(p[1]), str(r["Facility Type/Category"]).strip().rstrip(".")])
write_points("fire-stations", rows, {
    "title": "Fire stations",
    "source": "Pune Municipal Corporation, list of fire brigade offices",
    "raw": "data/raw/pmc-fire-stations.xlsx",
    "date": "Not stated in the file",
    "dropped": f"{bad} rows without usable coordinates",
})

# ---------- 7. Wards (76 electoral wards, 2012 to 2017) with footpath and road figures ----------
wards = json.loads((RAW / "datameet-pune-electoral-wards-2012.geojson").read_text())
fp = pd.read_excel(RAW / "pmc-footpath-details-prabhag.xlsx").dropna(subset=["Prabhag_no"])
pv = pd.read_excel(RAW / "pmc-paved-roads-usable-footpaths-prabhag.xlsx").dropna(subset=["Prabhag_no"])
rd = pd.read_excel(RAW / "pmc-length-of-roads-prabhag-2017.xlsx").dropna(subset=["Prabhag_no"])
by = {}
for _, r in rd.iterrows():
    n = int(r["Prabhag_no"])
    by[n] = {
        "name": str(r["Prabhag Name"]).strip(),
        "area": str(r["Area"]).strip(),
        "roads_km": float(r["length_of_roads"]),
        "footpath_both_km": float(r["length_of_roads_with_footpath_on_both_sides"]),
        "footpath_one_km": float(r["length_of_roads_with_footpath_on_one_side"]),
    }
for _, r in pv.iterrows():
    n = int(r["Prabhag_no"])
    by.setdefault(n, {})
    by[n]["pct_paved"] = float(r["Percentage_of_roads_paved"])
    by[n]["pct_usable_footpath"] = float(r["Percentage_of_roads_with_usable_footpaths"])


def point_in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi:
            inside = not inside
        j = i
    return inside


def polys(geom):
    return [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]


def ward_of(lat, lng):
    for feat in wards["features"]:
        for poly in polys(feat["geometry"]):
            if point_in_ring(lng, lat, poly[0]) and not any(point_in_ring(lng, lat, h) for h in poly[1:]):
                return feat["properties"]["wardnum"]
    return None


def load_rows(name):
    return json.loads((OUT / f"{name}.json").read_text())["rows"]


counts = {}
for layer in ["toilets", "bus-stops", "signals"]:
    for lat, lng, _ in load_rows(layer):
        w = ward_of(lat, lng)
        if w:
            counts.setdefault(w, {}).setdefault(layer, 0)
            counts[w][layer] += 1

for feat in wards["features"]:
    n = feat["properties"]["wardnum"]
    props = {"ward": n}
    props.update(by.get(n, {}))
    c = counts.get(n, {})
    props["toilets"] = c.get("toilets", 0)
    props["bus_stops"] = c.get("bus-stops", 0)
    props["signals"] = c.get("signals", 0)
    feat["properties"] = props
    # Trim coordinate precision (about 1 m) to cut file size.
    for poly in polys(feat["geometry"]):
        for ring in poly:
            for pt in ring:
                pt[0], pt[1] = round(pt[0], 5), round(pt[1], 5)

(OUT / "wards-2012.geojson").write_text(json.dumps(wards, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
catalogue.append({
    "id": "wards-2012",
    "file": "data/public/wards-2012.geojson",
    "count": len(wards["features"]),
    "title": "Electoral wards (prabhags), 2012 to 2017 boundaries, with road and footpath figures",
    "source": "Boundaries: DataMeet Pune chapter (Municipal_Spatial_Data, CC BY-SA 2.5 India), scraped from the State Election Commission ward maps. Road and footpath figures: Pune Municipal Corporation prabhag-wise files (roads sheet labelled 2017).",
    "raw": "data/raw/datameet-pune-electoral-wards-2012.geojson",
    "date": "Boundaries 2012 to 2017; road figures 2017",
    "note": "These are old boundaries. They are used because PMC's footpath and road figures are published for these same 76 prabhags. Toilet, bus stop and signal counts per ward were computed by this script.",
    "license": "CC BY-SA 2.5 India (boundaries)",
})
print("wards-2012:", len(wards["features"]))

# ---------- Known datasets that cannot be mapped yet ----------
catalogue.append({
    "id": "streetlights", "title": "Streetlights", "count": 0, "status": "coming-soon",
    "source": "No public streetlight location file found yet in the PMC files we have.",
})
catalogue.append({
    "id": "parking-lots", "title": "Parking lots", "count": 0, "status": "coming-soon",
    "raw": "data/raw/pmc-parking-lots-2023-12-04.xls",
    "source": "Pune Municipal Corporation, parking lots list dated 4 Dec 2023",
    "note": "The file lists latitude and longitude as 'N.A.' for every row, so it cannot be mapped yet.",
})
catalogue.append({
    "id": "cycle-tracks", "title": "Cycle tracks", "count": 0, "status": "coming-soon",
    "raw": "data/raw/pmc-cycle-tracks.xlsx",
    "source": "Pune Municipal Corporation, cycle tracks list",
    "note": "The file has road names and lengths only, no map lines.",
})
catalogue.append({
    "id": "community-bins", "title": "Community bins by admin ward", "count": 0, "status": "coming-soon",
    "raw": "data/raw/pmc-community-bins-ward-wise.xlsx",
    "source": "Pune Municipal Corporation, community bins ward-wise",
    "note": "Counts per admin ward (15 wards). Not joined to the map yet.",
})

(OUT / "catalogue.json").write_text(json.dumps(catalogue, ensure_ascii=False, indent=1), encoding="utf-8")
print("catalogue written:", len(catalogue))
