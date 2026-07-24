export function qFunction(x: number): number {
  if (x < 0) return 1 - qFunction(-x);
  if (x === 0) return 0.5;
  return 0.5 * Math.exp(-x * x / 2) / (Math.sqrt(2 * Math.PI) * (0.8 * x + 0.5 * Math.sqrt(x * x + 2)));
}