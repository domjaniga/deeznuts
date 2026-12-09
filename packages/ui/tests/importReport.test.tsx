import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ImportReport as Report } from '@felt/platform';
import { ImportReport } from '../src/components/ImportReport';

const report: Report = {
  files: [
    {
      path: 'f1/a.xml',
      status: 'imported',
      handsAdded: 12,
      duplicates: 3,
      warnings: ['9: odd action'],
    },
    { path: 'f1/b.xml', status: 'unchanged', handsAdded: 0, duplicates: 0, warnings: [] },
    {
      path: 'f1/c.xml',
      status: 'in-use',
      handsAdded: 0,
      duplicates: 0,
      warnings: [],
      reason: 'Changed less than 2 minutes ago.',
    },
    {
      path: 'f1/d.txt',
      status: 'unsupported',
      handsAdded: 0,
      duplicates: 0,
      warnings: [],
      reason: 'Unrecognised file format.',
    },
    {
      path: 'f1/e.xml',
      status: 'error',
      handsAdded: 0,
      duplicates: 0,
      warnings: [],
      reason: 'Invalid XML at line 3',
    },
  ],
  foldersNeedingAccess: [{ id: 'f2', label: 'Old folder' }],
  filesImported: 1,
  filesSkipped: 4,
  sessionsAdded: 1,
  handsAdded: 12,
  handsUpdated: 0,
  duplicates: 3,
  warnings: 1,
};

describe('I10: import report', () => {
  it('shows the totals', () => {
    render(<ImportReport report={report} />);
    const summary = screen.getByRole('status').textContent ?? '';
    expect(summary).toMatch(/12 hands added/);
    expect(summary).toMatch(/3 already stored/);
    expect(summary).toMatch(/1 warning/);
  });

  it('lists each file with its status and the reason when it was skipped', () => {
    render(<ImportReport report={report} />);
    expect(screen.getByText('f1/c.xml').closest('tr')?.textContent).toMatch(/still in use/i);
    expect(screen.getByText('f1/d.txt').closest('tr')?.textContent).toMatch(
      /Unrecognised file format/,
    );
    expect(screen.getByText('f1/e.xml').closest('tr')?.textContent).toMatch(
      /Invalid XML at line 3/,
    );
    expect(screen.getByText('f1/b.xml').closest('tr')?.textContent).toMatch(/unchanged/i);
  });

  it('shows parser warnings', () => {
    render(<ImportReport report={report} />);
    expect(screen.getByText(/9: odd action/)).toBeTruthy();
  });

  it('asks to grant access again for a folder and calls back', async () => {
    const onGrant = vi.fn();
    render(<ImportReport report={report} onGrantAccess={onGrant} />);
    await userEvent.click(screen.getByRole('button', { name: /grant access.*Old folder/i }));
    expect(onGrant).toHaveBeenCalledWith('f2');
  });
});
