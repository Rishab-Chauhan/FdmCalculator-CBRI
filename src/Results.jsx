import { useState } from 'react';

const trim = (v) => String(parseFloat(v.toFixed(4)));
const sig = (v) => (v === 0 ? '0' : String(Number(v.toPrecision(5))));
const fix5 = (v) => v.toFixed(5);   // exactly 5 digits after the decimal point
const trimRhs = (v) => String(Number(v.toPrecision(6)));

// Exact w_max / (p0·a^4/D) for a SQUARE plate under uniform load (ν = 0.3).
// "mixed" = two opposite sides clamped, the other two simply supported.
// The first three values are the standard book values. "threeClamped" (three clamped + one simply
// supported side) and "threeSimple" (three simply supported + one clamped side) are not in the book:
// they come from a converged finite-difference solution (mesh 32/64/128, Richardson extrapolation).
const EXACT_WMAX = { clamped: 0.00126, simple: 0.00406, mixed: 0.00192, threeClamped: 0.00160, threeSimple: 0.00286 };

function Equation({ row, rhs }) {
  const terms = [];
  row.forEach((c, k) => {
    if (Math.abs(c) > 1e-12) terms.push({ c, k });
  });
  return (
    <span className="eq">
      {terms.map(({ c, k }, idx) => {
        const mag = Math.abs(c);
        const coef = Math.abs(mag - 1) < 1e-12 ? '' : trim(mag);
        return (
          <span key={k} className="term">
            {idx === 0
              ? (c < 0 ? '−' : '')
              : <span className="op">{c < 0 ? '−' : '+'}</span>}
            {coef}<i>w</i><sub>{k + 1}</sub>
          </span>
        );
      })}
      <span className="op">=</span>{Math.abs(rhs - 1) < 1e-12 ? '' : trimRhs(rhs)}<i>Δ</i>
    </span>
  );
}

function CopyButton({ getText, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      /* clipboard not available */
    }
  };
  return <button type="button" className="ghost" onClick={copy}>{done ? 'Copied' : label}</button>;
}

const TABS = [
  { id: 'equations', label: 'Equations' },
  { id: 'values', label: 'Values of w' },
  // { id: 'matrix', label: 'Matrix' },
  // { id: 'grid', label: 'Whole plate' },
];

