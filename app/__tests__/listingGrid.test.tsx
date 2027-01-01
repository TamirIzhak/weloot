import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  DEFAULT_DENSITY,
  gridLayout,
  nextDensity,
  useGridDensity,
} from '@/features/listings/grid/density';
import { DensityToggle, ListingGrid } from '@/features/listings/grid/ListingGrid';
import { ListingTile, type ListingTileData } from '@/features/listings/grid/ListingTile';
import { setPerfect } from '@/features/matches/perfect';

// The pinch gesture needs the native gesture runtime; its rule (nextDensity) is tested on its own.

const ITEM: ListingTileData = {
  id: 'l1',
  igdbGameId: 119133,
  gameTitle: 'Elden Ring',
  platform: 'ps5',
  coverImageId: 'co4jni',
  hasPhotos: true,
  condition: 'like_new',
  isForTrade: true,
  isForSale: true,
  askingPriceAgorot: 15000,
  areaName: 'Haifa',
  distanceKm: 3.4,
};

/** The image a tile shows, as given to expo-image. */
const shownImage = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  useGridDensity.setState({ density: DEFAULT_DENSITY, anchors: {} });
});

describe('density', () => {
  it('defaults to 2 per row', () => {
    expect(DEFAULT_DENSITY).toBe(2);
  });

  it('moves one step per pinch: out = fewer per row, in = more, small pinches ignored', () => {
    expect(nextDensity(2, 1.5)).toBe(1);
    expect(nextDensity(1, 2)).toBe(1);
    expect(nextDensity(2, 0.6)).toBe(3);
    expect(nextDensity(3, 0.2)).toBe(3);
    expect(nextDensity(2, 1.05)).toBe(2);
  });

  it('computes fixed tile and row sizes per density', () => {
    const two = gridLayout(358, 2, 12);
    expect(two.tileWidth).toBe(173);
    expect(two.rowHeight).toBeCloseTo((173 * 4) / 3 + 80 + 12);
    const three = gridLayout(358, 3, 12);
    expect(three.tileHeight).toBeCloseTo((three.tileWidth * 4) / 3);
    expect(gridLayout(358, 1, 12).tileHeight).toBe(132);
  });
});

describe('ListingTile', () => {
  it.each([1, 2, 3] as const)(
    'reads title, platform, condition, offer, photos and distance at density %i',
    async (density) => {
      await render(<ListingTile item={ITEM} density={density} width={170} />);
      expect(screen.getByTestId('listing-tile-l1').props.accessibilityLabel).toBe(
        'Elden Ring, PS5, Like new, Trade · ₪150, Real photos, Haifa, ~3 km',
      );
    },
  );

  it.each([
    [1, /PS5 · ~3 km · .?Haifa/],
    [2, /^PS5 · ~3 km/],
    [3, /^~3 km/],
  ] as const)('says where it is at density %i, and never its condition', async (density, where) => {
    await render(<ListingTile item={ITEM} density={density} width={170} />);
    expect(screen.getByText(where)).toBeTruthy();
    expect(screen.queryByText('Like new')).toBeNull();
  });

  it.each([1, 2, 3] as const)('has one special sign at a time at density %i', async (density) => {
    setPerfect(['l1']);
    const all = { ...ITEM, justListed: true, copies: 3, worksOn: 'ps5' as const };
    const { rerender } = await render(<ListingTile item={all} density={density} width={170} />);
    const special = () => screen.getAllByTestId(/^(perfect|copies|just-listed)-l1$/);
    expect(special().map((sign) => sign.props.testID as string)).toEqual(['perfect-l1']);
    expect(screen.getByTestId('works-l1')).toBeTruthy();
    await act(async () => setPerfect([]));
    await rerender(<ListingTile item={all} density={density} width={170} />);
    expect(special().map((sign) => sign.props.testID as string)).toEqual(['copies-l1']);
  });

  it('says it is new within a day of being listed', async () => {
    const { rerender } = await render(
      <ListingTile item={{ ...ITEM, justListed: true }} density={2} width={170} />,
    );
    expect(screen.getByText('New')).toBeTruthy();
    await rerender(<ListingTile item={ITEM} density={2} width={170} />);
    expect(screen.queryByText('New')).toBeNull();
  });

  it('shows the title as text at 1 and 2 per row, and only the cover at 3', async () => {
    const { rerender } = await render(<ListingTile item={ITEM} density={2} width={170} />);
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    await rerender(<ListingTile item={ITEM} density={3} width={110} />);
    expect(screen.queryByText('Elden Ring')).toBeNull();
    expect(screen.getByText('₪150')).toBeTruthy();
  });

  it.each([1, 2, 3] as const)(
    'marks a perfect match at %i per row, and only that',
    async (density) => {
      setPerfect(['l1']);
      const view = await render(<ListingTile item={ITEM} density={density} width={170} />);
      expect(screen.getByTestId('perfect-l1')).toBeTruthy();
      expect(screen.getByLabelText(/perfect match/)).toBeTruthy();
      await view.rerender(
        <ListingTile item={{ ...ITEM, id: 'l2' }} density={density} width={170} />,
      );
      expect(screen.queryByTestId('perfect-l2')).toBeNull();
      // Nothing to swap for when it's only for sale.
      await view.rerender(
        <ListingTile item={{ ...ITEM, isForTrade: false }} density={density} width={170} />,
      );
      expect(screen.queryByTestId('perfect-l1')).toBeNull();
      setPerfect([]);
    },
  );

  it('reports a tap', async () => {
    const onPress = jest.fn();
    await render(<ListingTile item={ITEM} density={2} width={170} onPress={onPress} />);
    await fireEvent.press(screen.getByTestId('listing-tile-l1'));
    expect(onPress).toHaveBeenCalledWith(ITEM);
  });
});

