/** Something with a place on the map (area level, ~1 km: never an address). */
type Placed = { _geoloc: { lat: number; lng: number } };

export type MapPoint<T> = { id: string; lat: number; lng: number; items: T[] };

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

/** How many groups fit across the map before their markers touch. */
const CELLS_ACROSS = 5;
/** Listings in one area share its point exactly, so nothing splits further than this (0.005\u00b0, about 500 m). */
const MIN_CELL = 0.005;

/** The size of a group, for how far the map is zoomed in: halves as you zoom, so groups don't shift on every move. */
export function cellSize(longitudeDelta: number): number {
  const wanted = Math.max(MIN_CELL, longitudeDelta / CELLS_ACROSS);
  return MIN_CELL * 2 ** Math.round(Math.log2(wanted / MIN_CELL));
}

/** Groups listings that would sit on top of each other into one marker, placed at their average. */
export function groupByPlace<T extends Placed>(items: readonly T[], cell: number): MapPoint<T>[] {
  const cells = new Map<string, T[]>();
  for (const item of items) {
    const { lat, lng } = item._geoloc;
    const id = `${Math.floor(lat / cell)}_${Math.floor(lng / cell)}`;
    const group = cells.get(id);
    if (group) group.push(item);
    else cells.set(id, [item]);
  }
  const average = (group: T[], of: (item: T) => number) =>
    group.reduce((sum, item) => sum + of(item), 0) / group.length;
  return [...cells].map(([id, group]) => ({
    id: `${cell}_${id}`,
    lat: average(group, (i) => i._geoloc.lat),
    lng: average(group, (i) => i._geoloc.lng),
    items: group,
  }));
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
const KM_PER_DEGREE = 111;

/** What the map opens on: the search area, or everything found, or all of Israel. */
export function startRegion(
  items: readonly Placed[],
  area: { lat: number; lng: number; radiusKm: number | null } | null,
): MapRegion {
  if (area && area.radiusKm !== null) {
    const delta = Math.max(0.05, (area.radiusKm * 2.2) / KM_PER_DEGREE);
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
