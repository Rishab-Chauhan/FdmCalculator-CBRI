// ---------------------------------------------------------------------------
//  FDM plate solver  (Szilard, Theories and Applications of Plate Analysis, Ch. 5)
//  Pure JavaScript – no React, no Electron.  Can be tested with plain `node`.
//
//  Mesh: n divisions per side in BOTH directions, nodes i,j = 0..n
//        (i runs left -> right, j runs top -> bottom).
//        dx = a/n,  dy = b/n,  alpha = dx/dy = a/b.
//  Edge nodes have w = 0.
//  Ghost nodes outside an edge:  clamped -> +w (mirror),  simply supported -> -w.
//
//  Symmetry:  if the LEFT and RIGHT edges are of the same type, the plate is symmetric about the
//  vertical centre line, so only the left half is solved (symX).  If TOP and BOTTOM are of the
//  same type, only one half in the vertical direction is solved (symY).
//  Cases 1-3 are symmetric both ways (a quarter plate is solved);
//  case 4 (three sides alike, one different) is symmetric one way only.
//
//  Numbering of the unknowns: row by row.
//    - a symmetric direction is numbered from the centre line outward,
//    - a direction without symmetry is numbered left -> right / top -> bottom.
//  w1 is the first node of the first row.
// ---------------------------------------------------------------------------

export const CLAMPED = 1;
export const SIMPLE = -1;
export const SIDES = ['left', 'right', 'top', 'bottom'];

/**
 * Type of each of the four edges:  +1 clamped, -1 simply supported.
 *  case 1: all clamped            case 2: all simply supported
 *  case 3: two opposite sides clamped, the other two simply supported (clampedPair)
 *  case 4: three sides alike, one different (oddSide is the different one;
 *          oddType 'simple' = three clamped + one simply supported, 'clamped' = the reverse)
 */
export function edgeConfig(boundaryCase, { clampedPair = 'leftRight', oddSide = 'right', oddType = 'simple' } = {}) {
  switch (boundaryCase) {
    case 1: return { left: CLAMPED, right: CLAMPED, top: CLAMPED, bottom: CLAMPED };
    case 2: return { left: SIMPLE, right: SIMPLE, top: SIMPLE, bottom: SIMPLE };
    case 3:
      return clampedPair === 'leftRight'
        ? { left: CLAMPED, right: CLAMPED, top: SIMPLE, bottom: SIMPLE }
        : { left: SIMPLE, right: SIMPLE, top: CLAMPED, bottom: CLAMPED };
    case 4:
    case 5: {
      if (!SIDES.includes(oddSide)) throw new Error(`Unknown side: ${oddSide}`);
      const effectiveOddType = boundaryCase === 5 ? 'clamped' : oddType;
      const same = effectiveOddType === 'simple' ? CLAMPED : SIMPLE;   // type of the three equal sides
      const e = { left: same, right: same, top: same, bottom: same };
      e[oddSide] = -same;
      return e;
    }
    default: throw new Error(`Unknown boundary case: ${boundaryCase}`);
  }
}

/** Kept for older code: signs of the left/right edges (sx) and top/bottom edges (sy). */
export function edgeSigns(boundaryCase, clampedPair = 'leftRight') {
  const e = edgeConfig(boundaryCase, { clampedPair });
  return { sx: e.left, sy: e.top };
}

/** Which directions are symmetric. */
export function symmetryOf(edges) {
  return { symX: edges.left === edges.right, symY: edges.top === edges.bottom };
}

/** 'clamped' | 'simple' | 'mixed' | 'threeClamped' | 'threeSimple' – used to pick the exact reference value. */
export function boundaryKind(edges) {
  const clamped = SIDES.filter((s) => edges[s] === CLAMPED).length;
  if (clamped === 4) return 'clamped';
  if (clamped === 0) return 'simple';
  if (clamped === 2) return 'mixed';
  return clamped === 3 ? 'threeClamped' : 'threeSimple';
}

/**
 * 13-point biharmonic stencil, in units of 1/dx^4  (book Fig. 5.1.9a).
 * For alpha = 1 this is the p.252 stencil: 20, -8, +2, +1.
 */
