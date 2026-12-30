import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { FeedbackScreen } from '@/features/feedback/FeedbackScreen';

const mockSend = jest.fn();
jest.mock('@/features/feedback/feedbackApi', () => ({
  sendFeedback: (...args: unknown[]) => mockSend(...args),
  isFeedbackLimit: (error: { limit?: boolean }) => error.limit === true,
}));
jest.mock('@/features/listings/pickPhotos', () => ({
  pickPhotos: async () => [{ uri: 'shot', width: 10, height: 10 }],
}));
jest.mock('@/features/listings/photos', () => ({
  preparePhoto: async (uri: string) => `${uri}-small`,
  photoUrl: jest.fn(),
}));

const onDone = jest.fn();
const open = (uid?: string) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ToastProvider>
        <FeedbackScreen uid={uid} onDone={onDone} />
      </ToastProvider>
    </SafeAreaProvider>,
  );
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSend.mockResolvedValue(undefined);
});

describe('FeedbackScreen', () => {
  it('sends a bug with a screenshot and a way to answer', async () => {
    await open('me');
    await press('feedback-send');
    expect(mockSend).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('feedback-text'), ' The map is empty ');
    await fireEvent.changeText(screen.getByTestId('feedback-contact'), 'me@example.com');
    await press('feedback-photos');
    await press('feedback-send');
    expect(mockSend).toHaveBeenCalledWith({
      kind: 'bug',
      text: 'The map is empty',
      contact: 'me@example.com',
      uid: 'me',
      photos: ['shot-small'],
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('lets a guest write, without screenshots', async () => {
    await open();
    expect(screen.queryByTestId('feedback-photos')).toBeNull();
    await press('feedback-kind-idea');
    await fireEvent.changeText(screen.getByTestId('feedback-text'), 'Add board games');
    await press('feedback-send');
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'idea', uid: undefined, photos: [] }),
    );
  });

  it.each([
    [{ limit: true }, /a lot of messages today/],
    [{}, /couldn’t send/i],
  ])('keeps the text when it fails', async (error, message) => {
    mockSend.mockRejectedValue(error);
    await open('me');
    await fireEvent.changeText(screen.getByTestId('feedback-text'), 'The map is empty');
    await press('feedback-send');
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByDisplayValue('The map is empty')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });
});
