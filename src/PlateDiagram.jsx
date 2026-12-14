import { quarterNumbering } from './solver/fdmSolver.js';

const W = 720;
const H = 640;
const MAX_W = 560;
const MAX_H = 500;

const BLUE = '#2563EB';
const GREEN = '#16A34A';
const ORANGE = '#D97706';

const clean = (v) => String(Number(v.toFixed(4)));

export default function PlateDiagram({ n, a, b, sx, sy, edges, symX = true, symY = true, wFactor, mode }) {
  // Type of each side: +1 clamped, -1 simply supported (older callers only pass sx and sy)
  const e = edges ?? { left: sx, right: sx, top: sy, bottom: sy };
  const unknowns = quarterNumbering(n, e);
  const idOf = new Map(unknowns.map((u) => [`${u.i},${u.j}`, u.id]));

  const k = Math.min(MAX_W / a, MAX_H / b);
  const pw = a * k;
  const ph = b * k;
  const ox = (W - pw) / 2;
  const oy = 44 + (MAX_H - ph) / 2;
  const x = (i) => ox + (i * pw) / n;
  const y = (j) => oy + (j * ph) / n;
  const cell = Math.min(pw / n, ph / n);

  const color = (side) => (e[side] > 0 ? BLUE : GREEN);
  const name = (side) => (e[side] > 0 ? 'Clamped (C)' : 'Simply supported (S)');

  const nodes = [];
  for (let j = 1; j < n; j++) {
    for (let i = 1; i < n; i++) {
      const fi = symX ? Math.min(i, n - i) : i;
      const fj = symY ? Math.min(j, n - j) : j;
      const id = idOf.get(`${fi},${fj}`);
      // highlighted part = always the 3rd quadrant (bottom-left, including the two centre lines)
      const solved = i <= n / 2 && j >= n / 2;
      // w1 is marked once: the bottom / left copy when the plate is mirrored in that direction
      const centre = id === 1 && (!symY || j >= n / 2) && (!symX || i <= n / 2);
      nodes.push({ i, j, id, solved, centre });
    }
  }

  const showValues = mode === 'values' && wFactor;
  const labelled = cell >= 20;
  const showW = cell >= 40;
  const r = Math.min(16, cell * 0.42);

  return (
    <svg className="plate-svg" style={{ maxHeight: 640 }} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Plate drawn with ${n} by ${n} divisions. Left side ${name('left')}, right side ${name('right')}, top side ${name('top')}, bottom side ${name('bottom')}.`}>
      <rect x={ox} y={oy} width={pw} height={ph} fill="#fff" />
      <rect x={ox} y={oy + ph / 2} width={pw / 2} height={ph / 2} fill="#DBEAFE" opacity="0.6" />

      {Array.from({ length: n + 1 }, (_, t) => (
        <g key={t}>
          <line x1={x(t)} y1={oy} x2={x(t)} y2={oy + ph} stroke="#CBD5E1" strokeWidth="1" />
          <line x1={ox} y1={y(t)} x2={ox + pw} y2={y(t)} stroke="#CBD5E1" strokeWidth="1" />
        </g>
      ))}

      {/* lines of symmetry */}
      {symY && (
        <line x1={ox - 12} y1={oy + ph / 2} x2={ox + pw + 12} y2={oy + ph / 2}
          stroke={ORANGE} strokeWidth="2.5" strokeDasharray="9 6" />
      )}
      {symX && (
        <line x1={ox + pw / 2} y1={oy - 12} x2={ox + pw / 2} y2={oy + ph + 12}
          stroke={ORANGE} strokeWidth="2.5" strokeDasharray="9 6" />
      )}

      {/* the four sides: blue = clamped, green = simply supported */}
      <line x1={ox} y1={oy} x2={ox} y2={oy + ph} stroke={color('left')} strokeWidth="6" strokeLinecap="square" />
      <line x1={ox + pw} y1={oy} x2={ox + pw} y2={oy + ph} stroke={color('right')} strokeWidth="6" strokeLinecap="square" />
      <line x1={ox} y1={oy} x2={ox + pw} y2={oy} stroke={color('top')} strokeWidth="6" strokeLinecap="square" />
      <line x1={ox} y1={oy + ph} x2={ox + pw} y2={oy + ph} stroke={color('bottom')} strokeWidth="6" strokeLinecap="square" />

      {/* nodes */}
      {nodes.map(({ i, j, id, solved, centre }) => {
        const cx = x(i);
        const cy = y(j);
        if (!labelled) {
          return <circle key={`${i}-${j}`} cx={cx} cy={cy} r={Math.max(1.5, cell * 0.12)}
            fill={solved ? BLUE : '#94A3B8'} />;
        }
        if (showValues) {
          const text = (wFactor[id - 1] * 1000).toFixed(2);
          const wBox = text.length * 6.6 + 8;
          return (
            <g key={`${i}-${j}`}>
              <rect className={solved ? 'pill-q' : 'pill-m'} x={cx - wBox / 2} y={cy - 9} width={wBox} height={18} rx={4} />
              <text className={solved ? 'pill-text-q' : 'pill-text-m'}
                x={cx} y={cy} textAnchor="middle" dominantBaseline="central">{text}</text>
            </g>
          );
        }
        return (
          <g key={`${i}-${j}`}>
            <circle cx={cx} cy={cy} r={r} fill={centre ? BLUE : solved ? '#BFDBFE' : '#E2E8F0'} />
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
              fontSize={Math.min(13, r * (showW ? 0.85 : 1))} fontWeight="600"
              fill={centre ? '#fff' : solved ? '#1E3A8A' : '#1E293B'}>
              {showW ? `w${id}` : id}
            </text>
          </g>
        );
      })}

      {/* side names */}
      <text x={ox + pw / 2} y={oy - 16} textAnchor="middle" fontSize="17" fill={color('top')}>{name('top')}</text>
      <text x={ox + pw / 2} y={oy + ph + 30} textAnchor="middle" fontSize="17" fill={color('bottom')}>{name('bottom')}</text>
      <text transform={`translate(${ox - 24} ${oy + ph / 2}) rotate(-90)`} textAnchor="middle" fontSize="17"
        fill={color('left')}>{name('left')}</text>
      <text transform={`translate(${ox + pw + 26} ${oy + ph / 2}) rotate(90)`} textAnchor="middle" fontSize="17"
        fill={color('right')}>{name('right')}</text>

      {/* plate size */}
      <text className="dim" x={ox + pw / 2} y={oy + ph + 56} textAnchor="middle">a = {clean(a)} m</text>
      <text className="dim" transform={`translate(${ox + pw + 52} ${oy + ph / 2}) rotate(90)`} textAnchor="middle">
        b = {clean(b)} m
      </text>
    </svg>
  );
}