export function buildStencil(alpha = 1) {
  const a2 = alpha * alpha;
  const a4 = a2 * a2;
  const s = [{ dx: 0, dy: 0, c: 6 + 6 * a4 + 8 * a2 }];
  for (const d of [-1, 1]) {
    s.push({ dx: d, dy: 0, c: -4 * (1 + a2) });
    s.push({ dx: 0, dy: d, c: -4 * a2 * (1 + a2) });
    s.push({ dx: d * 2, dy: 0, c: 1 });
    s.push({ dx: 0, dy: d * 2, c: a4 });
    for (const e of [-1, 1]) s.push({ dx: d, dy: e, c: 2 * a2 });
  }
  return s;
}

const range = (from, to) => {
  const out = [];
  if (from <= to) for (let v = from; v <= to; v++) out.push(v);
  else for (let v = from; v >= to; v--) out.push(v);
  return out;
};

/** Identify the exceptional side when three sides share one type and one differs; otherwise null. */
export function exceptionalSideOf(edges) {
  if (!edges) return null;
  const { left, right, top, bottom } = edges;
  if (left !== right && top === bottom) return left !== top ? 'left' : 'right';
  if (top !== bottom && left === right) return top !== left ? 'top' : 'bottom';
  return null;
}

/** Unknowns, numbered according to symmetry or three-and-one exceptional-side rules. */
function buildUnknowns(n, edges) {
  const m = Math.floor(n / 2);
  const unknowns = [];
  const idOf = new Map();
  const add = (i, j) => {
    const id = unknowns.length + 1;
    unknowns.push({ id, i, j });
    idOf.set(`${i},${j}`, id);
  };

  const oddSide = exceptionalSideOf(edges);
  if (oddSide) {
    const horiz = oddSide === 'left' || oddSide === 'right';
    const exc = oddSide === 'right' || oddSide === 'bottom' ? n - 1 : 1;
    const perps = exc === n - 1 ? range(n - 2, 1) : range(2, n - 1);
    const syms = range(m, 1);
    for (const s of syms) {
      for (const p of perps) {
        if (horiz) add(p, s);
        else add(s, p);
      }
    }
    for (const a of range(1, n - 1)) {
      if (horiz) add(exc, a);
      else add(a, exc);
    }
    return { unknowns, idOf, oddSide };
  }

  const { symX, symY } = edges ? symmetryOf(edges) : { symX: true, symY: true };
  const xs = symX ? range(m, 1) : range(1, n - 1);   // centre outward, or left -> right
  const ys = symY ? range(m, 1) : range(1, n - 1);   // centre outward, or top -> bottom
  for (const jj of ys) {
    for (const ii of xs) add(ii, jj);
  }
  return { unknowns, idOf, oddSide: null };
}

/** Map an interior coordinate (i, j) to its canonical unknown coordinate. */
function canonicalCoord(i, j, n, edges, oddSide) {
  if (oddSide === 'right')  return i === n - 1 ? [i, j] : [i, Math.min(j, n - j)];
  if (oddSide === 'left')   return i === 1     ? [i, j] : [i, Math.min(j, n - j)];
  if (oddSide === 'bottom') return j === n - 1 ? [i, j] : [Math.min(i, n - i), j];
  if (oddSide === 'top')    return j === 1     ? [i, j] : [Math.min(i, n - i), j];
  const { symX, symY } = edges ? symmetryOf(edges) : { symX: true, symY: true };
  return [symX ? Math.min(i, n - i) : i, symY ? Math.min(j, n - j) : j];
}

/**
 * Turn ANY grid position into  null (w = 0)  or  { id, sign } meaning  sign * w_id.
 *  1) outside the plate  -> mirror back inside, sign from the type of that edge
 *  2) on an edge         -> zero
 *  3) symmetric partner  -> mirror into the numbered part (sign +)
 */
function resolve(i, j, n, edges, oddSide, idOf) {
  let sign = 1;
  if (i < 0)      { i = -i;        sign *= edges.left; }
  else if (i > n) { i = 2 * n - i; sign *= edges.right; }
  if (j < 0)      { j = -j;        sign *= edges.top; }
  else if (j > n) { j = 2 * n - j; sign *= edges.bottom; }
  if (i === 0 || i === n || j === 0 || j === n) return null;
  const [ii, jj] = canonicalCoord(i, j, n, edges, oddSide);
  return { id: idOf.get(`${ii},${jj}`), sign };
}

/**
 * Build the node numbering and coordinate resolver for UI and solver.
 */
export function buildNodeMap(n, edges) {
  const { unknowns, idOf, oddSide } = buildUnknowns(n, edges);
  return {
    unknowns,
    idOf,
    oddSide,
    resolve: (i, j) => resolve(i, j, n, edges, oddSide, idOf),
  };
}

