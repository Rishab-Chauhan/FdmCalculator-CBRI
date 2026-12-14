import { buildNodeMap } from './solver/fdmSolver.js';

const W = 640;
const H = 445;
const MAX_W = 470;
const MAX_H = 290;

const clean = (v) => String(Number(v.toFixed(4)));

/** Hatch marks (clamped) or little pins (simply supported) along one edge. */
function EdgeMarks({ side, clamped, ox, oy, pw, ph }) {
  const geo = {
    left:   { base: (s) => [ox, oy + s],          out: [-1, 0], tan: [0, 1], len: ph },
    right:  { base: (s) => [ox + pw, oy + s],     out: [1, 0],  tan: [0, 1], len: ph },
    top:    { base: (s) => [ox + s, oy],          out: [0, -1], tan: [1, 0], len: pw },
    bottom: { base: (s) => [ox + s, oy + ph],     out: [0, 1],  tan: [1, 0], len: pw },
  }[side];
  const { base, out, tan, len } = geo;
  const items = [];

  if (clamped) {
    for (let s = 0; s + 7 <= len; s += 9) {
      const [bx, by] = base(s);
      items.push(
        <line key={s} className="hatch"
          x1={bx + tan[0] * 7} y1={by + tan[1] * 7}
          x2={bx + out[0] * 8} y2={by + out[1] * 8} />
      );
    }
  } else {
    const count = Math.max(2, Math.floor(len / 30));
    for (let t = 0; t < count; t++) {
      const [bx, by] = base(((t + 0.5) * len) / count);
      const cx = bx + out[0] * 10;
      const cy = by + out[1] * 10;
      const d = `M${bx},${by} L${cx + tan[0] * 6},${cy + tan[1] * 6} L${cx - tan[0] * 6},${cy - tan[1] * 6} Z`;
      items.push(<path key={t} className="pin" d={d} />);
    }
  }
  return <g>{items}</g>;
}

function ShadedRegion({ oddSide, symX, symY, ox, oy, pw, ph, n }) {
  if (!oddSide) {
    return (
      <rect className="quarter" x={ox} y={symY ? oy + ph / 2 : oy}
        width={symX ? pw / 2 : pw} height={symY ? ph / 2 : ph} />
    );
  }
  const dx = pw / n;
  const dy = ph / n;
  if (oddSide === 'right') {
    return (
      <>
        <rect className="quarter" x={ox} y={oy} width={pw - dx} height={ph / 2} />
        <rect className="quarter" x={ox + pw - dx} y={oy} width={dx} height={ph} />
      </>
    );
  }
  if (oddSide === 'left') {
    return (
      <>
        <rect className="quarter" x={ox + dx} y={oy} width={pw - dx} height={ph / 2} />
        <rect className="quarter" x={ox} y={oy} width={dx} height={ph} />
      </>
    );
  }
  if (oddSide === 'bottom') {
    return (
      <>
        <rect className="quarter" x={ox} y={oy} width={pw / 2} height={ph - dy} />
        <rect className="quarter" x={ox} y={oy + ph - dy} width={pw} height={dy} />
      </>
    );
  }
  return (
    <>
      <rect className="quarter" x={ox} y={oy + dy} width={pw / 2} height={ph - dy} />
      <rect className="quarter" x={ox} y={oy} width={pw} height={dy} />
    </>
  );
}

