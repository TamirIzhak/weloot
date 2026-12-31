import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { feel, useFeel } from '@/features/feel/feel';

const android = Haptics.performAndroidHapticsAsync as jest.Mock;
const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

beforeEach(() => {
  jest.clearAllMocks();
  useFeel.setState({ on: true });
});
afterEach(() => jest.restoreAllMocks());

describe('feel', () => {
  it('uses Android’s own touch feedback', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    feel('tick');
    feel('thud');
    feel('success');
    expect(android.mock.calls).toEqual([['clock-tick'], ['context-click'], ['confirm']]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('has another for "success" on an older Android, and never fails', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    android.mockRejectedValueOnce(new Error('unsupported')).mockRejectedValueOnce(new Error('no'));
    feel('success');
    await settle();
    expect(android.mock.calls).toEqual([['confirm'], ['long-press']]);
  });

  it('uses the iPhone’s kinds there', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    feel('tick');
    feel('thud');
    feel('success');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('medium');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(android).not.toHaveBeenCalled();
  });

  it('stays still when switched off', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    useFeel.getState().setOn(false);
    feel('success');
    expect(android).not.toHaveBeenCalled();
  });
});
