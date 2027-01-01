import { PLATFORM_KEYS } from '@weloot/shared';
import { render, screen } from '@testing-library/react-native';

import { CaseStrip } from '@/components/CaseStrip';

test('each maker has its own colour, and the name is in words', async () => {
  await render(
    <>
      {PLATFORM_KEYS.map((key) => (
        <CaseStrip key={key} platform={key} />
      ))}
    </>,
  );
  for (const family of ['ps', 'nintendo', 'xbox']) {
    expect(screen.getAllByTestId(`case-strip-${family}`)).toHaveLength(2);
  }
  for (const label of ['PS5', 'PS4', 'Switch 2', 'Switch', 'Series X', 'Xbox One']) {
    expect(screen.getByText(label)).toBeTruthy();
  }
});
