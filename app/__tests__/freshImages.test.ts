import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';

import { freshImages } from '@/lib/freshImages';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));

const clear = jest.spyOn(Image, 'clearDiskCache');

describe('pictures after a new version', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clear.mockReset();
  });

  it('empties the store once', async () => {
    clear.mockResolvedValue(true);
    await freshImages();
    await freshImages();
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('tries again next time when it could not, and opens the app anyway', async () => {
    clear.mockRejectedValueOnce(new Error('busy')).mockResolvedValue(true);
    await freshImages();
    await freshImages();
    expect(clear).toHaveBeenCalledTimes(2);
  });
});
