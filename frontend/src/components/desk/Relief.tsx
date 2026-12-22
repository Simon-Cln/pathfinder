'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { percent } from '@/lib/format';
import type { Match } from '@/lib/types';

/*
 * The offers as a landscape, drawn like a model cut from stacked sheets and seen from above
 * at an angle. Every offer raises a summit where it stands on the map; the height of the
 * summit is the match score. Moving the faders changes the scores, and the land rises or sinks.
 */

const N = 124; // cells along each side of the map
const EXTENT = 1.4; // the map spans -EXTENT..EXTENT on both axes (offers sit within about ±1.1)
const LEVELS = 22; // sheets between sea level and a score of 100
const SPREAD = 0.2; // how wide a summit is, in map units
const NAMED = 5; // the best offers carry a flag with their name
const TWEEN_MS = 750;

type Rgb = [number, number, number];
interface Sheet {
  top: string;
  left: string;
  right: string;
}

const TINT_STOPS = [0, 0.3, 0.55, 0.8, 1]; // where --relief-1 … --relief-5 sit between shore and summit

function hex(value: string): Rgb {
  const n = parseInt(value.trim().replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const mix = (c: Rgb, to: Rgb, k: number) =>
  `rgb(${Math.round(c[0] + (to[0] - c[0]) * k)},${Math.round(c[1] + (to[1] - c[1]) * k)},${Math.round(c[2] + (to[2] - c[2]) * k)})`;

/** One colour per sheet for its top, left edge and right edge, read from the style sheet. */
function sheets(node: Element): Sheet[] {
  const style = getComputedStyle(node);
  const tints = TINT_STOPS.map((_, k) => hex(style.getPropertyValue(`--relief-${k + 1}`)));
  const sea = hex(style.getPropertyValue('--relief-shade'));
  return Array.from({ length: LEVELS + 2 }, (_, level) => {
    const t = Math.min(1, level / (LEVELS * 0.62));
    let k = 1;
    while (k < TINT_STOPS.length - 1 && t > TINT_STOPS[k]) k += 1;
    const f = (t - TINT_STOPS[k - 1]) / (TINT_STOPS[k] - TINT_STOPS[k - 1]);
    const [a, b] = [tints[k - 1], tints[k]];
    const colour: Rgb = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    return { top: mix(colour, sea, 0), left: mix(colour, sea, 0.32), right: mix(colour, sea, 0.56) };
  });
}

const toCell = (value: number) => ((value + EXTENT) / (2 * EXTENT)) * N;

/** Height of the land at every cell: each offer is a bump as tall as its score. */
function terrain(matches: Match[]): Float32Array {
  const field = new Float32Array(N * N);
  const sigma = (SPREAD / (2 * EXTENT)) * N;
  const reach = Math.ceil(sigma * 3);
  for (const match of matches) {
    const ci = toCell(match.x);
    const cj = toCell(match.y);
    for (let j = Math.max(0, Math.floor(cj - reach)); j <= Math.min(N - 1, Math.ceil(cj + reach)); j += 1) {
      for (let i = Math.max(0, Math.floor(ci - reach)); i <= Math.min(N - 1, Math.ceil(ci + reach)); i += 1) {
        const d2 = (i + 0.5 - ci) ** 2 + (j + 0.5 - cj) ** 2;
        const height = match.score * Math.exp(-d2 / (2 * sigma * sigma));
        const index = j * N + i;
        if (height > field[index]) field[index] = height;
      }
    }
  }
  return field;
}

interface Frame {
  cx: number;
  cy: number;
  /** Half-width and half-height of a cell on screen, and the thickness of a sheet. */
  a: number;
  b: number;
  step: number;
}

/** Screen position of a point of the map at a given height (0..1). */
function project(frame: Frame, x: number, y: number, height: number): [number, number] {
  const i = toCell(x);
  const j = toCell(y);
  return [frame.cx + (i - j) * frame.a, frame.cy + (i + j - N) * frame.b - Math.round(height * LEVELS) * frame.step];
}

function draw(
  ctx: CanvasRenderingContext2D,
  palette: Sheet[],
  field: Float32Array,
  frame: Frame,
  width: number,
  height: number,
) {
  const { cx, cy, a, b, step } = frame;
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 0.7;
  const level = (i: number, j: number) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : Math.round(field[j * N + i] * LEVELS));
  // Back to front, so nearer land hides what stands behind it.
  for (let j = 0; j < N; j += 1) {
    for (let i = 0; i < N; i += 1) {
      const lv = level(i, j);
      if (lv === 0) continue;
      const x = cx + (i - j) * a;
      const y = cy + (i + j - N) * b - lv * step;
      const colours = palette[lv];
      const front = level(i, j + 1);
      const side = level(i + 1, j);
      if (lv > front) {
        const drop = (lv - front) * step;
        ctx.fillStyle = colours.left;
        ctx.beginPath();
        ctx.moveTo(x - a, y + b);
        ctx.lineTo(x, y + 2 * b);
        ctx.lineTo(x, y + 2 * b + drop);
        ctx.lineTo(x - a, y + b + drop);
        ctx.fill();
      }
      if (lv > side) {
        const drop = (lv - side) * step;
        ctx.fillStyle = colours.right;
        ctx.beginPath();
        ctx.moveTo(x + a, y + b);
        ctx.lineTo(x, y + 2 * b);
        ctx.lineTo(x, y + 2 * b + drop);
        ctx.lineTo(x + a, y + b + drop);
        ctx.fill();
      }
      ctx.fillStyle = colours.top;
      ctx.strokeStyle = colours.top; // closes the hairline gaps between neighbouring cells
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + a, y + b);
      ctx.lineTo(x, y + 2 * b);
      ctx.lineTo(x - a, y + b);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

interface ReliefProps {
  /** Offers, best first, with their current score. */
  matches: Match[];
  selectedId: string | null;
  origin: { x: number; y: number };
  /** The candidate's initials, shown on their beacon. */
  you: string;
  /** Space taken by the windows on each side, so the land centres in what is left. */
  insetLeft: number;
  insetRight: number;
  /** Space taken at the bottom by the row of cards. */
  insetBottom: number;
  /** Offers worth an application: they are the ones marked on the land. */
  shortlisted: Set<string>;
  onSelect: (id: string) => void;
}

export default function Relief({
  matches,
  selectedId,
  origin,
  you,
  insetLeft,
  insetRight,
  insetBottom,
  shortlisted,
  onSelect,
}: ReliefProps) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Float32Array | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const target = useMemo(() => terrain(matches), [matches]);

  const frame = useMemo<Frame>(() => {
    const free = Math.max(320, size.width - insetLeft - insetRight);
    // The corners of the map are open sea: it may run under the windows.
    const tall = size.height - insetBottom;
    const a = Math.max(1.6, Math.min((free * 1.15) / (2 * N), (tall - 70) / (N + LEVELS * 1.9 * 0.7)));
    return {
      cx: insetLeft + free / 2,
      cy: tall / 2 + LEVELS * a * 0.62,
      a,
      b: a / 2,
      step: a * 1.9,
    };
  }, [size, insetLeft, insetRight, insetBottom]);

  // The land moves from where it is to where the scores now put it.
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx || size.width === 0) return;
    const ratio = window.devicePixelRatio || 1;
    node.width = size.width * ratio;
    node.height = size.height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const palette = sheets(node);

    const from = shown.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!from || still) {
      shown.current = target;
      draw(ctx, palette, target, frame, size.width, size.height);
      return;
    }
    const started = performance.now();
    const blend = new Float32Array(target.length);
    let request = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / TWEEN_MS);
      const eased = 1 - (1 - t) ** 3;
      for (let k = 0; k < blend.length; k += 1) blend[k] = from[k] + (target[k] - from[k]) * eased;
      draw(ctx, palette, blend, frame, size.width, size.height);
      if (t < 1) {
        request = requestAnimationFrame(tick);
      } else {
        shown.current = target;
      }
    };
    request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      shown.current = blend.slice();
    };
  }, [target, frame, size]);

  const heightAt = (x: number, y: number) => {
    const i = Math.min(N - 1, Math.max(0, Math.floor(toCell(x))));
    const j = Math.min(N - 1, Math.max(0, Math.floor(toCell(y))));
    return target[j * N + i];
  };

  const summits = matches.map((match, rank) => {
    const [x, y] = project(frame, match.x, match.y, match.score);
    return { match, rank, x, y: y + frame.b };
  });
  const [youX, youYRaw] = project(frame, origin.x, origin.y, heightAt(origin.x, origin.y));
  const youY = youYRaw + frame.b;

  // Flags are planted front to back; a pole grows until its flag clears the ones already up,
  // and the candidate's own beacon.
  const poles = new Map<string, number>();
  const taken: { x: number; y: number; w: number }[] = [{ x: youX - 16, y: youY - 62, w: 32 }];
  for (const { match, x, y } of summits.filter((s) => s.rank < NAMED || s.match.id === selectedId).reverse()) {
    const w = match.id === selectedId ? 44 : 30;
    let pole = 26;
    while (taken.some((flag) => x < flag.x + flag.w + 4 && flag.x < x + w + 4 && Math.abs(y - pole - flag.y) < 20)) pole += 10;
    taken.push({ x, y: y - pole, w });
    poles.set(match.id, pole);
  }
  const selected = summits.find((summit) => summit.match.id === selectedId) ?? null;
  const hovered = summits.find((summit) => summit.match.id === hover) ?? null;


  // The route follows the ground from the candidate to the selected summit.
  const route = selected
    ? Array.from({ length: 41 }, (_, k) => {
        const t = k / 40;
        const x = origin.x + (selected.match.x - origin.x) * t;
        const y = origin.y + (selected.match.y - origin.y) * t;
        const [sx, sy] = project(frame, x, y, heightAt(x, y));
        return `${k === 0 ? 'M' : 'L'}${sx.toFixed(1)} ${(sy + frame.b).toFixed(1)}`;
      }).join('')
    : '';

  return (
    <div ref={stage} className="relief">
      <canvas ref={canvas} style={{ width: size.width, height: size.height }} aria-hidden="true" />
      {size.width > 0 && (
        <svg width={size.width} height={size.height} role="group" aria-label="Offers drawn as summits; the higher, the better the match">
          {route && <path className="relief-route" d={route} />}

          {summits
            .slice()
            .sort((p, q) => p.y - q.y)
            .map(({ match, rank, x, y }) => {
              const active = match.id === selectedId;
              const named = rank < NAMED || active;
              const pole = poles.get(match.id) ?? 0;
              const tier = active
                ? 'relief-summit-active'
                : rank < NAMED
                  ? 'relief-summit-top'
                  : shortlisted.has(match.id)
                    ? 'relief-summit-short'
                    : '';
              return (
                <g
                  key={match.id}
                  className={`relief-summit ${tier}`}
                  style={{ transform: `translate(${x}px, ${y}px)` }}
                  role="button"
                  aria-label={`${match.title}, ${match.company}, ${percent(match.score)}% match, rank ${rank + 1}`}
                  onClick={() => onSelect(match.id)}
                  onPointerEnter={() => setHover(match.id)}
                  onPointerLeave={() => setHover(null)}
                >
                  <circle className="relief-hit" r="11" />
                  {named && <line className="relief-pole" y2={-pole} />}
                  <circle className="relief-dot" r={named ? 3.5 : shortlisted.has(match.id) ? 3 : 1.6} />
                  {named && (
                    <g transform={`translate(0 ${-pole})`}>
                      <rect className="relief-flag" x="0" y="-17" width={active ? 44 : 30} height="17" />
                      <text className="relief-flag-text" x="5" y="-5">
                        {String(rank + 1).padStart(2, '0')}
                        {active ? ` · ${percent(match.score)}` : ''}
                      </text>
                      {active && (
                        <text className="relief-name" x="50" y="-5">
                          {match.title.length > 34 ? `${match.title.slice(0, 33)}…` : match.title}
                        </text>
                      )}
                    </g>
                  )}
                </g>
              );
            })}

          <g className="relief-you" style={{ transform: `translate(${youX}px, ${youY}px)` }}>
            <line y2="-58" />
            <rect x="-13" y="-82" width="26" height="24" rx="12" />
            <text y="-66" textAnchor="middle">
              {you || 'You'}
            </text>
            <circle r="3" />
          </g>
        </svg>
      )}

      {hovered && hovered.match.id !== selectedId && (
        <div className="relief-tip" style={{ left: hovered.x + 12, top: hovered.y - 44 }} role="tooltip">
          <strong>{hovered.match.title}</strong>
          <span>
            {[hovered.match.company, `${percent(hovered.match.score)}`, `rank ${hovered.rank + 1}`].filter(Boolean).join(' · ')}
          </span>
        </div>
      )}

      <dl className="relief-key">
        <div>
          <dt>
            <span className="relief-key-scale" />
          </dt>
          <dd>The higher a summit, the better the offer fits you</dd>
        </div>
        <div>
          <dt>
            <span className="relief-key-flag">01</span>
          </dt>
          <dd>Your five best offers</dd>
        </div>
        <div>
          <dt>
            <span className="relief-key-dot" />
          </dt>
          <dd>Offers that resemble each other stand together (approximate)</dd>
        </div>
      </dl>
    </div>
  );
}
