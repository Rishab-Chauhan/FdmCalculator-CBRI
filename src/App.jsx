import { useMemo, useState } from 'react';
import { solveFDM } from './solver/fdmSolver.js';
import PlateDiagram from './PlateDiagram.jsx';
import Results from './Results.jsx';
import './App.css';

const PRESETS = [4, 6, 8, 16];
const MAX_N = 20;

const CASES = [
  { id: 1, label: 'All four sides clamped' },
  { id: 2, label: 'All four sides simply supported' },
  { id: 3, label: 'Two sides clamped, two simply supported' },
  { id: 4, label: 'Three sides clamped, one side simply supported' },
  { id: 5, label: 'Three sides simply supported, one side clamped' },
];

const ODD_SIDES_SIMPLE = [
  { id: 'left', label: 'Left side simply supported' },
  { id: 'right', label: 'Right side simply supported' },
  { id: 'top', label: 'Top side simply supported' },
  { id: 'bottom', label: 'Bottom side simply supported' },
];

const ODD_SIDES_CLAMPED = [
  { id: 'left', label: 'Left side clamped' },
  { id: 'right', label: 'Right side clamped' },
  { id: 'top', label: 'Top side clamped' },
  { id: 'bottom', label: 'Bottom side clamped' },
];

const num = (s) => (s.trim() === '' ? NaN : Number(s));

