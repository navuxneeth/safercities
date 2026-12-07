# Safer Cities Pune

A free citizen tool to report what makes Pune's streets feel unsafe (a dark streetlight, a broken footpath, a dark bus stop, no usable toilet, an unsafe crossing) and to see those reports next to the city's own public data, ward by ward.

It points at the street, not at people. There is no "unsafe areas" map.

Not an official Pune Municipal Corporation website.

## Pages
- `/` Home: what it is, live counts
- `/report` Report flow: photo (cleaned on the phone), pin, type, note
- `/map` Reports and city data layers (toilets, bus stops, signals, facilities, offices, fire stations, ward footpath shading)
- `/insights` Most requested fixes, reports by type and ward, ward table with CSV downloads
- `/data` Every dataset with source, date, what was removed, and downloads
- `/about` About and privacy

## Folders
- `pages_src/` page bodies. `scripts/build_pages.py` wraps them into the root `*.html`.
- `js/`, `css/`, `vendor/` (Leaflet 1.9.4), `img/`, `i18n/`
- `data/raw/` original public files. `data/public/` cleaned layers made by `scripts/build_data.py`.
- `supabase/schema.sql` database, spam limits and photo bucket.

See `SETUP.md` to switch on reporting and `DECISIONS.md` for why things are built this way.

## Data credits
Pune Municipal Corporation and PMPML public files. Ward boundaries: DataMeet Pune chapter, CC BY-SA 2.5 India. Map: OpenStreetMap contributors.
