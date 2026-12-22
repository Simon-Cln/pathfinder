/**
 * Isometric drawing of what the analysis does to a CV: the sheet comes apart into what is read
 * from it (field, skills, experience) above the base it was laid on.
 * Everything is placed in flat coordinates and projected, so parts stay in true perspective.
 */

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const ORIGIN = { x: 250, y: 360 };

/** Screen position of a point of the scene (x to the right-front, y to the left-front, z up). */
function iso(x: number, y: number, z: number): [number, number] {
  return [ORIGIN.x + (x - y) * COS, ORIGIN.y + (x + y) * SIN - z];
}

function points(corners: [number, number, number][]): string {
  return corners.map(([x, y, z]) => iso(x, y, z).map((n) => n.toFixed(1)).join(',')).join(' ');
}

interface SlabProps {
  /** Corner nearest the back, then size along x and y, base height and thickness. */
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tone: 'base' | 'sheet';
}

/** A box seen from above-front: top face, left face, right face, each in its own tone. */
function Slab({ x, y, z, w, d, h, tone }: SlabProps) {
  const top = z + h;
  return (
    <g className={`iso-${tone}`}>
      <polygon className="iso-left" points={points([[x, y + d, top], [x + w, y + d, top], [x + w, y + d, z], [x, y + d, z]])} />
      <polygon className="iso-right" points={points([[x + w, y, top], [x + w, y + d, top], [x + w, y + d, z], [x + w, y, z]])} />
      <polygon className="iso-top" points={points([[x, y, top], [x + w, y, top], [x + w, y + d, top], [x, y + d, top]])} />
    </g>
  );
}

/** Draws on the top face of a sheet: children are laid out flat, in the sheet's own plane. */
function Face({ x, y, z, children }: { x: number; y: number; z: number; children: React.ReactNode }) {
  const [ox, oy] = iso(x, y, z);
  return <g transform={`matrix(${COS} ${SIN} ${-COS} ${SIN} ${ox} ${oy})`}>{children}</g>;
}

const W = 190;
const D = 150;
const X = -W / 2;
const Y = -D / 2;
const LEVELS = [
  { z: 178, label: 'Field', note: 'what you are trained for' },
  { z: 112, label: 'Skills', note: 'what you can do' },
  { z: 46, label: 'Experience', note: 'what you have done' },
];

export default function IsoCv({ busy }: { busy: boolean }) {
  const [labelX] = iso(X + W, Y, 0);
  return (
    <svg
      viewBox="0 0 600 490"
      className={busy ? 'iso iso-busy' : 'iso'}
      role="img"
      aria-label="A CV separated into field, skills and experience"
    >
      {/* shadow and base */}
      <polygon className="iso-shadow" points={points([[X - 18, Y + 6, 0], [X + W + 30, Y + 6, 0], [X + W + 30, Y + D + 34, 0], [X - 18, Y + D + 34, 0]])} />
      <Slab x={X - 26} y={Y - 26} z={0} w={W + 52} d={D + 52} h={22} tone="base" />
      <Face x={X - 26} y={Y - 26} z={22}>
        <rect x="14" y="14" width={W + 24} height={D + 24} className="iso-inset" />
      </Face>

      {/* guides: the corners the sheets were lifted from */}
      {[
        [X, Y],
        [X + W, Y],
        [X + W, Y + D],
        [X, Y + D],
      ].map(([gx, gy]) => {
        const [x1, y1] = iso(gx, gy, 22);
        const [x2, y2] = iso(gx, gy, LEVELS[0].z);
        return <line key={`${gx}-${gy}`} className="iso-guide" x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}

      {/* the three sheets, lowest first so the upper ones paint over them */}
      <g className="iso-float iso-float-3">
        <Slab x={X} y={Y} z={LEVELS[2].z} w={W} d={D} h={4} tone="sheet" />
        <Face x={X} y={Y} z={LEVELS[2].z + 4}>
          {[26, 76].map((v) => (
            <g key={v}>
              <circle cx="22" cy={v + 6} r="5" className="iso-ink-fill" />
              <rect x="38" y={v} width="92" height="7" className="iso-ink-fill" />
              <rect x="38" y={v + 14} width="128" height="4" className="iso-ink-soft" />
              <rect x="38" y={v + 24} width="104" height="4" className="iso-ink-soft" />
            </g>
          ))}
          <line x1="22" y1="38" x2="22" y2="76" className="iso-ink-line" />
        </Face>
      </g>

      <g className="iso-float iso-float-2">
        <Slab x={X} y={Y} z={LEVELS[1].z} w={W} d={D} h={4} tone="sheet" />
        <Face x={X} y={Y} z={LEVELS[1].z + 4}>
          {[0, 1, 2, 3].flatMap((row) =>
            [0, 1, 2].map((col) => {
              const found = (row * 3 + col) % 4 !== 3;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={18 + col * 54}
                  y={20 + row * 30}
                  width={[44, 38, 46][col]}
                  height="16"
                  rx="2"
                  className={found ? 'iso-chip-found' : 'iso-chip-missing'}
                />
              );
            }),
          )}
        </Face>
      </g>

      <g className="iso-float iso-float-1">
        <Slab x={X} y={Y} z={LEVELS[0].z} w={W} d={D} h={4} tone="sheet" />
        <Face x={X} y={Y} z={LEVELS[0].z + 4}>
          <rect x="18" y="20" width="26" height="26" className="iso-signal-fill" />
          <rect x="54" y="22" width="96" height="9" className="iso-ink-fill" />
          <rect x="54" y="38" width="64" height="5" className="iso-ink-soft" />
          <rect x="18" y="70" width="154" height="4" className="iso-ink-soft" />
          <rect x="18" y="82" width="154" height="4" className="iso-ink-soft" />
          <rect x="18" y="94" width="110" height="4" className="iso-ink-soft" />
          {/* the line that reads the sheet while a file is being analysed */}
          <rect x="0" y="0" width={W} height="3" className="iso-scan" />
        </Face>
      </g>

      {/* what each sheet is */}
      {LEVELS.map(({ z, label, note }) => {
        const [x, y] = iso(X + W, Y, z + 4);
        return (
          <g key={label} className="iso-label">
            <path d={`M${x + 6} ${y}H${labelX + 54}`} />
            <circle cx={x + 6} cy={y} r="2.5" />
            <text x={labelX + 62} y={y - 3}>
              {label}
            </text>
            <text x={labelX + 62} y={y + 13} className="iso-note">
              {note}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
