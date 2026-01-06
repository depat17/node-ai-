// Zone types: free | rent | forbidden
// Zone shape (stored in Supabase as `shape` JSON):
// - Polygon: { "kind": "polygon", "coordinates": [[lng,lat], [lng,lat], ...] } (closed or unclosed)
// - Circle:  { "kind": "circle", "center": [lng,lat], "radius_m": 500 }

function normalizeRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return [];
  const pts = ring.map((p) => [Number(p[0]), Number(p[1])]);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    pts.push(first);
  }
  return pts;
}

// Ray-casting point-in-polygon for a single ring.
function pointInPolygon(lng, lat, ring) {
  const pts = normalizeRing(ring);
  if (pts.length < 4) return false;

  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];

    const intersects =
      (yi > lat) !== (yj > lat) &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;

    if (intersects) inside = !inside;
  }
  return inside;
}

function haversineMeters(lng1, lat1, lng2, lat2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function zoneContainsLngLat(zone, lng, lat) {
  const shape = zone?.shape;
  if (!shape) return false;

  if (shape.kind === "polygon") {
    return pointInPolygon(lng, lat, shape.coordinates);
  }

  if (shape.kind === "circle") {
    const [clng, clat] = shape.center ?? [];
    const radius = Number(shape.radius_m);
    if (!Number.isFinite(clng) || !Number.isFinite(clat) || !Number.isFinite(radius))
      return false;
    return haversineMeters(lng, lat, clng, clat) <= radius;
  }

  return false;
}

// Priority when multiple zones match:
// forbidden > rent > free
export function evaluateZonesAtLngLat(zones, lng, lat) {
  const matches = (zones ?? []).filter((z) => zoneContainsLngLat(z, lng, lat));
  if (!matches.length) {
    return { decision: "allow", paidRequired: false, matchedZone: null };
  }

  const forbidden = matches.find((z) => z.type === "forbidden");
  if (forbidden) {
    return { decision: "block", paidRequired: false, matchedZone: forbidden };
  }

  const rent = matches.find((z) => z.type === "rent");
  if (rent) {
    return { decision: "allow", paidRequired: true, matchedZone: rent };
  }

  const free = matches.find((z) => z.type === "free") ?? matches[0];
  return { decision: "allow", paidRequired: false, matchedZone: free };
}

