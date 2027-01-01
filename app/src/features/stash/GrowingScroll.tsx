import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ScrollView } from 'react-native';

/** Games drawn at first, and added each time the end comes near. */
export const GROWS_BY = 30;
/** How near, in pixels: about a screen and a half. */
const NEAR = 1200;

/** A page that draws the start of a long list, and more of it as it's scrolled. */
export function GrowingScroll({
  children,
  ...props
}: Omit<ComponentProps<typeof ScrollView>, 'children' | 'onScroll'> & {
  /** `limit`: how many to draw now. */
  children: (limit: number) => ReactNode;
}) {
  const [limit, setLimit] = useState(GROWS_BY);
  /** How long the page was when it last grew: it grows again only once that's drawn. */
  const grownAt = useRef(0);
  return (
    <ScrollView
      {...props}
      scrollEventThrottle={100}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        const left = contentSize.height - contentOffset.y - layoutMeasurement.height;
        if (left > NEAR || contentSize.height === grownAt.current) return;
        grownAt.current = contentSize.height;
        setLimit((now) => now + GROWS_BY);
      }}
    >
      {children(limit)}
    </ScrollView>
  );
}
