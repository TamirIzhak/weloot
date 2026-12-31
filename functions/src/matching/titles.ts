// The catalog lists each edition as a game of its own, because people swap a specific one. Quick Match (#181) asks
// about a game once, so it compares titles.

const EDITION =
  /\s(?:the )?(?:(?:game of the year|goty|digital deluxe|deluxe|gold|ultimate|complete|definitive|special|premium online|premium|enhanced|legendary|standard|collectors|anniversary|\d+(?:st|nd|rd|th) anniversary|royal|launch|day one|limited|extended|platinum|champions|final|next gen|cross gen|directors cut|remastered|playstation [45]|ps[45]|nintendo switch(?: 2)?|switch(?: 2)?|xbox one|xbox series x(?: s)?) edition|game of the year|goty|directors cut|remastered|remaster|hd)$/;

const words = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function plain(title: string): string {
  return (
    title
      // Before the split into plain letters: that would make "TM" of a "™".
      .replace(/[™®©'’]/g, '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
  );
}

function withoutEdition(text: string): string {
  let now = words(text);
  for (;;) {
    const next = now.replace(EDITION, '');
    if (next === now) return now;
    now = next;
  }
}

/** The same for every edition of a game: "Skyrim", "Skyrim: Special Edition" and "Skyrim Remastered". */
export function gameKey(title: string): string {
  return withoutEdition(plain(title));
}

/** The same for games of one series: "FIFA 22" and "FIFA 23", "Zelda: …" and "Zelda: …". */
export function seriesKey(title: string): string {
  const name = plain(title).split(/:\s|\s[-–—]\s/)[0] ?? '';
  const key = withoutEdition(name);
  return key.replace(/\s(?:part\s)?(?:\d{1,4}|2k\d+|[ivx]+)$/, '') || key;
}

/** A new array in random order. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
