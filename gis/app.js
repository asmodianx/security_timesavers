/**
 * Analyst GIS Portal - Application Logic
 *
 * Dependencies: locally hosted Leaflet, Leaflet-Geoman and leaflet.browser.print (libs/).
 * No CDN or third-party network code is loaded. The only network access is:
 *   - the online "Streets"/"Topography" tile servers (documented GIS exception), and
 *   - same-origin fetches of basemaps/manifest.json and the files it lists.
 *
 * Security notes (OWASP):
 *   - All untrusted text (GeoJSON properties, file names, manifest values) is written with
 *     textContent / input.value or HTML-escaped before reaching Leaflet APIs that use innerHTML
 *     (layer control names, attribution). No inline event handlers (CSP script-src 'self').
 *   - GeoJSON is parsed, validated and rebuilt into a clean structure (allow-listed keys only,
 *     finite coordinates in range, size/feature/coordinate limits, prototype-pollution keys dropped).
 *   - Server layer paths are allow-listed, must resolve inside basemaps/ on the same origin,
 *     and are fetched with redirect:'error', mode:'same-origin'.
 *   - CSV export neutralises spreadsheet formula injection and escapes quotes.
 */
(() => {
    'use strict';

    // ---------------------------------------------------------------------
    // 0. Configuration & limits
    // ---------------------------------------------------------------------
    const CONFIG = Object.freeze({
        BASEMAP_DIR: 'basemaps/',
        MANIFEST_FILE: 'manifest.json',
        MAX_FILE_BYTES: 25 * 1024 * 1024,      // per uploaded/fetched GeoJSON
        MAX_MANIFEST_BYTES: 256 * 1024,
        MAX_MANIFEST_ENTRIES: 50,
        MAX_CUSTOM_LAYERS: 50,
        MAX_FEATURES: 50000,
        MAX_POSITIONS: 2000000,                // total coordinate pairs per file
        MAX_GEOMETRY_NESTING: 3,               // GeometryCollection depth
        MAX_PROPERTIES: 100,
        MAX_KEY_LENGTH: 64,
        MAX_VALUE_LENGTH: 2000,
        MAX_NAME_LENGTH: 80,
        MAX_PATH_LENGTH: 200,
        POPUP_PROPERTY_ROWS: 25
    });

    const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
    const GEOMETRY_TYPES = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString',
        'Polygon', 'MultiPolygon', 'GeometryCollection']);

    // ---------------------------------------------------------------------
    // 1. Generic safe helpers
    // ---------------------------------------------------------------------
    const escapeHtml = (value) => String(value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    /** Convert to string, strip control chars (keep tab/newline), cap length. */
    const cleanText = (value, maxLen) => {
        if (value === null || value === undefined) return '';
        // eslint-disable-next-line no-control-regex
        return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, maxLen);
    };

    const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

    const clampNumber = (v, min, max, fallback) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
    };

    const isSafeColor = (v) => typeof v === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v);

    const statusEl = document.getElementById('basemap-status');
    const setStatus = (message, isError = false) => {
        statusEl.textContent = message;
        statusEl.classList.toggle('error', Boolean(isError));
    };

    const downloadBlob = (content, mimeType, fileName) => {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const readFileText = async (file) => {
        if (!file) throw new Error('No file selected.');
        if (file.size > CONFIG.MAX_FILE_BYTES) {
            throw new Error(`File exceeds ${Math.round(CONFIG.MAX_FILE_BYTES / 1048576)} MB limit.`);
        }
        return file.text();
    };

    /** Same-origin, no-redirect fetch with a size ceiling. */
    const fetchSameOriginText = async (url, maxBytes) => {
        const resp = await fetch(url, {
            method: 'GET',
            mode: 'same-origin',
            credentials: 'same-origin',
            redirect: 'error',
            cache: 'no-cache',
            referrerPolicy: 'no-referrer'
        });
        if (!resp.ok) {
            const err = new Error(`HTTP ${resp.status}`);
            err.status = resp.status;
            throw err;
        }
        const ctype = (resp.headers.get('content-type') || '').toLowerCase();
        if (ctype.includes('text/html')) throw new Error('Server returned HTML, not JSON.');
        const declared = Number(resp.headers.get('content-length'));
        if (Number.isFinite(declared) && declared > maxBytes) throw new Error('Response exceeds size limit.');
        const text = await resp.text();
        if (text.length > maxBytes) throw new Error('Response exceeds size limit.');
        return text;
    };

    // ---------------------------------------------------------------------
    // 2. GeoJSON validation & sanitisation (rebuilds a clean copy)
    // ---------------------------------------------------------------------
    function sanitizeProperties(props) {
        const out = {};
        if (!isPlainObject(props)) return out;
        let count = 0;
        for (const key of Object.keys(props)) {
            if (count >= CONFIG.MAX_PROPERTIES) break;
            if (FORBIDDEN_KEYS.has(key) || key.length === 0 || key.length > CONFIG.MAX_KEY_LENGTH) continue;
            const raw = props[key];
            let value;
            if (raw === null || typeof raw === 'boolean') value = raw;
            else if (typeof raw === 'number') value = Number.isFinite(raw) ? raw : null;
            else if (typeof raw === 'string') value = cleanText(raw, CONFIG.MAX_VALUE_LENGTH);
            else {
                // Nested objects/arrays are flattened to bounded text (never merged into objects).
                let json = '';
                try { json = JSON.stringify(raw); } catch (_) { json = ''; }
                value = cleanText(json, CONFIG.MAX_VALUE_LENGTH);
            }
            out[cleanText(key, CONFIG.MAX_KEY_LENGTH)] = value;
            count += 1;
        }
        return out;
    }

    function createGeoJSONSanitizer() {
        let positions = 0;

        const position = (p) => {
            if (!Array.isArray(p) || p.length < 2 || p.length > 4) throw new Error('Invalid coordinate.');
            const lng = p[0];
            const lat = p[1];
            if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) {
                throw new Error('Coordinates must be finite numbers.');
            }
            if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
                throw new Error('Coordinates out of WGS84 range (expected [longitude, latitude]).');
            }
            positions += 1;
            if (positions > CONFIG.MAX_POSITIONS) throw new Error('Too many coordinates in file.');
            const out = [lng, lat];
            if (p.length > 2 && typeof p[2] === 'number' && Number.isFinite(p[2])) out.push(p[2]);
            return out;
        };

        const list = (arr, fn, min) => {
            if (!Array.isArray(arr) || arr.length < min) throw new Error('Invalid coordinate array.');
            return arr.map(fn);
        };

        const geometry = (g, depth) => {
            if (g === null) return null;
            if (!isPlainObject(g) || !GEOMETRY_TYPES.has(g.type)) throw new Error('Unsupported geometry type.');
            const c = g.coordinates;
            switch (g.type) {
                case 'Point': return { type: 'Point', coordinates: position(c) };
                case 'MultiPoint': return { type: 'MultiPoint', coordinates: list(c, position, 1) };
                case 'LineString': return { type: 'LineString', coordinates: list(c, position, 2) };
                case 'MultiLineString':
                    return { type: 'MultiLineString', coordinates: list(c, (l) => list(l, position, 2), 1) };
                case 'Polygon':
                    return { type: 'Polygon', coordinates: list(c, (r) => list(r, position, 4), 1) };
                case 'MultiPolygon':
                    return { type: 'MultiPolygon', coordinates: list(c, (poly) => list(poly, (r) => list(r, position, 4), 1), 1) };
                case 'GeometryCollection':
                    if (depth >= CONFIG.MAX_GEOMETRY_NESTING) throw new Error('GeometryCollection nested too deeply.');
                    return { type: 'GeometryCollection', geometries: list(g.geometries, (x) => geometry(x, depth + 1), 1) };
                default: throw new Error('Unsupported geometry type.');
            }
        };

        const feature = (f) => {
            if (!isPlainObject(f) || f.type !== 'Feature') throw new Error('Invalid Feature.');
            return { type: 'Feature', properties: sanitizeProperties(f.properties), geometry: geometry(f.geometry, 0) };
        };

        return (input) => {
            if (!isPlainObject(input)) throw new Error('GeoJSON root must be an object.');
            let features;
            if (input.type === 'FeatureCollection') {
                if (!Array.isArray(input.features)) throw new Error('FeatureCollection has no features array.');
                if (input.features.length > CONFIG.MAX_FEATURES) throw new Error(`More than ${CONFIG.MAX_FEATURES} features.`);
                features = input.features.map(feature);
            } else if (input.type === 'Feature') {
                features = [feature(input)];
            } else if (GEOMETRY_TYPES.has(input.type)) {
                features = [{ type: 'Feature', properties: {}, geometry: geometry(input, 0) }];
            } else {
                throw new Error('Not a GeoJSON object.');
            }
            features = features.filter((f) => f.geometry !== null);
            if (features.length === 0) throw new Error('GeoJSON contains no geometry.');
            return { type: 'FeatureCollection', features };
        };
    }

    /** Parse text -> sanitised FeatureCollection. Throws with a user-safe message. */
    function parseGeoJSONText(text) {
        let parsed;
        try { parsed = JSON.parse(text); } catch (_) { throw new Error('File is not valid JSON.'); }
        return createGeoJSONSanitizer()(parsed);
    }

    // ---------------------------------------------------------------------
    // 3. Map & layer initialization
    // ---------------------------------------------------------------------
    const map = L.map('map').setView([38.00, -94.00], 5);
    const drawnItems = new L.FeatureGroup().addTo(map);

    // Custom panes: base GeoJSON sits above tiles but below drawn objects; overlays sit just below drawn objects.
    map.createPane('customBasePane').style.zIndex = '250';
    map.createPane('customOverlayPane').style.zIndex = '350';

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenTopoMap'
    });

    const builtInBaseLayers = { Streets: osm, Topography: topo };
    const layerControl = L.control.layers(builtInBaseLayers, {}).addTo(map);
    L.control.browserPrint({ title: 'Print Current Map', documentTitle: 'Site Export' }).addTo(map);

    // ---------------------------------------------------------------------
    // 4. Geoman drawing configuration (existing behaviour)
    // ---------------------------------------------------------------------
    map.pm.addControls({
        position: 'topleft',
        drawCircleMarker: false,
        rotateMode: false,
        cutPolygon: false
    });

    map.on('pm:create', (e) => {
        const layer = e.layer;
        drawnItems.addLayer(layer);

        layer.feature = layer.feature || { type: 'Feature', properties: {} };
        layer.feature.properties = layer.feature.properties || {};
        layer.feature.properties.name = layer.feature.properties.name || `Object ${L.stamp(layer)}`;
        layer.feature.properties.comments = layer.feature.properties.comments || '';
        layer.feature.properties.id = L.stamp(layer);

        setupPopup(layer);
        updateTable();
    });

    map.on('pm:edit', () => updateTable());
    drawnItems.on('pm:edit', () => updateTable());
    map.on('pm:remove', (e) => {
        if (e.layer && drawnItems.hasLayer(e.layer)) {
            drawnItems.removeLayer(e.layer);
            updateTable();
        }
    });

    const geomanBusy = () => {
        try {
            return map.pm.globalDrawModeEnabled() || map.pm.globalEditModeEnabled() ||
                map.pm.globalRemovalModeEnabled() || map.pm.globalDragModeEnabled();
        } catch (_) {
            return false;
        }
    };

    // ---------------------------------------------------------------------
    // 5. Drawn-object metadata & UI (DOM-built; no innerHTML with data)
    // ---------------------------------------------------------------------
    const layerTypeLabel = (layer) => (layer instanceof L.Polygon ? 'Area' : layer instanceof L.Polyline ? 'Line' : 'Point');

    function makeButton(text, className, handler) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = className;
        btn.textContent = text;
        btn.addEventListener('click', handler);
        return btn;
    }

    function setupPopup(layer) {
        const props = layer.feature.properties;

        const content = document.createElement('div');
        content.className = 'popup-form';

        const nameLabel = document.createElement('label');
        nameLabel.textContent = 'Object Name:';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.maxLength = 200;
        nameInput.value = cleanText(props.name, 200);
        nameLabel.appendChild(nameInput);

        const commentLabel = document.createElement('label');
        commentLabel.textContent = 'Security Comments:';
        const commentInput = document.createElement('textarea');
        commentInput.rows = 3;
        commentInput.maxLength = 5000;
        commentInput.value = cleanText(props.comments, 5000);
        commentLabel.appendChild(commentInput);

        const actions = document.createElement('div');
        actions.className = 'popup-actions';
        actions.appendChild(makeButton('Save', 'btn-save', () => {
            layer.feature.properties.name = cleanText(nameInput.value, 200);
            layer.feature.properties.comments = cleanText(commentInput.value, 5000);
            layer.closePopup();
            updateTable();
        }));
        actions.appendChild(makeButton('Delete', 'btn-delete-lg', () => deleteObject(layer)));

        content.append(nameLabel, commentLabel, actions);

        // Refresh field values each time the popup opens (table edits / imports may change them).
        layer.on('popupopen', () => {
            nameInput.value = cleanText(layer.feature.properties.name, 200);
            commentInput.value = cleanText(layer.feature.properties.comments, 5000);
        });
        layer.bindPopup(content, { minWidth: 200 });
    }

    function deleteObject(layer) {
        if (!layer || !drawnItems.hasLayer(layer)) return;
        if (window.confirm('Delete this map object and all associated metadata?')) {
            drawnItems.removeLayer(layer);
            updateTable();
        }
    }

    function zoomToObject(layer) {
        if (!layer) return;
        if (layer instanceof L.Marker) {
            map.setView(layer.getLatLng(), 16);
        } else if (typeof layer.getBounds === 'function') {
            map.fitBounds(layer.getBounds());
        }
        layer.openPopup();
    }

    function updateTable() {
        const tbody = document.querySelector('#object-table tbody');
        tbody.replaceChildren();

        drawnItems.eachLayer((layer) => {
            const props = (layer.feature && layer.feature.properties) || {};
            const row = document.createElement('tr');

            const typeCell = document.createElement('td');
            const strong = document.createElement('strong');
            strong.textContent = layerTypeLabel(layer);
            typeCell.appendChild(strong);

            const nameCell = document.createElement('td');
            nameCell.textContent = cleanText(props.name, 200);

            const actionCell = document.createElement('td');
            const wrap = document.createElement('div');
            wrap.className = 'action-buttons';
            wrap.append(
                makeButton('Zoom', 'btn-zoom', () => zoomToObject(layer)),
                makeButton('Del', 'btn-delete', () => deleteObject(layer))
            );
            actionCell.appendChild(wrap);

            row.append(typeCell, nameCell, actionCell);
            tbody.appendChild(row);
        });
    }

    // ---------------------------------------------------------------------
    // 6. Drawn-object import / export (existing formats retained)
    // ---------------------------------------------------------------------
    const today = () => new Date().toISOString().slice(0, 10);

    function exportGeoJSON() {
        const data = drawnItems.toGeoJSON();
        downloadBlob(JSON.stringify(data, null, 2), 'application/json', `GIS_Export_${today()}.geojson`);
    }

    /** RFC 4180 quoting + CSV/formula-injection neutralisation (OWASP CSV Injection). */
    const csvCell = (value) => {
        let s = value === null || value === undefined ? '' : String(value);
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
    };

    function exportCSV() {
        const lines = ['Type,Name,Comments,Coordinates'];
        drawnItems.eachLayer((layer) => {
            const props = (layer.feature && layer.feature.properties) || {};
            const geo = layer.toGeoJSON();
            const coords = geo && geo.geometry ? JSON.stringify(geo.geometry.coordinates).replace(/,/g, '|') : '';
            lines.push([layerTypeLabel(layer), props.name, props.comments, coords].map(csvCell).join(','));
        });
        downloadBlob(`${lines.join('\n')}\n`, 'text/csv', `Inventory_Summary_${today()}.csv`);
    }

    async function importGeoJSON(event) {
        const input = event.target;
        const file = input.files && input.files[0];
        try {
            const data = parseGeoJSONText(await readFileText(file));
            L.geoJSON(data, {
                onEachFeature: (feature, layer) => {
                    layer.feature = feature;
                    feature.properties.name = cleanText(feature.properties.name, 200) || 'Imported Object';
                    feature.properties.comments = cleanText(feature.properties.comments, 5000);
                    drawnItems.addLayer(layer);
                    setupPopup(layer);
                }
            });
            updateTable();
        } catch (err) {
            window.alert(`Error importing GeoJSON: ${err.message}`);
        } finally {
            input.value = ''; // allow re-importing the same file
        }
    }

    // ---------------------------------------------------------------------
    // 7. Custom base map / overlay layers
    // ---------------------------------------------------------------------
    /** id -> { id, name, role, source, layer, bounds } */
    const customLayers = new Map();
    let customLayerSeq = 0;

    const listEl = document.getElementById('custom-layer-list');

    function uniqueLayerName(rawName) {
        const base = cleanText(rawName, CONFIG.MAX_NAME_LENGTH).replace(/[^\p{L}\p{N} _.()\-]/gu, '').trim() || 'Custom Layer';
        const taken = new Set(Object.keys(builtInBaseLayers));
        customLayers.forEach((entry) => taken.add(entry.name));
        let name = base;
        let n = 2;
        while (taken.has(name)) { name = `${base} (${n})`; n += 1; }
        return name;
    }

    function sanitizeStyle(style, fallbackColor) {
        const s = isPlainObject(style) ? style : {};
        const color = isSafeColor(s.color) ? s.color : fallbackColor;
        return {
            color,
            weight: clampNumber(s.weight, 0, 10, 2),
            opacity: clampNumber(s.opacity, 0, 1, 0.9),
            fillColor: isSafeColor(s.fillColor) ? s.fillColor : color,
            fillOpacity: clampNumber(s.fillOpacity, 0, 1, 0.25)
        };
    }

    /** Read-only properties popup built entirely with textContent. */
    function buildPropertyPopup(layerName, props) {
        const wrap = document.createElement('div');
        wrap.className = 'feature-info';
        const title = document.createElement('strong');
        title.textContent = layerName;
        wrap.appendChild(title);

        const keys = Object.keys(props || {});
        if (keys.length === 0) {
            const p = document.createElement('p');
            p.textContent = 'No attributes.';
            wrap.appendChild(p);
            return wrap;
        }
        const table = document.createElement('table');
        keys.slice(0, CONFIG.POPUP_PROPERTY_ROWS).forEach((k) => {
            const tr = document.createElement('tr');
            const th = document.createElement('th');
            th.scope = 'row';
            th.textContent = k;
            const td = document.createElement('td');
            td.textContent = cleanText(props[k], 300);
            tr.append(th, td);
            table.appendChild(tr);
        });
        wrap.appendChild(table);
        if (keys.length > CONFIG.POPUP_PROPERTY_ROWS) {
            const more = document.createElement('p');
            more.textContent = `+${keys.length - CONFIG.POPUP_PROPERTY_ROWS} more attributes`;
            wrap.appendChild(more);
        }
        return wrap;
    }

    function buildGeoJSONLayer(data, name, role, style, attribution) {
        const pane = role === 'base' ? 'customBasePane' : 'customOverlayPane';
        return L.geoJSON(data, {
            pane,
            pmIgnore: true,          // never editable/removable by Geoman tools
            snapIgnore: true,
            attribution: attribution ? escapeHtml(cleanText(attribution, 200)) : undefined,
            style: () => style,
            pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
                pane, radius: 4, pmIgnore: true, snapIgnore: true, ...style, fillOpacity: Math.max(style.fillOpacity, 0.6)
            }),
            onEachFeature: (feature, layer) => {
                layer.on('click', (e) => {
                    if (geomanBusy()) return;
                    L.popup({ maxWidth: 320 })
                        .setLatLng(e.latlng)
                        .setContent(buildPropertyPopup(name, feature.properties))
                        .openOn(map);
                });
            }
        });
    }

    function buildTileLayer(template, entry) {
        const minZoom = Math.round(clampNumber(entry.minZoom, 0, 22, 0));
        const maxZoom = Math.round(clampNumber(entry.maxZoom, minZoom, 22, 19));
        const maxNativeZoom = Math.round(clampNumber(entry.maxNativeZoom, minZoom, maxZoom, maxZoom));
        const opts = {
            minZoom,
            maxZoom,
            maxNativeZoom,
            attribution: entry.attribution ? escapeHtml(cleanText(entry.attribution, 200)) : '',
            pmIgnore: true
        };
        if (entry.role === 'overlay') opts.pane = 'customOverlayPane';
        const b = entry.bounds;
        if (Array.isArray(b) && b.length === 4 && b.every((n) => typeof n === 'number' && Number.isFinite(n))) {
            const [west, south, east, north] = b;
            if (west >= -180 && east <= 180 && south >= -90 && north <= 90 && west < east && south < north) {
                opts.bounds = L.latLngBounds([south, west], [north, east]);
            }
        }
        return L.tileLayer(template, opts);
    }

    function showBaseLayer(layer) {
        [...Object.values(builtInBaseLayers), ...[...customLayers.values()].filter((c) => c.role === 'base').map((c) => c.layer)]
            .forEach((l) => { if (l !== layer && map.hasLayer(l)) map.removeLayer(l); });
        if (!map.hasLayer(layer)) layer.addTo(map);
    }

    function registerCustomLayer({ name, role, source, layer, bounds, activate }) {
        if (customLayers.size >= CONFIG.MAX_CUSTOM_LAYERS) {
            throw new Error(`Custom layer limit (${CONFIG.MAX_CUSTOM_LAYERS}) reached. Remove a layer first.`);
        }
        customLayerSeq += 1;
        const id = `cl-${customLayerSeq}`;
        const entry = { id, name, role, source, layer, bounds };
        customLayers.set(id, entry);

        // Leaflet's layer control renders names with innerHTML -> always escape.
        if (role === 'base') layerControl.addBaseLayer(layer, escapeHtml(name));
        else layerControl.addOverlay(layer, escapeHtml(name));

        if (activate) {
            if (role === 'base') showBaseLayer(layer);
            else layer.addTo(map);
            if (bounds && bounds.isValid()) map.fitBounds(bounds);
        }
        renderCustomLayerList();
        return entry;
    }

    function removeCustomLayer(id) {
        const entry = customLayers.get(id);
        if (!entry) return;
        const wasActiveBase = entry.role === 'base' && map.hasLayer(entry.layer);
        if (map.hasLayer(entry.layer)) map.removeLayer(entry.layer);
        layerControl.removeLayer(entry.layer);
        customLayers.delete(id);
        if (wasActiveBase) osm.addTo(map); // never leave the map without a base layer
        renderCustomLayerList();
        setStatus(`Removed layer "${entry.name}".`);
    }

    function renderCustomLayerList() {
        listEl.replaceChildren();
        if (customLayers.size === 0) {
            const li = document.createElement('li');
            li.className = 'empty';
            li.textContent = 'No custom layers loaded.';
            listEl.appendChild(li);
            return;
        }
        customLayers.forEach((entry) => {
            const li = document.createElement('li');

            const info = document.createElement('div');
            info.className = 'layer-info';
            const nameSpan = document.createElement('span');
            nameSpan.className = 'layer-name';
            nameSpan.textContent = entry.name;
            nameSpan.title = entry.name;
            const meta = document.createElement('span');
            meta.className = 'layer-meta';
            meta.textContent = `${entry.role === 'base' ? 'Base' : 'Overlay'} \u00b7 ${entry.source}`;
            info.append(nameSpan, meta);

            const actions = document.createElement('div');
            actions.className = 'action-buttons';
            actions.append(
                makeButton('Show', 'btn-zoom', () => {
                    if (entry.role === 'base') showBaseLayer(entry.layer);
                    else if (!map.hasLayer(entry.layer)) entry.layer.addTo(map);
                }),
                makeButton('Zoom', 'btn-zoom', () => {
                    if (entry.bounds && entry.bounds.isValid()) map.fitBounds(entry.bounds);
                    else setStatus(`"${entry.name}" has no known extent.`);
                }),
                makeButton('Remove', 'btn-delete', () => removeCustomLayer(entry.id))
            );
            li.append(info, actions);
            listEl.appendChild(li);
        });
    }

    // ---- 7a. Upload a GeoJSON file as a base map or overlay ----
    async function uploadCustomLayer(event) {
        const input = event.target;
        const file = input.files && input.files[0];
        try {
            if (!file) return;
            if (!/\.(geo)?json$/i.test(file.name)) throw new Error('Only .geojson or .json files are accepted.');
            setStatus(`Loading "${cleanText(file.name, 120)}"...`);
            const data = parseGeoJSONText(await readFileText(file));
            const role = document.getElementById('custom-layer-role').value === 'overlay' ? 'overlay' : 'base';
            const colorValue = document.getElementById('custom-layer-color').value;
            const style = sanitizeStyle({ color: colorValue }, '#3b6ea5');
            const name = uniqueLayerName(file.name.replace(/\.(geo)?json$/i, ''));
            const layer = buildGeoJSONLayer(data, name, role, style, '');
            registerCustomLayer({ name, role, source: 'upload', layer, bounds: layer.getBounds(), activate: true });
            setStatus(`Loaded "${name}" (${data.features.length} features) as ${role === 'base' ? 'base map' : 'overlay'}. Uploaded layers last for this session only.`);
        } catch (err) {
            setStatus(`Upload failed: ${err.message}`, true);
        } finally {
            input.value = '';
        }
    }

    // ---- 7b. Server-side layers from basemaps/manifest.json ----
    const SAFE_PATH = /^[A-Za-z0-9_\-][A-Za-z0-9_.\-/]*$/;

    /**
     * Resolve a manifest path to an absolute same-origin URL inside basemaps/.
     * Rejects schemes, absolute paths, traversal, encoded characters and odd characters.
     */
    function resolveBasemapPath(rawPath, isTileTemplate) {
        if (typeof rawPath !== 'string' || rawPath.length === 0 || rawPath.length > CONFIG.MAX_PATH_LENGTH) {
            throw new Error('missing or overlong path');
        }
        if (isTileTemplate && !(rawPath.includes('{z}') && rawPath.includes('{x}') && rawPath.includes('{y}'))) {
            throw new Error('tile path must contain {z}, {x} and {y}');
        }
        const probe = isTileTemplate ? rawPath.replace(/\{[zxy]\}/g, '0') : rawPath;
        if (!SAFE_PATH.test(probe)) throw new Error('path contains disallowed characters');
        if (probe.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) {
            throw new Error('path traversal or empty segment');
        }
        const extOk = isTileTemplate ? /\.(png|jpe?g|webp)$/i.test(probe) : /\.(geo)?json$/i.test(probe);
        if (!extOk) throw new Error('file extension not allowed');

        const base = new URL(CONFIG.BASEMAP_DIR, document.baseURI);
        const resolved = new URL(probe, base);
        if (resolved.origin !== base.origin || !resolved.pathname.startsWith(base.pathname)) {
            throw new Error('path escapes the basemaps folder');
        }
        return isTileTemplate ? base.href + rawPath : resolved.href;
    }

    let serverLoadInProgress = false;

    async function loadServerLayers(isStartup) {
        if (serverLoadInProgress) return;
        if (!/^https?:$/.test(window.location.protocol)) {
            setStatus('Server layers need the app to be served over HTTP(S). GeoJSON uploads still work.');
            return;
        }
        serverLoadInProgress = true;
        const reloadBtn = document.getElementById('btn-reload-server-layers');
        reloadBtn.disabled = true;

        try {
            // Drop previously loaded server layers so a reload reflects the current manifest.
            [...customLayers.values()].filter((c) => c.source === 'server').forEach((c) => removeCustomLayer(c.id));

            let manifest;
            try {
                const manifestUrl = new URL(CONFIG.BASEMAP_DIR + CONFIG.MANIFEST_FILE, document.baseURI).href;
                manifest = JSON.parse(await fetchSameOriginText(manifestUrl, CONFIG.MAX_MANIFEST_BYTES));
            } catch (err) {
                if (err.status === 404) {
                    setStatus(isStartup ? 'No server layer manifest found (basemaps/manifest.json).' : 'basemaps/manifest.json not found.');
                } else {
                    setStatus(`Could not load basemaps/manifest.json: ${err.message}`, true);
                }
                return;
            }

            const entries = isPlainObject(manifest) && Array.isArray(manifest.layers) ? manifest.layers : null;
            if (!entries) {
                setStatus('basemaps/manifest.json must contain a "layers" array.', true);
                return;
            }

            let loaded = 0;
            const problems = [];
            for (const [index, raw] of entries.slice(0, CONFIG.MAX_MANIFEST_ENTRIES).entries()) {
                const label = isPlainObject(raw) && typeof raw.name === 'string' ? cleanText(raw.name, CONFIG.MAX_NAME_LENGTH) : `entry ${index + 1}`;
                try {
                    if (!isPlainObject(raw)) throw new Error('entry is not an object');
                    const type = raw.type;
                    const role = raw.role === 'overlay' ? 'overlay' : 'base';
                    const name = uniqueLayerName(raw.name || `Server Layer ${index + 1}`);
                    const activate = raw.default === true;

                    if (type === 'geojson') {
                        const url = resolveBasemapPath(raw.path, false);
                        const data = parseGeoJSONText(await fetchSameOriginText(url, CONFIG.MAX_FILE_BYTES));
                        const style = sanitizeStyle(raw.style, '#3b6ea5');
                        const layer = buildGeoJSONLayer(data, name, role, style, raw.attribution);
                        registerCustomLayer({ name, role, source: 'server', layer, bounds: layer.getBounds(), activate });
                    } else if (type === 'tiles') {
                        const template = resolveBasemapPath(raw.path, true);
                        const layer = buildTileLayer(template, { ...raw, role });
                        const bounds = layer.options.bounds || null;
                        registerCustomLayer({ name, role, source: 'server', layer, bounds, activate });
                    } else {
                        throw new Error('type must be "geojson" or "tiles"');
                    }
                    loaded += 1;
                } catch (err) {
                    problems.push(`${label}: ${err.message}`);
                }
            }
            if (entries.length > CONFIG.MAX_MANIFEST_ENTRIES) {
                problems.push(`only the first ${CONFIG.MAX_MANIFEST_ENTRIES} manifest entries were processed`);
            }
            const summary = `Loaded ${loaded} server layer${loaded === 1 ? '' : 's'} from basemaps/.`;
            setStatus(problems.length ? `${summary} Skipped: ${problems.join('; ')}` : summary, problems.length > 0);
        } finally {
            serverLoadInProgress = false;
            reloadBtn.disabled = false;
        }
    }

    // ---------------------------------------------------------------------
    // 8. Event wiring (no inline handlers)
    // ---------------------------------------------------------------------
    document.getElementById('btn-export-geojson').addEventListener('click', exportGeoJSON);
    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-import-geojson').addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('importFile').addEventListener('change', importGeoJSON);

    document.getElementById('btn-upload-basemap').addEventListener('click', () => document.getElementById('basemapFile').click());
    document.getElementById('basemapFile').addEventListener('change', uploadCustomLayer);
    document.getElementById('btn-reload-server-layers').addEventListener('click', () => loadServerLayers(false));

    renderCustomLayerList();
    loadServerLayers(true);
})();
