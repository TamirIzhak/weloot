import { distanceKm } from '@weloot/shared';

import { COVER, DOT, inView, placeGames, spotOf, startRegion } from '@/features/search/mapPoints';

const at = (id: string, lat: number, lng: number) => ({ id, _geoloc: { lat, lng } });
const TEL_AVIV = at('ta', 32.08, 34.78);
const HAIFA = at('ha', 32.79, 34.99);

describe('spotOf', () => {
  it('gives listings of one area places of their own in it, always the same', () => {
    const area = { lat: 32.08, lng: 34.78 };
    const spots = Array.from({ length: 50 }, (_, i) => spotOf(`listing${i}`, area));
    expect(new Set(spots.map(({ lat, lng }) => `${lat}_${lng}`)).size).toBe(50);
    for (const spot of spots) {
      expect(Math.abs(spot.lat - area.lat)).toBeLessThan(0.005);
      expect(Math.abs(spot.lng - area.lng)).toBeLessThan(0.005);
    }
    expect(spotOf('listing7', area)).toEqual(spots[7]);
  });
});

describe('placeGames', () => {
  const area = { lat: 32.08, lng: 34.78 };
  const crowd = Array.from({ length: 30 }, (_, i) => {
    const { lat, lng } = spotOf(`g${i}`, area);
    return at(`g${i}`, lat, lng);
  });
  const east = (delta: number) => 390 / delta;
  const overlap = (pins: ReturnType<typeof placeGames<(typeof crowd)[number]>>, delta: number) =>
    pins.some((a, i) =>
      pins.slice(i + 1).some((b) => {
        const w = a.kind === 'cover' && b.kind === 'cover' ? COVER.width : DOT;
        const h = a.kind === 'cover' && b.kind === 'cover' ? COVER.height : DOT;
        return (
          Math.abs(a.lng - b.lng) * east(delta) < w - 0.01 &&
          Math.abs(a.lat - b.lat) * east(delta) * 1.17 < h - 0.01
        );
      }),
    );

  it('shows every game of a busy neighbourhood, none on top of another', () => {
    for (const delta of [0.02, 0.05, 0.12]) {
      const pins = placeGames(crowd, delta);
      expect(pins).toHaveLength(crowd.length);
      expect(overlap(pins, delta)).toBe(false);
    }
  });

  it('turns dots into covers closer up', () => {
    const covers = (delta: number) =>
      placeGames(crowd, delta).filter((pin) => pin.kind === 'cover').length;
    expect(covers(0.02)).toBeGreaterThan(covers(0.1));
    expect(covers(0.1)).toBeGreaterThan(covers(2));
  });

  it('never moves a cover far from its place', () => {
    for (const delta of [0.05, 0.2, 0.5, 2]) {
      for (const pin of placeGames(crowd, delta)) {
        if (pin.kind !== 'cover') continue;
        expect(distanceKm(pin, pin.item._geoloc)).toBeLessThan(5);
      }
    }
  });

  it('shifts nothing over small moves', () => {
    expect(placeGames(crowd, 0.15)).toEqual(placeGames(crowd, 0.155));
  });
});

describe('startRegion', () => {
  it('opens on the games nearby, everything found, or Israel', () => {
    const area = { lat: 32.08, lng: 34.78, radiusKm: 25 };
    const near = startRegion([], area);
    expect(near).toMatchObject({ latitude: 32.08, longitude: 34.78 });
    // The whole circle fits.
    expect(near.latitudeDelta * 111).toBeGreaterThan(50);
    // Closer when there's enough nearby.
    expect(startRegion([TEL_AVIV, at('b', 32.1, 34.8)], area).latitudeDelta).toBeLessThan(0.1);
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
