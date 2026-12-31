// SPDX-License-Identifier: MIT
// P19: lightweight schematic geographic outline for North America (contiguous US + Great Lakes),
// used strictly as a simplified backdrop for California Zephyr (1949), outside maps/basemap.json.
// Coordinates are low-resolution rounded coastline points for orientation only; never survey geometry.
export const SCHEMATIC_US_CREDIT = 'Simplified US coastline schematic, lat/lon graticule (studio vector outline)';

// Contiguous US simplified perimeter ([lat, lon])
const US_LAND = [
  [48.3, -124.7], [46.2, -124.1], [44.6, -124.1], [42.0, -124.3], [40.4, -124.4], [38.9, -123.7],
  [37.8, -122.5], [36.6, -121.9], [34.5, -120.5], [33.8, -118.4], [32.5, -117.1], [31.3, -111.0],
  [31.8, -106.5], [29.5, -104.2], [29.8, -101.4], [27.5, -99.5], [26.0, -97.2], [28.3, -96.5],
  [29.7, -94.0], [29.2, -90.0], [30.2, -88.0], [29.7, -85.0], [27.8, -82.7], [25.2, -80.4],
  [27.0, -80.1], [30.4, -81.4], [32.8, -79.9], [35.2, -75.5], [37.0, -76.0], [38.9, -74.9],
  [40.6, -74.0], [41.7, -70.0], [43.6, -70.2], [44.9, -67.0], [47.3, -68.3], [45.0, -71.5],
  [45.0, -74.8], [43.6, -76.2], [43.2, -79.0], [42.0, -83.1], [46.5, -84.4], [47.5, -88.0],
  [46.8, -92.1], [48.7, -95.1], [49.0, -104.0], [49.0, -117.0], [49.0, -122.8], [48.3, -124.7],
];

// Great Lakes simplified polygons (Superior, Michigan, Huron, Erie)
const GREAT_LAKES = [
  [[46.8, -92.1], [47.9, -90.0], [48.6, -88.0], [47.6, -85.0], [46.5, -84.6], [46.5, -87.5], [46.8, -92.1]],
  [[46.0, -86.6], [45.8, -84.8], [44.0, -86.4], [41.7, -87.5], [43.0, -87.9], [45.0, -87.5], [46.0, -86.6]],
  [[46.2, -83.8], [45.6, -81.4], [43.0, -82.4], [43.5, -83.6], [45.8, -84.4], [46.2, -83.8]],
  [[42.8, -79.0], [42.0, -83.1], [41.4, -82.7], [42.2, -80.2], [42.8, -79.0]],
];

/** Draw simplified US landmass, Great Lakes, and subtle lat/lon graticule inside window. */
export function drawSchematicUS(pen, window, geo, project, T, u) {
  const trace = (pts, close = true) => {
    pts.forEach(([lat, lon], i) => {
      const [x, y] = project(lat, lon);
      if (i) pen.L(x, y); else pen.M(x, y);
    });
    if (close) pen.Z();
  };
  pen.M(window.x, window.y); pen.L(window.x + window.w, window.y);
  pen.L(window.x + window.w, window.y + window.h); pen.L(window.x, window.y + window.h); pen.Z();
  pen.fill(T.water);
  trace(US_LAND, true);
  pen.fill(T.bg);
  trace(US_LAND, true);
  pen.stroke(T.roads[4], 0.22 * u);
  for (const lake of GREAT_LAKES) { trace(lake, true); pen.fill(T.water); }
  // Subtle schematic lat/lon graticule (every 5° lat, 10° lon)
  for (let lat = Math.ceil(geo.south / 5) * 5; lat <= geo.north; lat += 5) {
    const [x0, y0] = project(lat, geo.west), [x1, y1] = project(lat, geo.east);
    pen.M(x0, y0); pen.L(x1, y1);
  }
  for (let lon = Math.ceil(geo.west / 10) * 10; lon <= geo.east; lon += 10) {
    const [x0, y0] = project(geo.south, lon), [x1, y1] = project(geo.north, lon);
    pen.M(x0, y0); pen.L(x1, y1);
  }
  pen.stroke(T.roads[4], 0.1 * u);
}
