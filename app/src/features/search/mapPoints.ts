import { AREA_GRID_DEGREES, distanceKm } from '@weloot/shared';

/** Something with a place on the map (area level, ~1 km: never an address). */
type Placed = { _geoloc: { lat: number; lng: number } };
type Spot = { lat: number; lng: number };

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

/** A cover on the map, in points of the screen. */
export const COVER = { width: 42, height: 56 };
/** A game there's no room to show the cover of, until the map is closer. */
export const DOT = 16;
const GAP = 2;

/** From 0 to 1, always the same for the same text. */
function chance(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32;
}

/**
 * Where a listing stands on the map: a place of its own in its area, always the same one. Listings keep only their
 * area (~1 km), so those of one neighbourhood would all be on a single point. It says nothing about the real address:
 * it comes from the listing's ID alone.
 */
export function spotOf(id: string, { lat, lng }: Spot): Spot {
  const within = (key: string) => (chance(`${key}:${id}`) - 0.5) * AREA_GRID_DEGREES * 0.9;
  return { lat: lat + within('lat'), lng: lng + within('lng') };
}

export type Pin<T> = Spot & { item: T; kind: 'cover' | 'dot' };

/** A phone's width in points, near enough. */
const MAP_WIDTH = 390;
/** On the map a degree north is longer than one east, by this much in Israel. */
const NORTH = 1 / Math.cos((32 * Math.PI) / 180);
const KM_PER_DEGREE = 111;
/** A cover steps aside for another at most this far; further would be a wrong place. */
const ASIDE_KM = 3;
const AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => (n * Math.PI) / 4);

/** Whether there's room, looking only at what's close. */
function board() {
  type Box = { x: number; y: number; w: number; h: number };
  const SIDE = 64;
  const boxes = new Map<string, Box[]>();
  const key = (x: number, y: number) => `${Math.floor(x / SIDE)}_${Math.floor(y / SIDE)}`;
  return {
    free: ({ x, y, w, h }: Box) =>
      [-SIDE, 0, SIDE].every((dx) =>
        [-SIDE, 0, SIDE].every((dy) =>
          (boxes.get(key(x + dx, y + dy)) ?? []).every(
            (box) =>
              Math.abs(box.x - x) >= (box.w + w) / 2 || Math.abs(box.y - y) >= (box.h + h) / 2,
          ),
        ),
      ),
    put: (box: Box) => {
      const at = key(box.x, box.y);
      boxes.set(at, [...(boxes.get(at) ?? []), box]);
    },
  };
}

/**
 * Every game on the map, none on top of another and none grouped (owner, 2027-01-01): the first ones as covers, which
 * may step a little aside, and the rest as dots that become covers closer up. Depends on the zoom in steps and not on
 * where the map is, so nothing shifts while it's moved.
 */
export function placeGames<T extends Placed>(
  items: readonly T[],
  longitudeDelta: number,
): Pin<T>[] {
  // Rounded up: at most sparser than it has to be.
  const delta = 2 ** (Math.ceil(Math.log2(longitudeDelta) * 2) / 2);
  const east = MAP_WIDTH / delta;
  const north = east * NORTH;
  const aside = (KM_PER_DEGREE * 0.85 * COVER.width) / east <= ASIDE_KM;
  const taken = board();
  const place = (item: T, size: { w: number; h: number }, steps: readonly [number, number][]) => {
    const x = item._geoloc.lng * east;
    const y = item._geoloc.lat * north;
    for (const [dx, dy] of steps) {
      const box = { x: x + dx, y: y + dy, ...size };
      if (!taken.free(box)) continue;
      taken.put(box);
      return { lat: box.y / north, lng: box.x / east };
    }
    return null;
  };
  const w = COVER.width + GAP;
  const h = COVER.height + GAP;
  const beside: [number, number][] = aside
    ? AROUND.map((angle) => [Math.round(Math.cos(angle)) * w, Math.round(Math.sin(angle)) * h])
    : [];
  const pins: Pin<T>[] = [];
  const left: T[] = [];
  for (const item of items) {
    const spot = place(item, { w, h }, [[0, 0], ...beside]);
    if (spot) pins.push({ ...spot, item, kind: 'cover' });
    else left.push(item);
  }
  const rings: [number, number][] = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) =>
    AROUND.map((angle): [number, number] => [Math.cos(angle) * n * DOT, Math.sin(angle) * n * DOT]),
  );
  for (const item of left) {
    const spot = place(item, { w: DOT, h: DOT }, [[0, 0], ...rings]);
    if (spot) pins.push({ ...spot, item, kind: 'dot' });
  }
  return pins;
}

/** Whether a point is on the map or close by, so a small move already finds it drawn. */
export function inView(point: { lat: number; lng: number }, region: MapRegion): boolean {
  return (
    Math.abs(point.lat - region.latitude) <= region.latitudeDelta &&
    Math.abs(point.lng - region.longitude) <= region.longitudeDelta
  );
}

const ISRAEL: MapRegion = {
  latitude: 31.6,
  longitude: 34.95,
  latitudeDelta: 4.2,
  longitudeDelta: 2.4,
};
/** The map opens close enough to see about this many games. */
const OPENS_ON = 12;

/** What the map opens on: the nearest games around the viewer, or everything found, or all of Israel. */
export function startRegion(
  items: readonly Placed[],
  area: { lat: number; lng: number; radiusKm: number | null } | null,
): MapRegion {
  if (area && area.radiusKm !== null) {
    const far = items.map((i) => distanceKm(area, i._geoloc)).sort((a, b) => a - b);
    const reach = Math.min(area.radiusKm, far[Math.min(far.length, OPENS_ON) - 1] ?? Infinity);
    const delta = Math.max(0.05, (reach * 2.4) / KM_PER_DEGREE);
    return {
      latitude: area.lat,
      longitude: area.lng,
      latitudeDelta: delta,
      longitudeDelta: delta,
    };
  }
  if (items.length === 0) return ISRAEL;
  const lats = items.map((i) => i._geoloc.lat);
  const lngs = items.map((i) => i._geoloc.lng);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max(0.05, (north - south) * 1.3),
    longitudeDelta: Math.max(0.05, (east - west) * 1.3),
  };
}
