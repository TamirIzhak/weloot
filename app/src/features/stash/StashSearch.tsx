import { useTranslation } from 'react-i18next';

import { Input } from '@/components';
import { currentLanguage, formatNumber } from '@/i18n';

/** A title as it's compared: without capitals, accents and punctuation. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Every word typed is somewhere in the title. */
export function isCalled(title: string, query: string): boolean {
  const name = plain(title);
  return plain(query)
    .split(' ')
    .every((word) => name.includes(word));
}

/** Finds a game in one of the stash's lists. Empty, it says how many there are, where nothing else does. */
export function StashSearch({
  count,
  query,
  onQuery,
  testID,
}: {
  count?: number;
  query: string;
  onQuery: (query: string) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const label =
    count === undefined
      ? t('stash.find')
      : t('stash.search', { n: formatNumber(count, currentLanguage()) });
  return (
    <Input
      hideLabel
      label={label}
      placeholder={label}
      value={query}
      onChangeText={onQuery}
      autoCorrect={false}
      returnKeyType="search"
      testID={testID}
    />
  );
}
