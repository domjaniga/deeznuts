import { useEffect, useRef, useState } from 'react';
import { allClasses, comboCount, gridFromText, gridToText, paintRect, type Grid } from '@felt/core';

const WEIGHTS = [100, 75, 50, 25] as const;
const CLASSES = allClasses();

/**
 * A 13x13 range picker. Click a cell or drag a rectangle to paint it with the chosen weight;
 * painting a cell that already has that weight clears it. The text box shows the same range in
 * the calculator's syntax and can be edited. Pairs sit on the diagonal, suited hands above it.
 */
export function RangeGrid({ value, onChange }: { value: Grid; onChange(next: Grid): void }) {
  const [weight, setWeight] = useState<number>(100);
  const [drag, setDrag] = useState<{ from: string; to: string; base: Grid; erase: boolean }>();
  const [draft, setDraft] = useState<string | undefined>();
  const [error, setError] = useState('');
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const shown = drag ? paintRect(drag.base, drag.from, drag.to, drag.erase ? 0 : weight) : value;

  // Finish a drag wherever the pointer is let go, even outside the grid.
  useEffect(() => {
    const up = (): void => {
      const d = dragRef.current;
      if (!d) return;
      setDrag(undefined);
      setDraft(undefined);
      onChange(paintRect(d.base, d.from, d.to, d.erase ? 0 : weight));
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  });

  const combos = comboCount(shown);
  const text = draft ?? gridToText(shown);
  const rows: string[][] = [];
  for (let r = 0; r < 13; r++) rows.push(CLASSES.slice(r * 13, r * 13 + 13));

  return (
    <div className="range-grid">
      <div role="radiogroup" aria-label="Weight" className="filters">
        {WEIGHTS.map((w) => (
          <label key={w}>
            <input
              type="radio"
              name="weight"
              checked={weight === w}
              aria-label={`${w}%`}
              onChange={() => setWeight(w)}
            />{' '}
            {w}%
          </label>
        ))}
      </div>
      <div className="range-summary">
        <p data-testid="combos">
          {Number.isInteger(combos) ? combos : combos.toFixed(1)} combos (
          {((combos / 1326) * 100).toFixed(1)}% of all hands)
        </p>
        <label>
          Range text{' '}
          <input
            type="text"
            aria-label="Range text"
            value={text}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => {
              setDraft(e.target.value);
              try {
                onChange(gridFromText(e.target.value));
                setError('');
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              }
            }}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => {
              setDraft(undefined);
              setError('');
            }}
          />
        </label>{' '}
        <button
          type="button"
          onClick={() => {
            setDraft(undefined);
            setError('');
            onChange({});
          }}
        >
          Clear
        </button>
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
      </div>
      <table role="grid" aria-label="Range grid" className="range-table">
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cls) => {
                const w = shown[cls] ?? 0;
                return (
                  <td key={cls}>
                    <button
                      type="button"
                      aria-pressed={w > 0}
                      aria-label={`${cls} ${w}%`}
                      className="range-cell"
                      data-pair={cls.length === 2}
                      data-suited={cls.endsWith('s')}
                      style={
                        w > 0
                          ? { background: `color-mix(in srgb, var(--accent) ${w}%, transparent)` }
                          : undefined
                      }
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setDrag({
                          from: cls,
                          to: cls,
                          base: value,
                          erase: (value[cls] ?? 0) === weight,
                        });
                      }}
                      onMouseEnter={() => drag && setDrag({ ...drag, to: cls })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onChange(
                            paintRect(value, cls, cls, (value[cls] ?? 0) === weight ? 0 : weight),
                          );
                        }
                      }}
                    >
                      {cls}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