describe('DensityToggle and ListingGrid', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ ...ITEM, id: `l${i}` }));

  it('switches density from the toggle, and the grid follows', async () => {
    await render(
      <>
        <DensityToggle />
        <ListingGrid items={items} />
      </>,
    );
    expect(screen.getByTestId('density-2').props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(screen.getByTestId('density-3'));
    expect(useGridDensity.getState().density).toBe(3);
    expect(screen.getByTestId('density-3').props.accessibilityState).toMatchObject({
      checked: true,
    });
    // Cover-only tiles: the offer is shown, the title is only read by screen readers.
    expect(screen.queryAllByText(/^Elden Ring/)).toHaveLength(0);
    expect(screen.getAllByText('₪150').length).toBeGreaterThan(0);
  });

  it('remembers only the density, not the scroll anchor', () => {
    const persist = (
      useGridDensity as unknown as {
        persist: { getOptions: () => { partialize: (s: object) => object } };
      }
    ).persist;
    expect(
      persist.getOptions().partialize({ density: 3, anchors: { a: 'l40' }, setDensity: jest.fn() }),
    ).toEqual({
      density: 3,
    });
  });

  it('reopens near the same item after a density change', async () => {
    await render(
      <>
        <DensityToggle />
        <ListingGrid items={items} />
      </>,
    );
    // Scrolled to the row that starts with item 6 (row 3 at 2 per row).
    await act(() =>
      screen
        .getByTestId('listing-grid')
        .props.onViewableItemsChanged({ viewableItems: [{ item: { items: items.slice(6, 8) } }] }),
    );
    await fireEvent.press(screen.getByTestId('density-3'));
    expect(screen.getByTestId('listing-grid').props.initialScrollIndex).toBe(2);
  });

  it('puts more listings under a line of their own, each row at its place', async () => {
    await render(
      <ListingGrid
        items={items.slice(0, 3)}
        more={{ items: items.slice(3, 6), title: 'More games', body: 'Not what you searched for' }}
      />,
    );
    const { data, getItemLayout } = screen.getByTestId('listing-grid').props as {
      data: { items: { id: string }[] }[];
      getItemLayout: (data: unknown, index: number) => { length: number; offset: number };
    };
    // Two rows found, the line, then two rows of the rest: they never share a row.
    expect(data.map((row) => row.items.map((item) => item.id))).toEqual([
      ['l0', 'l1'],
      ['l2'],
      [],
      ['l3', 'l4'],
      ['l5'],
    ]);
    expect(screen.getByText('More games')).toBeTruthy();
    for (let i = 1; i < data.length; i++) {
      const before = getItemLayout(data, i - 1);
      expect(getItemLayout(data, i).offset).toBeCloseTo(before.offset + before.length);
    }
  });

  it('does not jump to where it was looked at when its contents grow', async () => {
    const view = await render(<ListingGrid items={items} header={<></>} />);
    await act(() =>
      screen
        .getByTestId('listing-grid')
        .props.onViewableItemsChanged({ viewableItems: [{ item: { items: items.slice(4, 6) } }] }),
    );
    await view.rerender(<ListingGrid items={[...items]} header={<></>} />);
    expect(screen.getByTestId('listing-grid').props.initialScrollIndex).toBe(0);
  });

  it("does not start a new grid at another grid's position, and forgets a closed grid", async () => {
    useGridDensity.setState({ anchors: { other: 'l9' } });
    const { unmount } = await render(<ListingGrid items={items} />);
    expect(screen.getByTestId('listing-grid').props.initialScrollIndex).toBe(0);
    await act(() =>
      screen
        .getByTestId('listing-grid')
        .props.onViewableItemsChanged({ viewableItems: [{ item: { items: items.slice(4, 6) } }] }),
    );
    expect(Object.keys(useGridDensity.getState().anchors)).toHaveLength(2);
    await unmount();
    expect(useGridDensity.getState().anchors).toEqual({ other: 'l9' });
  });
});

describe("the owner's photo on a card", () => {
  it('shows its small copy instead of the cover', async () => {
    await render(
      <ListingTile
        item={{ ...ITEM, photoPath: 'listings/l1/0.jpg' }}
        density={2}
        width={170}
        onPress={jest.fn()}
      />,
    );
    await act(async () => undefined);
    expect(shownImage()).toContain('https://photos.test/listings/l1/0_s.jpg');
  });

  it('keeps the cover without a photo, or when it can’t be loaded', async () => {
    const { getDownloadURL } = jest.requireMock<{ getDownloadURL: jest.Mock }>(
      '@react-native-firebase/storage',
    );
    getDownloadURL.mockRejectedValueOnce(new Error('refused'));
    await render(
      <ListingTile
        item={{ ...ITEM, photoPath: 'listings/l1/0.jpg' }}
        density={2}
        width={170}
        onPress={jest.fn()}
      />,
    );
    await act(async () => undefined);
    expect(shownImage()).toContain('co4jni');
    expect(shownImage()).not.toContain('photos.test');
  });
});
