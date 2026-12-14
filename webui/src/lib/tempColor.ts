/** Temperature scale shared by map markers and the map legend. */

type Stop = readonly [temp: number, hex: string];

export const TEMP_STOPS: readonly Stop[] = [
  [-10, "#6366f1"],
  [0, "#38bdf8"],
  [10, "#34d399"],
  [20, "#a3e635"],
  [25, "#facc15"],
  [30, "#fb923c"],
  [38, "#f87171"],
];

export const TEMP_MIN = TEMP_STOPS[0][0];
export const TEMP_MAX = TEMP_STOPS[TEMP_STOPS.length - 1][0];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Interpolated colour for a temperature, clamped to the scale ends. */
export function tempColor(t: number | null | undefined): string {
  if (t == null || Number.isNaN(t)) return "#8b919e";
  if (t <= TEMP_MIN) return TEMP_STOPS[0][1];
  if (t >= TEMP_MAX) return TEMP_STOPS[TEMP_STOPS.length - 1][1];
  for (let i = 1; i < TEMP_STOPS.length; i++) {
    const [t1, c1] = TEMP_STOPS[i - 1];
    const [t2, c2] = TEMP_STOPS[i];
    if (t <= t2) {
      const f = (t - t1) / (t2 - t1);
      const a = hexToRgb(c1);
      const b = hexToRgb(c2);
      const mix = a.map((v, k) => Math.round(v + (b[k] - v) * f));
      return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
    }
  }
  return TEMP_STOPS[TEMP_STOPS.length - 1][1];
}

/** CSS gradient matching the scale, for the legend bar. */
export const TEMP_GRADIENT = `linear-gradient(90deg, ${TEMP_STOPS.map(
  ([t, c]) => `${c} ${((t - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * 100}%`,
).join(", ")})`;
