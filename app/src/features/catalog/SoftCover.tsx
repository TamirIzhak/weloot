import { Image } from 'expo-image';
import { Platform, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

import { coverUrl, type CoverSize } from './igdbImages';

/** Android blurs the picture's own pixels, the web those on the screen. */
const radius = (size: CoverSize) =>
  (size === 'cover_small' ? 5 : 9) * (Platform.OS === 'web' ? 1.6 : 1);

const fade = (...stops: string[]) => ({
  backgroundImage: `linear-gradient(to bottom, ${stops.join(', ')})`,
});
const clear = `${colors.bg}00`;

/**
 * A game's cover, blurred and darkened, filling what it's put in, behind everything there (owner, 2027-01-02). Only
 * where one or two games are what the screen is about, or to single a game out of a list: everywhere it's noise.
 */
export function SoftCover({
  coverImageId,
  tone = 'bg',
  dim = 0.66,
  size = 'cover_big',
  fades = false,
}: {
  coverImageId: string;
  tone?: 'bg' | 'soft-wine' | 'soft-gold';
  dim?: number;
  /** The small one for rows: there may be hundreds. */
  size?: 'cover_small' | 'cover_big';
  /** Melts into the page below it. */
  fades?: boolean;
}) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip]}
      accessible={false}
      testID="soft-cover"
    >
      <Image
        source={coverUrl(coverImageId, size)}
        blurRadius={radius(size)}
        contentFit="cover"
        transition={250}
        style={styles.picture}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors[tone], opacity: dim }]} />
      {fades ? (
        <View style={[StyleSheet.absoluteFill, fade(`${clear} 45%`, `${colors.bg} 100%`)]} />
      ) : null}
    </View>
  );
}

/** Two games face to face: each side in its own cover, wine and gold, with a slanted gold line between them. */
export function FacingCovers({
  left,
  right,
  width,
  height,
}: {
  /** As seen on the screen, whatever the language. */
  left: string | undefined;
  right: string | undefined;
  width: number;
  height: number;
}) {
  const slant = `${Math.atan((width * 0.12) / height)}rad`;
  return (
    <View
      pointerEvents="none"
      // Android would swap the sides in Hebrew.
      style={[StyleSheet.absoluteFill, styles.clip, styles.sides]}
      testID="facing-covers"
    >
      <View style={[styles.side, { width: width * 0.6, height }]}>
        {left ? <SoftCover coverImageId={left} tone="soft-gold" /> : null}
      </View>
      <View
        style={[
          styles.side,
          {
            start: width / 2,
            top: -height / 4,
            width,
            height: height * 1.5,
            transformOrigin: '0% 50%',
            transform: [{ rotate: slant }],
          },
        ]}
      >
        <View style={[styles.side, { width: width * 0.65, height: height * 1.5 }]}>
          {right ? <SoftCover coverImageId={right} tone="soft-wine" /> : null}
        </View>
        <View style={[styles.side, styles.line, { height: height * 1.5 }]} />
      </View>
      <View
        style={[
          StyleSheet.absoluteFill,
          fade(`${colors.bg} 0%`, `${clear} 14%`, `${clear} 86%`, `${colors.bg} 100%`),
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  // Larger than its place: a blur is pale at its edges.
  picture: { position: 'absolute', top: '-15%', bottom: '-15%', left: '-10%', right: '-10%' },
  sides: { direction: 'ltr' },
  side: { position: 'absolute', top: 0, start: 0, overflow: 'hidden', backgroundColor: colors.bg },
  line: { width: 2, backgroundColor: colors.primary },
});
