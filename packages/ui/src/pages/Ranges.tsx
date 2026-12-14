import { useState } from 'react';
import type { Grid } from '@felt/core';
import { RangeGrid } from '../components/RangeGrid';

/** Build a range by painting the grid or typing it. Saving named ranges comes with the library (M6.5). */
export function Ranges() {
  const [grid, setGrid] = useState<Grid>({});
  return (
    <>
      <h1>Ranges</h1>
      <p className="lead">
        Click or drag across the grid to pick the hands in a range. Pairs are on the diagonal,
        suited hands above it, offsuit below. Pick a weight first to include a hand only part of the
        time.
      </p>
      <RangeGrid value={grid} onChange={setGrid} />
    </>
  );
}
