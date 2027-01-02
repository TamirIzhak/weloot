/** Starts and ends gently. */
export function smooth(p: number) {
  'worklet';
  return p * p * (3 - 2 * p);
}

/** Goes a little past where it stops, and back. */
export function pop(p: number) {
  'worklet';
  const back = p - 1;
  return 1 + 2.7 * back * back * back + 1.7 * back * back;
}

/** Fast at first. */
export function out(p: number) {
  'worklet';
  return 1 - (1 - p) ** 3;
}

/** Slow at first, as what falls. */
export function fall(p: number) {
  'worklet';
  return p * p;
}

/**
 * The value at `t` of something that is `values[i]` at `times[i]`, moving between them. Before the first and after the
 * last it stays.
 */
export function keys(
  t: number,
  times: readonly number[],
  values: readonly number[],
  ease?: (p: number) => number,
) {
  'worklet';
  // Not as the parameter's default: on the phone's UI thread that runs before `smooth` is there.
  const eased = ease ?? smooth;
  const last = times.length - 1;
  if (t <= (times[0] ?? 0)) return values[0] ?? 0;
  if (t >= (times[last] ?? 0)) return values[last] ?? 0;
  let i = 1;
  while (i < last && t > (times[i] ?? 0)) i++;
  const from = times[i - 1] ?? 0;
  const to = times[i] ?? 0;
  const a = values[i - 1] ?? 0;
  const b = values[i] ?? 0;
  return a + (b - a) * eased(to === from ? 1 : (t - from) / (to - from));
}
