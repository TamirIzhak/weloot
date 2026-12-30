/** A name too long for its card, as the stage sees it. */
export type LongName = {
  /** Reports where it is on the screen now. */
  where: (found: (left: number, top: number, width: number) => void) => void;
  /** Starts scrolling it and returns how long that takes, in ms. */
  play: () => number;
  stop: () => void;
};

type Area = { width: number; top: number; bottom: number };

const AFTER_SCROLL_MS = 800;
const BETWEEN_MS = 500;
const MEASURE_MS = 60;

/**
 * Decides which long name scrolls: one at a time, the one nearest the middle of the screen that is wholly in view,
 * each once, then quiet until the next scroll. Everything moving at once would be tiring to look at.
 */
export class NameStage {
  private names = new Set<LongName>();
  private shown = new Set<LongName>();
  private current: LongName | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private live = false;

  constructor(private readonly area: () => Area) {}

  add(name: LongName): () => void {
    this.names.add(name);
    if (!this.current) this.plan(AFTER_SCROLL_MS);
    return () => {
      this.names.delete(name);
      this.shown.delete(name);
      if (this.current === name) {
        this.current = null;
        this.plan(BETWEEN_MS);
      }
    };
  }

  /** The screen is in front and still: start over with what's in view. */
  settled(): void {
    this.hush();
    this.live = true;
    this.shown.clear();
    this.plan(AFTER_SCROLL_MS);
  }

  /** The screen moves or is left: nothing scrolls. */
  hush(): void {
    clearTimeout(this.timer);
    this.current?.stop();
    this.current = null;
    this.live = false;
  }

  private plan(ms: number): void {
    clearTimeout(this.timer);
    if (this.live) this.timer = setTimeout(() => this.next(), ms);
  }

  private next(): void {
    const { width: screen, top: from, bottom: to } = this.area();
    const middle = (from + to) / 2;
    let best: { name: LongName; far: number } | null = null;
    for (const name of this.names) {
      if (this.shown.has(name)) continue;
      name.where((left, top, width) => {
        if (left < 0 || left + width > screen || top < from || top > to) return;
        const far = Math.abs(top - middle);
        if (!best || far < best.far) best = { name, far };
      });
    }
    // Positions may arrive a moment later.
    this.timer = setTimeout(() => {
      const chosen = best?.name;
      if (!chosen) return;
      this.current = chosen;
      this.shown.add(chosen);
      this.timer = setTimeout(() => {
        chosen.stop();
        this.current = null;
        this.plan(BETWEEN_MS);
      }, chosen.play());
    }, MEASURE_MS);
  }
}
