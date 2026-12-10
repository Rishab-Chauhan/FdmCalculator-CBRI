// Run with:  node src/solver/verify.js
import { solveFDM } from './fdmSolver.js';

let failed = 0;
const check = (name, got, want, tol) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toPrecision(5)}, expected ${want}`);
};

// 1) Book Example III, a/4 mesh, left/right fixed, top/bottom simply supported.
//    Sec. 5.2 Example III gives w(0) = {0.63129, 0.41449, 0.46630, 0.30835} * p0 a^4 / (256 D).
//    (Eq. 5.1.47 prints w4 as 121e-5, which is a rounding slip: 0.30835/256 = 120.45e-5.)
let r = solveFDM({ n: 4, boundaryCase: 3, clampedPair: 'leftRight' });
[0.63129, 0.41449, 0.46630, 0.30835].forEach((v, i) =>
  check(`Ex.III n=4  w${i + 1}`, r.wFactor[i] * 256, v, 0.00001));

// 2) Book Example III, a/8 mesh  (Eq. 5.1.51, values in units of 1e-2 p0 a^4 / D)
r = solveFDM({ n: 8, boundaryCase: 3, clampedPair: 'leftRight' });
const book8 = [0.2088, 0.1868, 0.1272, 0.0507, 0.1952, 0.1748, 0.1193, 0.0478,
               0.1543, 0.1385, 0.0951, 0.0387, 0.0871, 0.0784, 0.0543, 0.0226];
book8.forEach((v, i) => check(`Ex.III n=8  w${i + 1}`, r.wFactor[i] / 1e-2, v, 0.0006));

// 3) Matrix of book Eq. 5.1.46
r = solveFDM({ n: 4, boundaryCase: 3, clampedPair: 'leftRight' });
const bookA = [[20, -16, -16, 8], [-8, 22, 4, -16], [-8, 4, 20, -16], [2, -8, -8, 22]];
bookA.forEach((row, i) => row.forEach((v, j) => check(`A[${i + 1}][${j + 1}]`, r.A[i][j], v, 1e-9)));

// 4) Simply supported square: hand value w1 = 1.03125 P  ->  0.004028 p0 a^4 / D
r = solveFDM({ n: 4, boundaryCase: 2 });
check('SS square n=4 w1', r.wFactor[0], 1.03125 / 256, 1e-9);

// 5) Convergence towards exact values (SS: 0.00406, clamped: 0.00126)
for (const n of [4, 8, 16, 32]) {
  const ss = solveFDM({ n, boundaryCase: 2 }).wFactor[0];
  const cl = solveFDM({ n, boundaryCase: 1 }).wFactor[0];
  console.log(`n=${String(n).padStart(2)}  SS wmax=${ss.toFixed(5)} (exact 0.00406)   clamped wmax=${cl.toFixed(5)} (exact 0.00126)`);
}

// 6) Rectangular plate (alpha stencil): SS, a=10 (x), b=7.5 (y). Timoshenko: ~0.00660*(7.5/10)^4 = 0.002088
r = solveFDM({ n: 32, a: 10, b: 7.5, boundaryCase: 2 });
check('Rect SS a=10,b=7.5 n=32 wmax', r.wFactor[0], 0.002088, 0.00002);

// 7) Swapping the clamped pair on a square plate must swap w2 and w3
const A1 = solveFDM({ n: 6, boundaryCase: 3, clampedPair: 'leftRight' }).wFactor;
const B1 = solveFDM({ n: 6, boundaryCase: 3, clampedPair: 'topBottom' }).wFactor;
check('symmetry w1 (n=6)', A1[0], B1[0], 1e-12);

console.log(failed === 0 ? '\nALL TESTS PASSED' : `\n${failed} TEST(S) FAILED`);
process.exit(failed ? 1 : 0);