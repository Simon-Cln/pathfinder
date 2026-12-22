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
  /** A lighter line drawn where a sheet ends, so each terrace reads as a cut edge. */
  edge: string;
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
    return {
      top: mix(colour, sea, 0),
      left: mix(colour, sea, 0.32),
      right: mix(colour, sea, 0.56),
      edge: mix(colour, [255, 255, 255], 0.45),
    };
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
  shadow: string,
  field: Float32Array,
  frame: Frame,
  width: number,
  height: number,
) {
  const { cx, cy, a, b, step } = frame;
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 0.7;
  const level = (i: number, j: number) =>
    i < 0 || j < 0 || i >= N || j >= N ? 0 : Math.min(LEVELS + 1, Math.max(0, Math.round(field[j * N + i] * LEVELS)));
  // The shadow the model casts on the table: its footprint, pushed down and to the right.
  ctx.fillStyle = shadow;
  const reach = step * 2.2;
  for (let j = 0; j < N; j += 1) {
    for (let i = 0; i < N; i += 1) {
      if (level(i, j) === 0) continue;
      const x = cx + (i - j) * a + reach * 0.6;
      const y = cy + (i + j - N) * b + reach;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + a, y + b);
      ctx.lineTo(x, y + 2 * b);
      ctx.lineTo(x - a, y + b);
      ctx.fill();
    }
  }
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
      // Where this sheet ends above a lower one, its edge catches the light.
      if (a >= 2.4 && (lv > front || lv > side)) {
        ctx.strokeStyle = colours.edge;
        ctx.beginPath();
        if (lv > front) {
          ctx.moveTo(x - a, y + b);
          ctx.lineTo(x, y + 2 * b);
        }
        if (lv > side) {
          ctx.moveTo(x, y + 2 * b);
          ctx.lineTo(x + a, y + b);
        }
        ctx.stroke();
      }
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
  // How the person has moved the model: zoomed with the wheel, slid by dragging.
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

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
    // Sized to fill the space: the empty sea at the corners may run off it.
    const fit = Math.max(1.6, Math.min((free * 1.32) / (2 * N), (tall - 10) / (N * 0.8 + LEVELS * 1.9 * 0.55)));
    const a = fit * view.zoom;
    return {
      cx: insetLeft + free / 2 + view.x,
      cy: tall / 2 + LEVELS * a * 0.55 + view.y,
      a,
      b: a / 2,
      step: a * 1.9,
    };
  }, [size, insetLeft, insetRight, insetBottom, view]);

  // The wheel zooms. Listened to directly: React's own wheel listener cannot stop the page scrolling.
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setView((current) => ({ ...current, zoom: Math.min(3, Math.max(0.6, current.zoom * (event.deltaY < 0 ? 1.08 : 0.926))) }));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, []);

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
    const shadow = getComputedStyle(node).getPropertyValue('--relief-shadow').trim() || 'rgba(0,0,0,0.08)';

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The first time, the land rises from the table.
    const from = shown.current ?? new Float32Array(target.length);
    if (still || from === target) {
      shown.current = target;
      draw(ctx, palette, shadow, target, frame, size.width, size.height);
      return;
    }
    const started = performance.now();
    const blend = new Float32Array(target.length);
    let request = 0;
    const tick = (now: number) => {
      // The first frame can be stamped a hair before `started`: never go below zero.
      const t = Math.min(1, Math.max(0, (now - started) / TWEEN_MS));
      const eased = 1 - (1 - t) ** 3;
      for (let k = 0; k < blend.length; k += 1) blend[k] = from[k] + (target[k] - from[k]) * eased;
      draw(ctx, palette, shadow, blend, frame, size.width, size.height);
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
    // `frame` is left out on purpose: a change of view redraws below, without a new rise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, size]);

  // Zooming or sliding redraws the land as it stands.
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx || size.width === 0 || !shown.current) return;
    const shadow = getComputedStyle(node).getPropertyValue('--relief-shadow').trim() || 'rgba(0,0,0,0.08)';
    draw(ctx, sheets(node), shadow, shown.current, frame, size.width, size.height);
  }, [frame, size]);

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

  // Anywhere on a mountain points at its nearest summit, not only the dot itself.
  const nearest = (clientX: number, clientY: number) => {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return null;
    const px = clientX - box.left;
    const py = clientY - box.top;
    let best: (typeof summits)[number] | null = null;
    let distance = 34 * 34;
    for (const summit of summits) {
      const d = (summit.x - px) ** 2 + (summit.y - py) ** 2;
      if (d < distance) {
        distance = d;
        best = summit;
      }
    }
    return best;
  };

  return (
    <div
      ref={stage}
      className={drag.current?.moved ? 'relief relief-dragging' : 'relief'}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
      }}
      onPointerMove={(event) => {
        const held = drag.current;
        if (held) {
          const dx = event.clientX - held.x;
          const dy = event.clientY - held.y;
          if (!held.moved && Math.hypot(dx, dy) < 4) return;
          drag.current = { x: event.clientX, y: event.clientY, moved: true };
          setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
          return;
        }
        const summit = nearest(event.clientX, event.clientY);
        setHover(summit ? summit.match.id : null);
      }}
      onPointerUp={(event) => {
        const held = drag.current;
        drag.current = null;
        if (held?.moved) return;
        const summit = nearest(event.clientX, event.clientY);
        if (summit) onSelect(summit.match.id);
      }}
      onPointerLeave={() => {
        drag.current = null;
        setHover(null);
      }}
      onDoubleClick={() => setView({ zoom: 1, x: 0, y: 0 })}
    >
      <canvas ref={canvas} style={{ width: size.width, height: size.height }} aria-hidden="true" />
      {size.width > 0 && (
        <svg width={size.width} height={size.height} role="group" aria-label="Les offres dessinées comme des sommets : plus un sommet est haut, meilleure est la correspondance">
          {route && <path className="relief-route" d={route} />}

          {summits
            .slice()
            .sort((p, q) => p.y - q.y)
            .map(({ match, rank, x, y }) => {
              const active = match.id === selectedId;
              const named = rank < NAMED || active;
              const pole = poles.get(match.id) ?? 0;
              const lit = match.id === hover && !active;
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
                  className={lit ? `relief-summit relief-summit-lit ${tier}` : `relief-summit ${tier}`}
                  style={{ transform: `translate(${x}px, ${y}px)` }}
                  role="button"
                  aria-label={`${match.title}, ${match.company}, ${percent(match.score)} % de correspondance, rang ${rank + 1}`}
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
              {you || 'Vous'}
            </text>
            <circle r="3" />
          </g>
        </svg>
      )}

      {hovered && hovered.match.id !== selectedId && (
        <div className="relief-tip" style={{ left: hovered.x + 12, top: hovered.y - 44 }} role="tooltip">
          <strong>{hovered.match.title}</strong>
          <span>
            {[hovered.match.company, `${percent(hovered.match.score)}`, `rang ${hovered.rank + 1}`].filter(Boolean).join(' · ')}
          </span>
        </div>
      )}

      <div className="relief-tools" onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()}>
        <button type="button" aria-label="Agrandir" onClick={() => setView((current) => ({ ...current, zoom: Math.min(3, current.zoom * 1.25) }))}>
          +
        </button>
        <button type="button" aria-label="Réduire" onClick={() => setView((current) => ({ ...current, zoom: Math.max(0.6, current.zoom / 1.25) }))}>
          −
        </button>
        <button type="button" onClick={() => setView({ zoom: 1, x: 0, y: 0 })} disabled={view.zoom === 1 && view.x === 0 && view.y === 0}>
          Recentrer
        </button>
      </div>

      <dl className="relief-key">
        <div>
          <dt>
            <span className="relief-key-scale" />
          </dt>
          <dd>Plus un sommet est haut, mieux l’offre vous correspond</dd>
        </div>
        <div>
          <dt>
            <span className="relief-key-flag">01</span>
          </dt>
          <dd>Vos cinq meilleures offres</dd>
        </div>
        <div>
          <dt>
            <span className="relief-key-dot" />
          </dt>
          <dd>Les offres qui se ressemblent sont voisines (approximatif)</dd>
        </div>
        <div>
          <dt />
          <dd>Molette pour zoomer, glisser pour déplacer</dd>
        </div>
      </dl>
    </div>
  );
}