export default function Results({ result, a, b, n, material }) {
  const [tab, setTab] = useState('equations');
  const { A, w, wFactor, grid, equations } = result;
  const N = w.length;
  // Δ is ALWAYS p0·a^4/(256·D). The solver works in units of p0·λ^4/D = p0·a^4/(n^4·D),
  // so every value is rescaled by 256/n^4 (this is 1 for the 4x4 grid).
  const k256 = 256 / n ** 4;
  const w256 = w.map((v) => v * k256);

  const real = material ? wFactor.map((f) => (f * material.p0 * a ** 4 * 1000) / material.D) : null;
  const peak = wFactor.reduce((best, v, i) => (Math.abs(v) > Math.abs(wFactor[best]) ? i : best), 0);

  // --- error of w1 against the exact value (square plates only) ---
  const isSquare = Math.abs(result.alpha - 1) < 1e-9;
  const kind = result.kind;   // 'clamped' | 'simple' | 'mixed' | 'threeClamped' | 'threeSimple'
  const exact = isSquare ? EXACT_WMAX[kind] : null;
  const w1Shown = Number(fix5(wFactor[peak]));   // the largest deflection (w1 when the plate is symmetric both ways)
  const errPct = exact ? ((w1Shown - exact) / exact) * 100 : null;

  const valuesTsv = () =>
  ['Node\tValue (Δ)']
    .concat(w.map((v, i) => `w${i + 1}\t${fix5(w256[i])}`))
    .join('\n');
  const gridTsv = () => grid.map((row) => row.join('\t')).join('\n');

  return (
    <div className="results">
      <div className="tabs" role="tablist" aria-label="Results">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`}
            aria-selected={tab === t.id} aria-controls={`panel-${t.id}`}
            className={tab === t.id ? 'tab on' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'equations' && (
        <div role="tabpanel" id="panel-equations" aria-labelledby="tab-equations">
          <p className="note">
            The stencil is applied at each of the {N} unknown nodes. Nodes that mirror each other share one value,
            so only a {result.symX && result.symY ? 'quarter' : 'half'} of the plate is solved. Here Δ = <i>p</i><sub>0</sub><i>a</i><sup>4</sup>/256<i>D</i> for every grid.
            {/* <i>P</i> = <i>p</i><sub>0</sub>Δ<i>x</i><sup>4</sup>/<i>D</i>,
            with Δ<i>x</i> = <i>a</i>/{n}. */}
          </p>
          <div className="toolbar">
            <CopyButton label="Copy equations" getText={() => equations.map((e) => e.replace(/= P$/, Math.abs(k256 - 1) < 1e-12 ? '= Δ' : `= ${trimRhs(k256)}Δ`)).join('\n')} />
          </div>
          <div tabIndex={0} role="region" aria-label="Equations, scrollable"
            style={{ maxHeight: 400, overflowY: 'auto', paddingRight: 8 }}>
            <ol className="equations">
              {A.map((row, r) => (
                <li key={r}><Equation row={row} rhs={k256} /></li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {tab === 'values' && (
        <div role="tabpanel" id="panel-values" aria-labelledby="tab-values">
          {/* <p className="note">
            The deflection factor is <i>w</i> divided by <i>p</i><sub>0</sub><i>a</i><sup>4</sup>/<i>D</i>, in the form the
            book prints (for example 0.00247).
            {!real && ' Enter the load and material values on the left to also get deflections in millimetres.'}
          </p> */}
          <div className="toolbar">
            <CopyButton label="Copy table" getText={valuesTsv} />
          </div>
          <div className="scroll" tabIndex={0} role="region" aria-label="Values of w, scrollable"
            style={{ maxHeight: 400, overflowY: 'auto' }}>
  <table className="data">
    <thead>
      <tr>
        <th scope="col" style={{ position: 'sticky', top: 0 }}>Node</th>
        <th scope="col" style={{ position: 'sticky', top: 0 }}>Value (Δ)</th>

        {/* 
        <th scope="col">w / (p₀a⁴/D)</th>
        {real && <th scope="col">w (mm)</th>}
        */}
      </tr>
    </thead>

    <tbody>
      {w.map((v, i) => (
        <tr key={i} className={i === peak ? 'peak' : undefined}>
          <th scope="row">
            <i>w</i><sub>{i + 1}</sub>
          </th>

          <td>{fix5(w256[i])}</td>

          {/*
          <td>{sig(wFactor[i])}</td>
          {real && <td>{sig(real[i])}</td>}
          */}
        </tr>
      ))}
    </tbody>
  </table>
</div>

          {/* Error of w1 (largest deflection) against the exact value */}
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
            {exact !== null ? (
              <>
                <p className="note" style={{ marginBottom: 4 }}>
                  <b>Error of <i>w</i><sub>{peak + 1}</sub></b> (largest deflection), where Δ = <i>p</i><sub>0</sub><i>a</i><sup>4</sup>/256<i>D</i> and
                  α = <i>p</i><sub>0</sub><i>a</i><sup>4</sup>/<i>D</i>
                </p>
                <p className="note" style={{ margin: '0 0 2px' }}>
                  <i>w</i><sub>{peak + 1}</sub> = {fix5(w256[peak])} Δ = ({fix5(w256[peak])} / 256) α = {fix5(wFactor[peak])} α
                </p>
                <p className="note" style={{ margin: '0 0 2px' }}>
                  Exact value = {fix5(exact)} α
                </p>
                <p className="note" style={{ margin: 0 }}>
                  Error = ({fix5(wFactor[peak])} − {fix5(exact)}) / {fix5(exact)} × 100 ={' '}
                  <b>{errPct >= 0 ? '+' : '−'}{Math.abs(errPct).toFixed(2)} %</b>
                </p>
              </>
            ) : (
              <p className="note" style={{ margin: 0 }}>
                The error is shown for square plates only, because the exact reference values are stored for square plates.
              </p>
            )}
          </div>
          {/* <p className="note small">The highlighted row is the largest deflection.</p> */}
        </div>
      )}

      {/* {tab === 'matrix' && (
        <div role="tabpanel" id="panel-matrix" aria-labelledby="tab-matrix">
          <p className="note">Coefficient matrix <b>A</b> in <b>A w</b> = <b>p</b>. Every entry of <b>p</b> equals <i>P</i>.</p>
          <div className="scroll">
            <table className="data matrix">
              <thead>
                <tr>
                  <th scope="col"></th>
                  {w.map((_, c) => <th key={c} scope="col"><i>w</i><sub>{c + 1}</sub></th>)}
                  <th scope="col" className="rhs"><i>p</i></th>
                </tr>
              </thead>
              <tbody>
                {A.map((row, r) => (
                  <tr key={r}>
                    <th scope="row">{r + 1}</th>
                    {row.map((v, c) => (
                      <td key={c} className={Math.abs(v) < 1e-12 ? 'zero' : undefined}>
                        {Math.abs(v) < 1e-12 ? '0' : trim(v)}
                      </td>
                    ))}
                    <td className="rhs"><i>P</i></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )} */}

      {tab === 'grid' && (
        <div role="tabpanel" id="panel-grid" aria-labelledby="tab-grid">
          <p className="note">
            Deflection factor <i>w</i> / (<i>p</i><sub>0</sub><i>a</i><sup>4</sup>/<i>D</i>) × 10<sup>−3</sup> at every node.
            Rows run from the top edge to the bottom edge. Edge nodes are zero.
          </p>
          <div className="toolbar">
            <CopyButton label="Copy grid" getText={gridTsv} />
          </div>
          <div className="scroll">
            <table className="data grid-table">
              <tbody>
                {grid.map((row, j) => (
                  <tr key={j}>
                    {row.map((v, i) => (
                      <td key={i} className={v === 0 ? 'zero' : undefined}>{v === 0 ? '0' : (v * 1000).toFixed(3)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}