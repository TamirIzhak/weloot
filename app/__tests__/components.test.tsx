import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  AppErrorBoundary,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  stopAt,
  Text,
  ToastProvider,
  useToast,
  PriceTag,
} from '@/components';
import { thrown } from '@/components/Toast';
import { textClasses } from '@/components/Text';

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const mockReload = jest.fn(() => Promise.reject(new Error('not in development')));
jest.mock('expo-updates', () => ({ reloadAsync: () => mockReload() }));

describe('Text', () => {
  it('marks titles and headings as headers for screen readers', async () => {
    await render(
      <>
        <Text variant="title">Title</Text>
        <Text>Body</Text>
      </>,
    );
    expect(screen.getByRole('header', { name: 'Title' })).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Body' })).toBeNull();
  });
});

describe('Button', () => {
  it('calls onPress and exposes its label', async () => {
    const onPress = jest.fn();
    await render(<Button label="Make an offer" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Make an offer' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Send" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Send' });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('shows a spinner, reports busy, and ignores presses while loading', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" loading onPress={onPress} testID="save" />);
    expect(screen.getByTestId('save-loading')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('PriceTag', () => {
  it('keeps the price off the W in Hebrew too', async () => {
    await render(<PriceTag price="150" width={100} testID="tag" />);
    // The W is on the left: so is the room for it, whatever the app's direction.
    expect(screen.getByTestId('tag')).toHaveStyle({ direction: 'ltr', paddingStart: 37 });
  });
});

describe('Card', () => {
  it('is a plain view without onPress and a button with it', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Card testID="static">
          <RNText>Static</RNText>
        </Card>
        <Card onPress={onPress} accessibilityLabel="Zelda card">
          <RNText>Pressable</RNText>
        </Card>
      </>,
    );
    expect(screen.queryByRole('button', { name: 'Static' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Zelda card' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Chip', () => {
  it('works as a toggle with selected state', async () => {
    const onPress = jest.fn();
    await render(<Chip label="For trade" selected onPress={onPress} />);
    const chip = screen.getByRole('togglebutton', { name: 'For trade' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it('is a static label without a press handler', async () => {
    await render(<Chip label="Switch" />);
    expect(screen.getByText('Switch')).toBeTruthy();
    expect(screen.queryByRole('togglebutton')).toBeNull();
  });
});

describe('Badge', () => {
  it('shows its label', async () => {
    await render(<Badge label="Real photos" />);
    expect(screen.getByText('Real photos')).toBeTruthy();
  });
});

describe('Input', () => {
  it('shows the helper, then the error instead of it', async () => {
    const { rerender } = await render(
      <Input label="Username" helper="3–20 characters" testID="username" />,
    );
    expect(screen.getByTestId('username-message').props.children).toBe('3–20 characters');
    await rerender(
      <Input label="Username" helper="3–20 characters" error="Too short" testID="username" />,
    );
    expect(screen.getByTestId('username-message').props.children).toBe('Too short');
    expect(screen.queryByText('3–20 characters')).toBeNull();
  });

  it('passes text changes through and is labelled for screen readers', async () => {
    const onChangeText = jest.fn();
    await render(<Input label="City" onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByLabelText('City'), 'Haifa');
    expect(onChangeText).toHaveBeenCalledWith('Haifa');
  });
});

describe('Skeleton', () => {
  it('is hidden from screen readers', async () => {
    await render(<Skeleton testID="sk" className="h-4 w-20" />);
    expect(
      screen.getByTestId('sk', { includeHiddenElements: true }).props.accessibilityElementsHidden,
    ).toBe(true);
  });
});

describe('EmptyState and ErrorState', () => {
  it('offers its actions', async () => {
    const notify = jest.fn();
    const want = jest.fn();
    await render(
      <EmptyState
        title="No one has it yet"
        primaryAction={{ label: 'Notify me', onPress: notify }}
        secondaryAction={{ label: 'Add to want list', onPress: want }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Notify me' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add to want list' }));
    expect(notify).toHaveBeenCalled();
    expect(want).toHaveBeenCalled();
  });

  it('retries from the error state', async () => {
    const retry = jest.fn();
    await render(
      <ErrorState title="Couldn't load" retryLabel="Try again" onRetry={retry} testID="err" />,
    );
    expect(screen.getByTestId('err').props.accessibilityRole).toBe('alert');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('hides the retry button without a handler', async () => {
    await render(<ErrorState title="Couldn't load" retryLabel="Try again" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('swiping a message away', () => {
  it('goes to either side, when pushed far or flicked, and comes back otherwise', () => {
    expect(thrown(90, 0)).toBe(true);
    expect(thrown(-90, 0)).toBe(true);
    expect(thrown(-20, -900)).toBe(true);
    expect(thrown(20, 0)).toBe(false);
    // Pulled back at the end: they changed their mind.
    expect(thrown(20, -900)).toBe(false);
  });
});

describe('Toast', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  type Show = Parameters<ReturnType<typeof useToast>['show']>;
  function ShowButton({ args = ['Offer sent', 'success'] }: { args?: Show }) {
    const toast = useToast();
    return <Button label="Show" onPress={() => toast.show(...args)} />;
  }
  const open = async (...args: Show) => {
    jest.useFakeTimers();
    await render(
      <SafeAreaProvider initialMetrics={SAFE_AREA}>
        <ToastProvider>
          <ShowButton args={args} />
        </ToastProvider>
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Show' }));
  };
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it('stays seven seconds, with no button when there is nothing to take back', async () => {
    await open('Offer sent', 'success');
    expect(screen.queryByTestId('toast-action')).toBeNull();
    await wait(6900);
    expect(screen.getByText('Offer sent')).toBeTruthy();
    await wait(200);
    expect(screen.queryByText('Offer sent')).toBeNull();
  });

  it('takes back what was done, once', async () => {
    const undo = jest.fn();
    await open('Added', 'success', { title: 'Astro Bot', undo });
    expect(screen.getByText('Astro Bot')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Added')).toBeNull();
  });

  it('keeps a failure until it is dealt with: again when that can help, or only closed', async () => {
    const retry = jest.fn();
    await open('Not saved', 'error', { retry });
    await wait(60_000);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Not saved')).toBeNull();
    await screen.unmount();
    await open('The list is full', 'error');
    await wait(60_000);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText('The list is full')).toBeNull();
  });

  it('throws a clear error outside the provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<ShowButton />)).rejects.toThrow(
      'useToast must be used inside <ToastProvider>',
    );
    spy.mockRestore();
  });
});

describe('AppErrorBoundary', () => {
  it('shows a calm message and retries', async () => {
    const retry = jest.fn(() => Promise.resolve());
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await render(<AppErrorBoundary error={new Error('boom')} retry={retry} />);
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText('boom')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    // Starting afresh first; only drawing again when it can't.
    expect(mockReload).toHaveBeenCalled();
    await waitFor(() => expect(retry).toHaveBeenCalled());
    spy.mockRestore();
  });
});

describe('textClasses', () => {
  it('uses the variant and tone by default', () => {
    expect(textClasses('caption', 'muted')).toBe(
      'font-sans text-[13px] leading-[18px] text-text-muted',
    );
  });

  it('drops a default the caller overrides, so only one class sets each thing', () => {
    expect(textClasses('label', 'primary', 'text-on-primary')).toBe(
      'font-medium text-[14px] leading-[20px] text-on-primary',
    );
    expect(textClasses('title', 'accent', 'text-[44px] leading-[56px] text-center')).toBe(
      'font-display text-accent text-[44px] leading-[56px] text-center',
    );
  });
});

describe('stopAt', () => {
  it('picks the block under the finger, from the right in Hebrew', () => {
    expect(stopAt(0, 100, 5, false)).toBe(0);
    expect(stopAt(30, 100, 5, false)).toBe(1);
    expect(stopAt(-20, 100, 5, false)).toBe(0);
    expect(stopAt(140, 100, 5, false)).toBe(4);
    expect(stopAt(100, 100, 5, true)).toBe(0);
    expect(stopAt(0, 100, 5, true)).toBe(4);
    expect(stopAt(50, 0, 5, false)).toBe(0);
  });
});
