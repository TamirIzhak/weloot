/**
 * The lid seen from the front, hinged at the back of the chest. As its front edge rises, its inside shows (`inside`,
 * in units of the lid's height) and its front turns up and away (`front`, a share of its own height).
 */
export function lidFromFront(open: number) {
  'worklet';
  const angle = open * 1.2;
  return { inside: Math.sin(angle) * 1.15, front: Math.max(0.08, Math.cos(angle)) };
}