export default function App() {
  const [a, setA] = useState('3');
  const [b, setB] = useState('3');
  const [n, setN] = useState('4');
  const [bc, setBc] = useState(1);
  const [pair, setPair] = useState('leftRight');
  const [oddSide, setOddSide] = useState('right');
  const [p0, setP0] = useState('');
  const [E, setE] = useState('');
  const [h, setH] = useState('');
  const [nu, setNu] = useState('');
  const [mode, setMode] = useState('numbers');

  const solved = useMemo(() => {
    const A = num(a), B = num(b), N = num(n);
    const errors = [];
    if (!(A > 0)) errors.push('Length a must be a number greater than 0.');
    if (!(B > 0)) errors.push('Length b must be a number greater than 0.');
    if (!Number.isInteger(N) || N < 2 || N > MAX_N) {
      errors.push(`Grid divisions must be a whole number from 2 to ${MAX_N}.`);
    }
    if (errors.length) return { errors };
    try {
      return {
        errors, A, B, N,
        result: solveFDM({ n: N, a: A, b: B, boundaryCase: bc, clampedPair: pair, oddSide, oddType: bc === 5 ? 'clamped' : 'simple' }),
      };
    } catch (e) {
      return { errors: [e.message] };
    }
  }, [a, b, n, bc, pair, oddSide]);

  const materialState = useMemo(() => {
    const vals = [p0, E, h, nu];
    const filled = vals.filter((v) => v.trim() !== '').length;
    if (filled === 0) return { material: null, hint: '' };
    const [P0, EE, H, NU] = vals.map(num);
    if (filled < 4) return { material: null, hint: 'Fill in all four values to get deflections in millimetres.' };
    if (![P0, EE, H, NU].every(Number.isFinite) || !(EE > 0) || !(H > 0) || NU < 0 || NU >= 0.5) {
      return { material: null, hint: 'Check the values: E and h must be above 0 and ν must be from 0 to 0.5.' };
    }
    return { material: { p0: P0, D: (EE * 1e6 * H ** 3) / (12 * (1 - NU * NU)) }, hint: '' };
  }, [p0, E, h, nu]);

  const ok = solved.errors.length === 0;

  return (
    <div className="app">
      <header className="top">
        <h1>FDM Calculator</h1>
        {/* <p>Deflection of a rectangular plate under uniform load, by the ordinary finite difference method.</p> */}
      </header>

      <div className="layout">
        <form className="inputs" onSubmit={(e) => e.preventDefault()} noValidate>
          <fieldset>
            <legend>Plate size</legend>
            <label className="field">
              <span>Length a, along x (m)</span>
              <input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} />
            </label>
            <label className="field">
              <span>Length b, along y (m)</span>
              <input inputMode="decimal" value={b} onChange={(e) => setB(e.target.value)} />
            </label>
          </fieldset>

          <fieldset>
            <legend>Grid</legend>
            <div className="presets" role="group" aria-label="Grid presets">
              {PRESETS.map((p) => (
                <button key={p} type="button" className={String(p) === n ? 'chip on' : 'chip'}
                  aria-pressed={String(p) === n} onClick={() => setN(String(p))}>
                  {p}×{p}
                </button>
              ))}
            </div>
            <label className="field">
              <span>Divisions per side (same in both directions)</span>
              <input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} />
            </label>
          </fieldset>

          <fieldset>
            <legend>Boundary condition</legend>
            {CASES.map((c) => (
              <label key={c.id} className="choice">
                <input type="radio" name="bc" checked={bc === c.id} onChange={() => setBc(c.id)} />
                <span>{c.label}</span>
              </label>
            ))}
            {bc === 3 && (
              <div className="sub">
                <label className="choice">
                  <input type="radio" name="pair" checked={pair === 'leftRight'} onChange={() => setPair('leftRight')} />
                  <span>Left and right clamped</span>
                </label>
                <label className="choice">
                  <input type="radio" name="pair" checked={pair === 'topBottom'} onChange={() => setPair('topBottom')} />
                  <span>Top and bottom clamped</span>
                </label>
              </div>
            )}
            {(bc === 4 || bc === 5) && (
              <div className="sub">
                {(bc === 4 ? ODD_SIDES_SIMPLE : ODD_SIDES_CLAMPED).map((s) => (
                  <label key={s.id} className="choice">
                    <input type="radio" name="oddSide" checked={oddSide === s.id} onChange={() => setOddSide(s.id)} />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          {/* <fieldset>
            <legend>Load and material (optional)</legend>
            <label className="field">
              <span>Uniform load p₀ (kN/m²)</span>
              <input inputMode="decimal" value={p0} onChange={(e) => setP0(e.target.value)} />
            </label>
            <label className="field">
              <span>Young’s modulus E (GPa)</span>
              <input inputMode="decimal" value={E} onChange={(e) => setE(e.target.value)} />
            </label>
            <label className="field">
              <span>Thickness h (m)</span>
              <input inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} />
            </label>
            <label className="field">
              <span>Poisson’s ratio ν</span>
              <input inputMode="decimal" value={nu} onChange={(e) => setNu(e.target.value)} />
            </label>
            {materialState.hint && <p className="hint">{materialState.hint}</p>}
          </fieldset> */}
        </form>

        <main className="workspace">
          {!ok && (
            <div className="errors" role="alert">
              <p>The calculation cannot run yet:</p>
              <ul>{solved.errors.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}

          {ok && (
            <>
              <section className="card" aria-label="Plate diagram">
                <div className="card-head">
                  <h2>Plate and nodes</h2>
                  <div className="seg" role="group" aria-label="Diagram labels">
                    <button type="button" className={mode === 'numbers' ? 'on' : ''}
                      aria-pressed={mode === 'numbers'} onClick={() => setMode('numbers')}>Node numbers</button>
                    {/* <button type="button" className={mode === 'values' ? 'on' : ''}
                      aria-pressed={mode === 'values'} onClick={() => setMode('values')}>Deflections</button> */}
                  </div>
                </div>
                <PlateDiagram n={solved.N} a={solved.A} b={solved.B}
                  sx={solved.result.sx} sy={solved.result.sy}
                  edges={solved.result.edges} symX={solved.result.symX} symY={solved.result.symY}
                  wFactor={solved.result.wFactor} mode={mode} />
                {/* <p className="legend">
                  Hatched edges are clamped; triangles are simply supported. The shaded quarter holds the unknowns
                  w₁ to w<sub>{solved.result.w.length}</sub>, and the other nodes repeat those numbers by symmetry.
                  {mode === 'values' && ' Deflections are shown as w / (p₀a⁴/D) × 10⁻³.'}
                </p> */}
              </section>

              <section className="card" aria-label="Results">
                <Results result={solved.result} a={solved.A} b={solved.B} n={solved.N}
                  material={materialState.material} />
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}