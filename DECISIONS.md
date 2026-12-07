# Decisions

Short notes on why things are built the way they are. Newest at the bottom.

## 1. Fix the street, don't map "danger"
The site never shows "unsafe areas". It shows things that can be fixed (a light, a footpath, a toilet, a crossing) next to the city's own data. A danger map tells women where not to go; this tells the city what to repair.

## 2. Plain HTML, CSS and JS. No framework, no build step for the site.
- Cheap Android phones on slow networks: the home page is about 25 KB of our own code, stylesheet included (before compression). Nothing else loads until it is needed.
- Vercel serves the folder as it is. `vercel.json` turns `/report` into `report.html`.
- Shared header and footer come from `scripts/build_pages.py`, which wraps `pages_src/*.html`. Edit the source, run the script, commit both.

## 3. Backend: Supabase free tier
Picked over Firebase because:
- It is plain Postgres. The data can be exported as SQL or CSV at any time, and the spam rules are written in SQL in one file (`supabase/schema.sql`) that anyone can read.
- Row Level Security lets the public **add** reports without being able to read hidden fields, edit or delete anything.
- Storage for photos is in the same project, with size and file type limits set on the bucket.
- The site talks to it with plain `fetch` calls, so we skip the 100 KB+ SDK.

Limits to know (free plan, check Supabase's pricing page as they change): a free project is **paused after about a week with no activity** and has to be resumed from the dashboard; database and storage space are capped. Fine for a pilot. If usage grows, the next step is a small paid plan or a city or NGO partner hosting it.

## 4. Spam limits
- In the database (cannot be skipped by editing the page): 10 reports per hour per connection, 300 per hour for the whole site, server sets the date and status, lat/lng must be inside the Pune box, note max 280 characters, type must be one of seven, photo name must match the site's pattern.
- Per connection uses a salted SHA-256 hash of the IP. Indian mobile networks put many people behind one IP, so the limit is kept at 10, not lower.
- In the page: hidden honeypot field, a 4 second minimum before sending, one report per minute per phone.
- Photos: JPEG only, 1.5 MB max, upload only, no overwrite, no listing.

## 5. Photo privacy
The photo is drawn onto a canvas and saved as a new JPEG (max 1280 px, quality 0.72) on the phone. A canvas export carries no EXIF, so the camera's GPS, time and model never leave the phone. We never read the photo's GPS at all. The only location saved is the pin the person confirms.

## 6. Photo can be skipped
The brief says every report has a photo. We ask for one, but allow "It isn't safe to take a photo here. Skip it." Asking someone to stand at a dark bus stop with a phone out, to report that it is dark, works against the point of the site.

## 7. Wards: the 2012 to 2017 boundaries (76 prabhags)
PMC's footpath and road figures (the only ward-level street data in our files) are published for 76 prabhags. DataMeet's traced 2012 boundaries have the same 76 wards, and we checked that the numbering matches (ward 1 Lohegaon in the north-east, ward 76 Katraj in the south). Newer 2017 and 2022 boundaries exist in the same DataMeet repo but have no matching PMC figures. The site says clearly that these are old lines.

## 8. Never invent data
Layers without usable locations (streetlights, parking lots, cycle tracks, community bins) are listed as "coming soon". Rows outside the Pune box are dropped and counted in `data/public/catalogue.json` (one toilet row is in Mumbai; about 1,089 bus stop rows are outside the box, mostly PCMC).

## 9. Map tiles
OpenStreetMap's standard tiles, with attribution. Fine for a small project. If traffic grows, OSM's tile policy asks heavy users to move to another provider or self-host.

## 10. Languages
English first. Every visible string in the HTML has a `data-i18n` key, and `scripts/build_pages.py` writes all of them to `i18n/en.json`. To add Marathi: copy it to `i18n/mr.json`, translate the values, add `"mr"` to `AVAILABLE` in `js/common.js`, then `?lang=mr` works. The system font stack includes Noto Sans Devanagari and Nirmala UI so Devanagari renders without a web font. Strings inside `js/*.js` (button states, error messages) still need moving to keys; that is on the list.
