import {TextField} from '@mui/material';
import type {ColumnDef} from '@tanstack/react-table';
import {useTable} from '@tanstack/react-table';
import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {ReactNode} from 'react';
import {describe, expect, it, vi} from 'vitest';

import type {DataTableFeatures} from '../core/features';
import {dataTableFeatures} from '../core/features';
import {render, CORE_ROW_MODEL_ONLY} from '../test/test-utils';
import type {DataTableColumnDef} from '../types';
import {RowDetailPanel, type RowDetailPanelProps} from './RowDetailPanel';
import type {RowDetailState} from './useRowDetail';

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
  readonly [key: string]: unknown;
}

const ADA: Person = {id: 'p1', name: 'Ada Lovelace', team: 'Engines'};

const columns: DataTableColumnDef<Person>[] = [
  {id: 'team', accessorKey: 'team', header: 'Team', mobileOrder: 2},
  {id: 'name', accessorKey: 'name', header: 'Name', mobileOrder: 1},
];

function state(overrides: Partial<RowDetailState<Person>> = {}): RowDetailState<Person> {
  return {
    current: {id: ADA.id, row: ADA, index: 12},
    total: 248,
    pending: false,
    canPrevious: true,
    canNext: true,
    open: vi.fn(),
    close: vi.fn(),
    step: vi.fn(),
    ...overrides,
  };
}

type HarnessProps = Omit<RowDetailPanelProps<Person>, 'table' | 'renderRowDetail'> & {
  readonly columns?: readonly DataTableColumnDef<Person>[];
  readonly body?: ReactNode;
};

function Harness({columns: cols = columns, body, ...props}: Readonly<HarnessProps>) {
  const table = useTable({
    features: dataTableFeatures,
    ...CORE_ROW_MODEL_ONLY,
    data: [ADA],
    columns: cols as ColumnDef<DataTableFeatures, Person>[],
    getRowId: (row) => row.id,
  });
  return (
    <RowDetailPanel table={table} renderRowDetail={(row) => body ?? <p>{`Detail of ${row.name}`}</p>} {...props} />
  );
}

function renderPanel(props: Partial<HarnessProps> = {}) {
  const detail = props.detail ?? state();
  const utils = render(<Harness position="right" fullScreen={false} {...props} detail={detail} />);
  const rerender = (next: Partial<HarnessProps>) =>
    utils.rerender(<Harness position="right" fullScreen={false} {...props} detail={detail} {...next} />);
  return {detail, rerender};
}

const panel = () => screen.getByRole('dialog');

