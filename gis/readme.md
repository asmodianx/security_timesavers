# GIS (Geolocation & Security) Tool

An interactive, browser-based utility designed to streamline security investigations involving geographic data, IP geolocation intelligence, and asset mapping.

Part of the **[security_timesavers](https://github.com/asmodianx/security_timesavers)** utility toolkit.

---

## 📌 Overview

In modern security incidents—such as anomalous cloud logins, impossible travel alerts, VPN/proxy detection, and infrastructure threat hunting—quick geographic and network context is critical. 

The **GIS tool** (`index.html`) provides a lightweight, client-side interface to parse, lookup, and visualize geographic information associated with IPs, domains, or network ranges directly in your browser without requiring complex heavy GIS software.

---

## ✨ Features

- **Rapid Geolocation Lookup:** Quickly query location metadata (Country, Region, City, ISP, ASN, Coordinates) for indicators of compromise (IoCs).
- **Interactive Mapping Interface:** Visualizes point data and geographic clusters to help spot suspicious login patterns or unusual traffic paths.
- **Zero Dependencies:** Fully self-contained single-page application (`HTML/CSS/JS`). Runs completely client-side in any modern web browser.
- **Privacy-First / Local Operation:** Designed for security analysts who need a quick, offline-capable or local utility tool during triage without leaking sensitive telemetry to third-party web apps. (this does use external libraries for map layer access)

---

## 🚀 Getting Started

### Option 1: Run Locally (Fastest)

1. Clone the repository:
   ```bash
   git clone [https://github.com/asmodianx/security_timesavers.git](https://github.com/asmodianx/security_timesavers.git)
   cd security_timesavers/gis
   ```
2. Serve the folder from any static web server (required for server-hosted layers), for example:
   ```bash
   python3 -m http.server 8080 --bind 127.0.0.1
   ```
   Then browse to `http://127.0.0.1:8080/index.html`.
   Opening `index.html` directly from disk (`file://`) still works for drawing, import/export and GeoJSON layer uploads, but browsers block `fetch()` from `file://`, so server layers in `basemaps/` will not load.

---

## 🗺️ Custom Base Maps & Overlays

Custom layers can be used as an offline **base map** (replaces Streets/Topography in the layer control) or as an **overlay** (drawn on top of the base map, beneath your analyst objects). Custom layers are reference data only: they cannot be edited, moved, deleted or snapped to by the drawing tools, and they are not included in GeoJSON/CSV exports.

### Option A: Upload a GeoJSON file (session only)
1. In the sidebar under **Custom Map Layers**, choose **Base map** or **Overlay** and a color.
2. Click **Upload GeoJSON Layer** and pick a `.geojson` / `.json` file (WGS84 `[longitude, latitude]`).
3. The layer appears in the layer control (top-right) and in the sidebar list (**Show / Zoom / Remove**). Click a feature to view its attributes.

Uploaded layers are held in memory and are cleared when the page is reloaded.

### Option B: Host layers in the adjacent `basemaps/` folder
Browsers cannot list server directories, so layers are declared in `basemaps/manifest.json`. They load automatically on page load; use **Reload Server Layers** after editing the manifest.

```
gis/
├── index.html
├── app.js
├── style.css
├── libs/                 (Leaflet, Geoman, browser print - local copies)
└── basemaps/
    ├── manifest.json
    ├── county-boundaries.geojson
    └── campus/{z}/{x}/{y}.png   (optional pre-rendered XYZ tiles)
```

Example `basemaps/manifest.json`:

```json
{
  "version": 1,
  "layers": [
    {
      "name": "County Boundaries",
      "type": "geojson",
      "path": "county-boundaries.geojson",
      "role": "base",
      "default": false,
      "attribution": "Source of your data",
      "style": { "color": "#3b6ea5", "weight": 1, "fillColor": "#cfe2ff", "fillOpacity": 0.3 }
    },
    {
      "name": "Campus Imagery (offline tiles)",
      "type": "tiles",
      "path": "campus/{z}/{x}/{y}.png",
      "role": "base",
      "minZoom": 12,
      "maxZoom": 19,
      "maxNativeZoom": 18,
      "bounds": [-95.27, 38.94, -95.23, 38.97],
      "attribution": "Source of your imagery"
    }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `name` | yes | Display name (sanitized, max 80 chars; duplicates get a suffix). |
| `type` | yes | `geojson` or `tiles` (XYZ folder of `.png`, `.jpg`, `.jpeg` or `.webp`). |
| `path` | yes | Relative to `basemaps/`. Letters, digits, `_ - . /` only; no `..`, leading `/`, URLs or encoded characters. Tile paths must contain `{z}`, `{x}` and `{y}`. |
| `role` | no | `base` (default) or `overlay`. |
| `default` | no | `true` activates the layer and zooms to it on load. |
| `style` | no | GeoJSON only: `color`/`fillColor` as `#rgb`/`#rrggbb`, `weight` 0–10, `opacity`/`fillOpacity` 0–1. |
| `minZoom`, `maxZoom`, `maxNativeZoom` | no | Tiles only, clamped to 0–22. |
| `bounds` | no | Tiles only: `[west, south, east, north]` in degrees; limits tile requests and enables **Zoom**. |
| `attribution` | no | Plain text (HTML is escaped). |

An example layer (`example-area.geojson`) is included; replace or remove it.

### Limits
| Item | Limit |
|---|---|
| GeoJSON file size (upload or server) | 25 MB |
| Features per file | 50,000 |
| Coordinate positions per file | 2,000,000 |
| Properties kept per feature | 100 (primitive values; nested values flattened to text) |
| Manifest size / entries | 256 KB / 50 |
| Custom layers loaded at once | 50 |

---

## 🔒 Security Notes

- **No CDN / third-party code:** Leaflet, Leaflet-Geoman and leaflet.browser.print are served from `libs/`.
- **Network exception (documented):** the built-in **Streets** (OpenStreetMap) and **Topography** (OpenTopoMap) base maps load tiles from those public servers. Custom base maps let the tool run without them.
- **Content Security Policy** (in `index.html`): `script-src 'self'` (no inline scripts or event handlers, no eval), `connect-src 'self'` (only same-origin fetches), `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. `style-src 'unsafe-inline'` is required only because the print plugin injects `<style>` elements. Set `frame-ancestors 'none'` (or `X-Frame-Options: DENY`) as an HTTP header on your web server; it cannot be set via `<meta>`.
- **Untrusted input handling:** imported/uploaded GeoJSON is parsed and rebuilt from an allow-list (valid geometry types, finite in-range coordinates, size/count limits); `__proto__`/`constructor`/`prototype` keys are dropped. All names, attributes, file names and attributions are rendered with `textContent` or HTML-escaped before reaching Leaflet APIs that use `innerHTML`.
- **Server paths:** manifest paths are allow-listed and must resolve inside `basemaps/` on the same origin; fetches use `mode: 'same-origin'`, `redirect: 'error'` and reject HTML responses.
- **CSV export:** values are RFC 4180-quoted and cells beginning with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'` to prevent spreadsheet formula injection.
- **Web server hygiene:** disable directory listing and serve `.geojson` as `application/geo+json` (or `application/json`).
