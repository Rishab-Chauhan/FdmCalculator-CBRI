// ---------------------------------------------------------------------------
//  FDM plate solver  (Szilard, Theories and Applications of Plate Analysis, Ch. 5)
//  Pure JavaScript – no React, no Electron.  Can be tested with plain `node`.
//
//  Mesh: n divisions per side in BOTH directions, nodes i,j = 0..n.
//        dx = a/n,  dy = b/n,  alpha = dx/dy = a/b.
//  Edge nodes have w = 0.  Only one quarter of the plate is solved (double symmetry).
//  Ghost nodes outside an edge:  clamped -> +w (mirror),  simply supported -> -w.
//  Unknowns are numbered row by row from the plate centre outward (w1 = centre).
// ---------------------------------------------------------------------------

/** Signs of the ghost nodes: sx for the left/right edges, sy for the top/bottom edges. */
export function edgeSigns(boundaryCase, clampedPair = 'leftRight') {
  switch (boundaryCase) {
    case 1: return { sx: +1, sy: +1 };                       // all clamped
    case 2: return { sx: -1, sy: -1 };                       // all simply supported
    case 3:                                                  // one pair clamped, other pair simply supported
      return clampedPair === 'leftRight' ? { sx: +1, sy: -1 } : { sx: -1, sy: +1 };
    default: throw new Error(`Unknown boundary case: ${boundaryCase}`);
  }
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

/** Quarter-plate unknowns, numbered row by row from the centre outward. */
function buildUnknowns(n) {
  const m = Math.floor(n / 2);
  const unknowns = [];
  const idOf = new Map();
  let id = 0;
  for (let jj = m; jj >= 1; jj--) {
    for (let ii = m; ii >= 1; ii--) {
      id += 1;
      unknowns.push({ id, i: ii, j: jj });
      idOf.set(`${ii},${jj}`, id);
    }
  }
  return { unknowns, idOf };
}

/** Quarter-plate unknowns [{id, i, j}] – used by the UI to draw the node numbers. */
export function quarterNumbering(n) {
  return buildUnknowns(n).unknowns;
}

/**
 * Turn ANY grid position into  null (w = 0)  or  { id, sign } meaning  sign * w_id.
 *  1) outside the plate  -> mirror back inside, sign from the edge type
 *  2) on an edge         -> zero
 *  3) other quarter      -> mirror into the numbered quarter (sign +)
 */
function resolve(i, j, n, sx, sy, idOf) {
  let sign = 1;
  if (i < 0)      { i = -i;        sign *= sx; }
  else if (i > n) { i = 2 * n - i; sign *= sx; }
  if (j < 0)      { j = -j;        sign *= sy; }
  else if (j > n) { j = 2 * n - j; sign *= sy; }
  if (i === 0 || i === n || j === 0 || j === n) return null;
  const ii = Math.min(i, n - i);
  const jj = Math.min(j, n - j);
  return { id: idOf.get(`${ii},${jj}`), sign };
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
 * @param {1|2|3}  p.boundaryCase  1 all clamped, 2 all simply supported, 3 mixed
 * @param {'leftRight'|'topBottom'} [p.clampedPair='leftRight']  case 3: which pair is clamped
 *
 * Results are given in units of P = p0*dx^4/D (solution `w`) and as the
 * dimensionless factor  w / (p0*a^4/D)  (`wFactor`, like the book's 0.00247).
 */
export function solveFDM({ n, a = 1, b = a, boundaryCase, clampedPair = 'leftRight' }) {
  if (!Number.isInteger(n) || n < 2) throw new Error('n must be an integer >= 2');
  const alpha = a / b;
  const { sx, sy } = edgeSigns(boundaryCase, clampedPair);
  const { unknowns, idOf } = buildUnknowns(n);
  const stencil = buildStencil(alpha);
  const N = unknowns.length;

  const A = Array.from({ length: N }, () => new Array(N).fill(0));
  for (const u of unknowns) {
    for (const { dx, dy, c } of stencil) {
      const r = resolve(u.i + dx, u.j + dy, n, sx, sy, idOf);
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
      const r = resolve(i, j, n, sx, sy, idOf);
      row.push(r ? r.sign * wFactor[r.id - 1] : 0);
    }
    grid.push(row);
  }

  return {
    n, alpha, sx, sy, unknowns, stencil, A, rhs, w, wFactor, grid,
    equations: A.map(formatEquation),
  };
}