describe('RowDetailPanel', () => {
  it('renders a temporary drawer on the right at 480 px', () => {
    renderPanel();
    expect(screen.getByRole('presentation')).toHaveClass('MuiDrawer-anchorRight');
    expect(panel()).toHaveStyle({width: '480px'});
    expect(screen.getByText('Detail of Ada Lovelace')).toBeInTheDocument();
  });

  it('renders at the bottom at 50vh', () => {
    renderPanel({position: 'bottom'});
    expect(screen.getByRole('presentation')).toHaveClass('MuiDrawer-anchorBottom');
    // jsdom resolves `vh` against its window, so 50vh reads back as half of it.
    expect(panel()).toHaveStyle({height: `${window.innerHeight / 2}px`});
  });

  it('is full screen on a phone whatever the position', () => {
    renderPanel({fullScreen: true});
    expect(panel()).toHaveStyle({width: '100%', height: '100%'});
  });

  it('renders nothing while closed', () => {
    renderPanel({detail: state({current: null})});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title, the index, prev, next and close, each labelled', () => {
    renderPanel({renderTitle: (row) => `Person ${row.id}`});
    const dialog = within(panel());
    expect(dialog.getByRole('heading', {name: 'Person p1'})).toBeInTheDocument();
    expect(dialog.getByText('12 of 248')).toBeInTheDocument();
    expect(dialog.getByRole('button', {name: 'Previous row'})).toBeEnabled();
    expect(dialog.getByRole('button', {name: 'Next row'})).toBeEnabled();
    expect(dialog.getByRole('button', {name: 'Close'})).toBeEnabled();
  });

  it('uses the primary column value as the title by default', () => {
    renderPanel();
    expect(within(panel()).getByRole('heading', {name: 'Ada Lovelace'})).toBeInTheDocument();
  });

  it('is named by its heading, so it announces the row it opened on', () => {
    renderPanel();
    expect(screen.getByRole('dialog', {name: 'Ada Lovelace'})).toBeInTheDocument();
  });

  it('sits at the modal layer, above an app bar one layer over the drawers', () => {
    renderPanel();
    // The default theme's `zIndex.modal`; a temporary drawer alone would sit at `zIndex.drawer`, 1200.
    expect(screen.getByRole('presentation')).toHaveStyle({zIndex: '1300'});
  });

  it('falls back to the panel name when the primary column holds no text', () => {
    renderPanel({columns: [{id: 'shape', accessorFn: () => ({kind: 'circle'}), header: 'Shape'}]});
    expect(within(panel()).getByRole('heading', {name: 'Row detail'})).toBeInTheDocument();
  });

  it('moves focus to the heading on open', () => {
    renderPanel();
    expect(within(panel()).getByRole('heading')).toHaveFocus();
  });

  it('shows a dash for the index once a refetch dropped the row, and disables the steps it cannot take', () => {
    renderPanel({detail: state({current: {id: ADA.id, row: ADA, index: null}, canPrevious: false, canNext: false})});
    const dialog = within(panel());
    expect(dialog.getByText('- of 248')).toBeInTheDocument();
    expect(dialog.getByRole('button', {name: 'Previous row'})).toBeDisabled();
    expect(dialog.getByRole('button', {name: 'Next row'})).toBeDisabled();
  });

  it('steps with the buttons and closes with the close button', async () => {
    const {detail} = renderPanel();
    const dialog = within(panel());
    await userEvent.click(dialog.getByRole('button', {name: 'Next row'}));
    expect(detail.step).toHaveBeenLastCalledWith('next');
    await userEvent.click(dialog.getByRole('button', {name: 'Previous row'}));
    expect(detail.step).toHaveBeenLastCalledWith('previous');
    await userEvent.click(dialog.getByRole('button', {name: 'Close'}));
    expect(detail.close).toHaveBeenCalledTimes(1);
  });

  it('steps on J and K and the arrows, and closes on Escape', async () => {
    const {detail} = renderPanel();
    await userEvent.keyboard('j');
    expect(detail.step).toHaveBeenLastCalledWith('next');
    await userEvent.keyboard('k');
    expect(detail.step).toHaveBeenLastCalledWith('previous');
    await userEvent.keyboard('{ArrowDown}');
    expect(detail.step).toHaveBeenLastCalledWith('next');
    await userEvent.keyboard('x');
    expect(detail.step).toHaveBeenCalledTimes(3);
    await userEvent.keyboard('{Escape}');
    expect(detail.close).toHaveBeenCalledTimes(1);
  });

  it('does not step while typing in an input inside the panel', async () => {
    const {detail} = renderPanel({body: <TextField label="Note" />});
    await userEvent.type(screen.getByRole('textbox', {name: 'Note'}), 'jk');
    expect(screen.getByRole('textbox', {name: 'Note'})).toHaveValue('jk');
    expect(detail.step).not.toHaveBeenCalled();
  });

  it('shows progress while a page is pending', () => {
    const {rerender} = renderPanel({detail: state({pending: true})});
    expect(within(panel()).getByRole('progressbar', {name: 'Loading data...'})).toBeInTheDocument();
    rerender({detail: state()});
    expect(within(panel()).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('keeps showing the row while it slides out', () => {
    const {rerender} = renderPanel();
    rerender({detail: state({current: null})});
    expect(screen.getByText('Detail of Ada Lovelace')).toBeInTheDocument();
  });
});
