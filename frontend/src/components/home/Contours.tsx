import { useMemo } from 'react';

/*
 * A contour map drawn from a made-up terrain: thin lines for each height, and one of them drawn
 * heavy, as the route. Computed once, the same on every visit.
 */

const WIDTH = 1440;
const HEIGHT = 820;
const CELL = 12;
const LEVELS = [-1.02, -0.85, -0.68, -0.51, -0.34, -0.17, 0, 0.17, 0.34, 0.51, 0.68, 0.85, 1.02];
const ROUTE = 0.25;

/** Height of the made-up terrain: a few long waves, so the hills are broad and smooth. */
function height(x: number, y: number): number {
  const u = x / WIDTH;
  const v = y / HEIGHT;
  return (
    0.5 * Math.sin(5.2 * u + 2.9 * v + 0.4) +
    0.42 * Math.cos(4.1 * v - 3.3 * u + 1.3) +
    0.3 * Math.sin(9.5 * u * v + 3.7 * u - 0.8) +
    0.22 * Math.cos(11.3 * u - 7.9 * v) +
    0.12 * Math.sin(17.0 * u + 13.0 * v + 2.0)
  );
}

/** Line segments where the terrain crosses `level`, cell by cell (marching squares). */
function contour(field: number[][], level: number): string {
  const parts: string[] = [];
  const cross = (a: number, b: number) => (level - a) / (b - a);
  for (let j = 0; j < field.length - 1; j += 1) {
    for (let i = 0; i < field[j].length - 1; i += 1) {
      const [tl, tr, br, bl] = [field[j][i], field[j][i + 1], field[j + 1][i + 1], field[j + 1][i]];
      const x = i * CELL;
      const y = j * CELL;
      // Where the line cuts each side of the cell, when it does.
      const points: [number, number][] = [];
      if (tl > level !== tr > level) points.push([x + cross(tl, tr) * CELL, y]);
      if (tr > level !== br > level) points.push([x + CELL, y + cross(tr, br) * CELL]);
      if (bl > level !== br > level) points.push([x + cross(bl, br) * CELL, y + CELL]);
      if (tl > level !== bl > level) points.push([x, y + cross(tl, bl) * CELL]);
      for (let k = 0; k + 1 < points.length; k += 2) {
        const [a, b] = [points[k], points[k + 1]];
        parts.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
      }
    }
  }
  return parts.join('');
}

export default function Contours() {
  const { lines, route } = useMemo(() => {
    const field: number[][] = [];
    for (let y = 0; y <= HEIGHT + CELL; y += CELL) {
      const row: number[] = [];
      for (let x = 0; x <= WIDTH + CELL; x += CELL) row.push(height(x, y));
      field.push(row);
    }
    return { lines: LEVELS.map((level) => contour(field, level)), route: contour(field, ROUTE) };
  }, []);

  return (
    <svg className="contours" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {lines.map((d, index) => (
        <path key={LEVELS[index]} className="contour-line" d={d} />
      ))}
      <path className="contour-route" d={route} />
    </svg>
  );
}