export default function PlateDiagram({ n, a, b, sx, sy, edges, symX = true, symY = true, wFactor, mode }) {
  // Type of each side: +1 clamped, -1 simply supported (older callers only pass sx and sy)
  const e = edges ?? { left: sx, right: sx, top: sy, bottom: sy };
  const { unknowns, oddSide, resolve } = buildNodeMap(n, e);
  const primarySet = new Set(unknowns.map((u) => `${u.i},${u.j}`));

  const k = Math.min(MAX_W / a, MAX_H / b);
  const pw = a * k;
  const ph = b * k;
  const ox = (W - pw) / 2;
  const oy = 56 + (MAX_H - ph) / 2;
  const x = (i) => ox + (i * pw) / n;
  const y = (j) => oy + (j * ph) / n;
  const cell = Math.min(pw / n, ph / n);

  const nodes = [];
  for (let j = 1; j < n; j++) {
    for (let i = 1; i < n; i++) {
      const rNode = resolve(i, j);
      const id = rNode ? rNode.id : null;
      const inQuarter = oddSide
        ? primarySet.has(`${i},${j}`)
        : (!symX || i <= n / 2) && (!symY || j >= n / 2);
      nodes.push({ i, j, id, inQuarter });
    }
  }

  const showValues = mode === 'values' && wFactor;
  const r = Math.min(11, cell * 0.4);
  const labelled = showValues ? cell >= 30 : cell >= 22;
  const ghostOff = Math.max(24, Math.min(cell * 0.65, 34));
  const gr = Math.min(10, r * 0.92);

  const ghostNodes = [];
  if (labelled && !showValues) {
    for (let j = 1; j < n; j++) {
      const rl = resolve(-1, j);
      if (rl) ghostNodes.push({ key: `gl-${j}`, cx: ox - ghostOff, cy: y(j), label: rl.sign < 0 ? `-${rl.id}` : `${rl.id}`, neg: rl.sign < 0 });
      const rr = resolve(n + 1, j);
      if (rr) ghostNodes.push({ key: `gr-${j}`, cx: ox + pw + ghostOff, cy: y(j), label: rr.sign < 0 ? `-${rr.id}` : `${rr.id}`, neg: rr.sign < 0 });
    }
    for (let i = 1; i < n; i++) {
      const rt = resolve(i, -1);
      if (rt) ghostNodes.push({ key: `gt-${i}`, cx: x(i), cy: oy - ghostOff, label: rt.sign < 0 ? `-${rt.id}` : `${rt.id}`, neg: rt.sign < 0 });
      const rb = resolve(i, n + 1);
      if (rb) ghostNodes.push({ key: `gb-${i}`, cx: x(i), cy: oy + ph + ghostOff, label: rb.sign < 0 ? `-${rb.id}` : `${rb.id}`, neg: rb.sign < 0 });
    }
  }

  return (
    <svg className="plate-svg" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Plate drawn with ${n} by ${n} divisions. The shaded part holds the unknown nodes.`}>
      <rect className="plate-fill" x={ox} y={oy} width={pw} height={ph} />
      <ShadedRegion oddSide={oddSide} symX={symX} symY={symY} ox={ox} oy={oy} pw={pw} ph={ph} n={n} />

      {Array.from({ length: n + 1 }, (_, t) => (
        <g key={t}>
          <line className="grid-line" x1={x(t)} y1={oy} x2={x(t)} y2={oy + ph} />
          <line className="grid-line" x1={ox} y1={y(t)} x2={ox + pw} y2={y(t)} />
        </g>
      ))}
      <rect className="plate-edge" x={ox} y={oy} width={pw} height={ph} />

      <EdgeMarks side="left" clamped={e.left > 0} {...{ ox, oy, pw, ph }} />
      <EdgeMarks side="right" clamped={e.right > 0} {...{ ox, oy, pw, ph }} />
      <EdgeMarks side="top" clamped={e.top > 0} {...{ ox, oy, pw, ph }} />
      <EdgeMarks side="bottom" clamped={e.bottom > 0} {...{ ox, oy, pw, ph }} />

      {ghostNodes.map(({ key, cx, cy, label, neg }) => (
        <g key={key}>
          <circle className={neg ? 'ghost-node-neg' : 'ghost-node'} cx={cx} cy={cy} r={gr} />
          <text className={neg ? 'ghost-text-neg' : 'ghost-text'}
            x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
            fontSize={Math.min(11.5, gr * 1.1)}>{label}</text>
        </g>
      ))}

      {nodes.map(({ i, j, id, inQuarter }) => {
        const cx = x(i);
        const cy = y(j);
        if (!labelled) {
          return <circle key={`${i}-${j}`} className={inQuarter ? 'dot-q' : 'dot-m'}
            cx={cx} cy={cy} r={Math.max(1.5, Math.min(3, cell * 0.2))} />;
        }
        if (showValues) {
          const text = (wFactor[id - 1] * 1000).toFixed(2);
          const wBox = text.length * 6.6 + 8;
          return (
            <g key={`${i}-${j}`}>
              <rect className={inQuarter ? 'pill-q' : 'pill-m'}
                x={cx - wBox / 2} y={cy - 9} width={wBox} height={18} rx={4} />
              <text className={inQuarter ? 'pill-text-q' : 'pill-text-m'}
                x={cx} y={cy} textAnchor="middle" dominantBaseline="central">{text}</text>
            </g>
          );
        }
        return (
          <g key={`${i}-${j}`}>
            <circle className={inQuarter ? 'node-q' : 'node-m'} cx={cx} cy={cy} r={r} />
            <text className={inQuarter ? 'node-text-q' : 'node-text-m'}
              x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
              fontSize={Math.min(13, r * 1.15)}>{id}</text>
          </g>
        );
      })}

      <text className="dim" x={ox + pw / 2} y={oy + ph + (labelled && !showValues ? ghostOff + 26 : 34)} textAnchor="middle">
        a = {clean(a)} m
      </text>
      <text className="dim" transform={`translate(${ox - (labelled && !showValues ? ghostOff + 26 : 28)} ${oy + ph / 2}) rotate(-90)`} textAnchor="middle">
        b = {clean(b)} m
      </text>
    </svg>
  );
}
