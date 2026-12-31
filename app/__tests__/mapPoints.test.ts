import { cellSize, groupByPlace, inView, startRegion } from '@/features/search/mapPoints';

const at = (id: string, lat: number, lng: number) => ({ id, _geoloc: { lat, lng } });
const TEL_AVIV = at('ta', 32.08, 34.78);
const JAFFA = at('ja', 32.05, 34.75);
const HAIFA = at('ha', 32.79, 34.99);

describe('groupByPlace', () => {
  it('joins what would overlap when zoomed out, and splits it when zoomed in', () => {
    const all = [TEL_AVIV, JAFFA, HAIFA];
    const country = groupByPlace(all, cellSize(2.4));
    expect(country.map((p) => p.items.length).sort()).toEqual([1, 2]);
    expect(groupByPlace(all, cellSize(0.1))).toHaveLength(3);
  });

  it('keeps every listing, also those at the very same point', () => {
    const same = [at('a', 32.08, 34.78), at('b', 32.08, 34.78)];
    const [point, ...rest] = groupByPlace(same, cellSize(0.001));
    expect(rest).toEqual([]);
    expect(point?.items).toEqual(same);
    expect(point).toMatchObject({ lat: 32.08, lng: 34.78 });
  });

  it('keeps group sizes steady over small moves', () => {
    expect(cellSize(0.5)).toBe(cellSize(0.52));
  });
});

describe('startRegion', () => {
  it('opens on the search area, everything found, or Israel', () => {
    const area = { lat: 32.08, lng: 34.78, radiusKm: 25 };
    const near = startRegion([TEL_AVIV], area);
    expect(near).toMatchObject({ latitude: 32.08, longitude: 34.78 });
    // The whole circle fits.
    expect(near.latitudeDelta * 111).toBeGreaterThan(50);
    const anywhere = startRegion([TEL_AVIV, HAIFA], { ...area, radiusKm: null });
    expect(anywhere.latitude).toBeCloseTo((32.08 + 32.79) / 2);
    expect(anywhere.latitudeDelta).toBeGreaterThan(0.71);
    expect(startRegion([], null).latitudeDelta).toBeGreaterThan(4);
  });
});

it('draws what is on the map and just around it', () => {
  const region = { latitude: 32, longitude: 34.8, latitudeDelta: 0.2, longitudeDelta: 0.2 };
  expect(inView({ lat: 32.15, lng: 34.8 }, region)).toBe(true);
  expect(inView({ lat: 32.79, lng: 34.99 }, region)).toBe(false);
});
