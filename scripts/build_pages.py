"""
Wrap each page body in pages_src/ with the shared header and footer, and write it to the repo root.
Also writes i18n/en.json from every data-i18n attribute, so translators get one complete file.

    python3 scripts/build_pages.py

Each file in pages_src/ starts with one metadata line:
<!-- {"title": "...", "description": "...", "nav": "map", "scripts": ["js/map.js"], "leaflet": true} -->
"""
import json
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "pages_src"

NAV = [
    ("home", "/", "Home"),
    ("report", "/report", "Report"),
    ("map", "/map", "Map"),
    ("insights", "/insights", "Insights"),
    ("data", "/data", "Data"),
    ("about", "/about", "About"),
]

LOGO = (
    '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" focusable="false">'
    '<rect width="34" height="34" rx="9" fill="#0b6e66"/>'
    '<path d="M12 27V12a5 5 0 0 1 5-5h4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>'
    '<path d="M19.5 7h6l-1.6 4.2h-2.8z" fill="#f6c17a"/>'
    '<path d="M22.5 13.5l-3 6.5M22.5 13.5l3 6.5" stroke="#f6c17a" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>'
    '<path d="M8 27h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>'
)


def page(meta, body, name):
    nav = "\n".join(
        f'        <li><a href="{href}"{" aria-current=\"page\"" if key == meta["nav"] else ""} data-i18n="nav.{key}">{label}</a></li>'
        for key, href, label in NAV
    )
    leaflet_css = '  <link rel="stylesheet" href="/vendor/leaflet.css">\n' if meta.get("leaflet") else ""
    leaflet_js = '  <script src="/vendor/leaflet.js" defer></script>\n' if meta.get("leaflet") else ""
    scripts = "".join(f'  <script src="/{s}" defer></script>\n' for s in meta.get("scripts", []))
    title = meta["title"] + (" | Safer Cities Pune" if name != "index" else "")
    return f"""<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{meta['description']}">
  <meta name="theme-color" content="#0b6e66">
  <link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/css/site.css">
{leaflet_css}  <script src="/js/config.js" defer></script>
  <script src="/js/common.js" defer></script>
{leaflet_js}{scripts}</head>
<body>
  <a class="skip" href="#main" data-i18n="skip">Skip to main content</a>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="/">{LOGO}<span data-i18n="brand">Safer Cities Pune</span></a>
      <nav class="site-nav" aria-label="Main">
        <ul>
{nav}
        </ul>
      </nav>
    </div>
  </header>
  <main id="main">
{body.rstrip()}
  </main>
  <footer class="site-footer">
    <div class="wrap">
      <p data-i18n="footer.notgov">A citizen project. This is not an official Pune Municipal Corporation website, and reports here do not file a complaint with PMC.</p>
      <p><span data-i18n="footer.emergency">In danger right now? Call 112.</span> <a href="/about#privacy" data-i18n="footer.privacy">Privacy</a></p>
    </div>
  </footer>
</body>
</html>
"""


class Collect(HTMLParser):
    """Collect data-i18n keys with their English text."""

    def __init__(self):
        super().__init__()
        self.stack = []
        self.out = {}

    def handle_starttag(self, tag, attrs):
        key = dict(attrs).get("data-i18n")
        if tag in ("br", "img", "input", "meta", "link"):
            return
        self.stack.append([key, []])

    def handle_endtag(self, tag):
        if not self.stack:
            return
        key, parts = self.stack.pop()
        text = re.sub(r"\s+", " ", "".join(parts)).strip()
        if key:
            self.out[key] = text
        if self.stack:
            self.stack[-1][1].append(text if not key else text)

    def handle_data(self, data):
        if self.stack:
            self.stack[-1][1].append(data)


strings = {}
for src in sorted(SRC.glob("*.html")):
    raw = src.read_text(encoding="utf-8")
    first, body = raw.split("\n", 1)
    meta = json.loads(first.strip()[4:-3])
    html = page(meta, body, src.stem)
    out = ROOT / ("index.html" if src.stem == "index" else f"{src.stem}.html")
    out.write_text(html, encoding="utf-8")
    c = Collect()
    c.feed(html)
    strings.update(c.out)
    print("wrote", out.name)

(ROOT / "i18n").mkdir(exist_ok=True)
(ROOT / "i18n" / "en.json").write_text(json.dumps(dict(sorted(strings.items())), ensure_ascii=False, indent=1), encoding="utf-8")
print("i18n/en.json:", len(strings), "strings")