/**
 * Unknowns [{id, i, j}] – used by the UI to draw the node numbers.
 * Pass the edge types (result.edges) to get the numbering of cases without full symmetry.
 */
export function quarterNumbering(n, edges) {
  return buildUnknowns(n, edges).unknowns;
}

/** Gaussian elimination with partial pivoting (A is not symmetric). */
export function solveLinear(A, b) {
  const N = b.length;
  const M = A.map((row, r) => [...row, b[r]]);
  for (let col = 0; col < N; col++) {
    let piv = col;
    for (let r = col + 1; r < N; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) throw new Error('Matrix is singular');
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = col + 1; r < N; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= N; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(N).fill(0);
  for (let r = N - 1; r >= 0; r--) {
    let sum = M[r][N];
    for (let c = r + 1; c < N; c++) sum -= M[r][c] * x[c];
    x[r] = sum / M[r][r];
  }
  return x;
}

const fmt = (v) => String(parseFloat(v.toFixed(4)));

/** "20w1 - 16w2 + 8w4 = P" */
function formatEquation(row) {
  let s = '';
  row.forEach((c, k) => {
    if (Math.abs(c) < 1e-12) return;
    const mag = Math.abs(c);
    const body = (Math.abs(mag - 1) < 1e-12 ? '' : fmt(mag)) + `w${k + 1}`;
    if (s === '') s = (c < 0 ? '-' : '') + body;
    else s += (c < 0 ? ' - ' : ' + ') + body;
  });
  return `${s} = P`;
}

/**
 * Main entry point.
 * @param {object} p
 * @param {number} p.n             divisions per side (same in x and y), >= 2
 * @param {number} [p.a=1]         plate length in x
 * @param {number} [p.b=a]         plate length in y
 * @param {1|2|3|4} p.boundaryCase 1 all clamped, 2 all simply supported, 3 two opposite sides clamped,
 *                                 4 three sides alike + one different
 * @param {'leftRight'|'topBottom'} [p.clampedPair='leftRight']  case 3: which pair is clamped
 * @param {'left'|'right'|'top'|'bottom'} [p.oddSide='right']    case 4: the side that differs
 * @param {'simple'|'clamped'} [p.oddType='simple']              case 4: type of the side that differs
 *
 * Results are given in units of P = p0*dx^4/D (solution `w`) and as the
 * dimensionless factor  w / (p0*a^4/D)  (`wFactor`, like the book's 0.00247).
 */
export function solveFDM({ n, a = 1, b = a, boundaryCase, clampedPair = 'leftRight', oddSide = 'right', oddType = 'simple' }) {
  if (!Number.isInteger(n) || n < 2) throw new Error('n must be an integer >= 2');
  const alpha = a / b;
  const edges = edgeConfig(boundaryCase, { clampedPair, oddSide, oddType });
  const { symX, symY } = symmetryOf(edges);
  const { unknowns, idOf, oddSide: excSide } = buildUnknowns(n, edges);
  const stencil = buildStencil(alpha);
  const N = unknowns.length;

  const A = Array.from({ length: N }, () => new Array(N).fill(0));
  for (const u of unknowns) {
    for (const { dx, dy, c } of stencil) {
      const r = resolve(u.i + dx, u.j + dy, n, edges, excSide, idOf);
      if (r) A[u.id - 1][r.id - 1] += c * r.sign;
    }
  }
  const rhs = new Array(N).fill(1);                  // every equation = 1 * P
  const w = solveLinear(A, rhs);                     // in units of P = p0*dx^4/D
  const k = 1 / n ** 4;                              // (dx/a)^4  ->  p0*a^4/D
  const wFactor = w.map((v) => v * k);

  // Values at ALL nodes (0..n) – edge nodes are zero
  const grid = [];
  for (let j = 0; j <= n; j++) {
    const row = [];
    for (let i = 0; i <= n; i++) {
      const r = resolve(i, j, n, edges, excSide, idOf);
      row.push(r ? r.sign * wFactor[r.id - 1] : 0);
    }
    grid.push(row);
  }

  return {
    n, alpha, edges, symX, symY, oddSide: excSide, kind: boundaryKind(edges),
    sx: edges.left, sy: edges.top,                   // kept for older code
    unknowns, stencil, A, rhs, w, wFactor, grid,
    equations: A.map(formatEquation),
  };
}