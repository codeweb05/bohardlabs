/**
 * `RowActionsMenu` in isolation. The table and the card view both mount it per row, and
 * most of it is covered through them; what is pinned here is what those callers cannot
 * produce: an empty action list, and a `rowActions` array that is a new reference on a
 * later render (the usual case, since consumers declare it inline).
 */
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {RowActionsMenu} from './RowActionsMenu';
import {render, screen} from './test/test-utils';
import type {RowAction} from './types';

interface Item {
  readonly id: string;
  readonly name: string;
  readonly [key: string]: unknown;
}

const row: Item = {id: 'row-1', name: 'Detergent'};

function anchor(): HTMLElement {
  const element = document.createElement('button');
  document.body.append(element);
  return element;
}

describe('RowActionsMenu', () => {
  it('renders nothing for an empty action list', () => {
    // An empty menu would still open a popover: a blank paper with nothing to pick.
    render(<RowActionsMenu<Item> actions={[]} row={row} rowId={row.id} anchorEl={anchor()} onClose={() => {}} />);

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps the open menu in place through a re-render that changes nothing', () => {
    const actions: RowAction<Item>[] = [{id: 'edit', label: 'Edit', onClick: () => {}}];
    const anchorEl = anchor();
    const onClose = vi.fn();
    const {rerender} = render(
      <RowActionsMenu<Item> actions={actions} row={row} rowId={row.id} anchorEl={anchorEl} onClose={onClose} />,
    );
    const item = screen.getByRole('menuitem', {name: 'Edit'});

    rerender(<RowActionsMenu<Item> actions={actions} row={row} rowId={row.id} anchorEl={anchorEl} onClose={onClose} />);

    expect(screen.getByRole('menuitem', {name: 'Edit'})).toBe(item);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('picks up a new action list and still hands the row and its context to the handler', async () => {
    const user = userEvent.setup();
    const anchorEl = anchor();
    const onClose = vi.fn();
    const onArchive = vi.fn<RowAction<Item>['onClick']>();
    const {rerender} = render(
      <RowActionsMenu<Item>
        actions={[{id: 'edit', label: 'Edit', onClick: () => {}}]}
        row={row}
        rowId={row.id}
        anchorEl={anchorEl}
        onClose={onClose}
      />,
    );

    rerender(
      <RowActionsMenu<Item>
        actions={[
          {id: 'edit', label: 'Edit', onClick: () => {}},
          {id: 'archive', label: 'Archive', onClick: onArchive},
        ]}
        row={row}
        rowId={row.id}
        anchorEl={anchorEl}
        onClose={onClose}
      />,
    );
    await user.click(screen.getByRole('menuitem', {name: 'Archive'}));

    expect(onArchive).toHaveBeenCalledWith(row, expect.objectContaining({openRowDetail: expect.any(Function)}));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('disabledReason', () => {
    interface Role {
      readonly id: string;
      readonly name: string;
      readonly users: number;
      readonly [key: string]: unknown;
    }

    const remove: RowAction<Role> = {
      id: 'delete',
      label: 'Delete',
      onClick: () => {},
      disabled: (role) => role.users > 0,
      disabledReason: (role) => `Used by ${role.users} people`,
    };

    function open(role: Role, actions: readonly RowAction<Role>[] = [remove]) {
      render(
        <RowActionsMenu<Role> actions={actions} row={role} rowId={role.id} anchorEl={anchor()} onClose={() => {}} />,
      );
    }

    it("shows the row's reason under a disabled action, as its accessible description", () => {
      open({id: 'r1', name: 'Editor', users: 3});

      const item = screen.getByRole('menuitem', {name: 'Delete'});
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveAccessibleDescription('Used by 3 people');
      expect(screen.getByText('Used by 3 people')).toBeVisible();
    });

    it('shows no reason on a row where the action is enabled', () => {
      open({id: 'r2', name: 'Viewer', users: 0});

      const item = screen.getByRole('menuitem', {name: 'Delete'});
      expect(item).not.toHaveAttribute('aria-disabled');
      expect(item).not.toHaveAttribute('aria-describedby');
      expect(screen.queryByText(/used by/i)).not.toBeInTheDocument();
    });

    it('takes a fixed string, and treats an empty one as no reason', () => {
      open({id: 'r3', name: 'Owner', users: 1}, [
        {id: 'a', label: 'Rename', onClick: () => {}, disabled: true, disabledReason: 'Built-in roles keep their name'},
        {id: 'b', label: 'Archive', onClick: () => {}, disabled: true, disabledReason: ''},
      ]);

      expect(screen.getByRole('menuitem', {name: 'Rename'})).toHaveAccessibleDescription(
        'Built-in roles keep their name',
      );
      expect(screen.getByRole('menuitem', {name: 'Archive'})).not.toHaveAttribute('aria-describedby');
    });

    it('lets the arrow keys reach a disabled item that carries a reason', async () => {
      const user = userEvent.setup();
      const edit: RowAction<Role> = {id: 'edit', label: 'Edit', onClick: () => {}};
      open({id: 'r1', name: 'Editor', users: 3}, [edit, remove]);

      await user.keyboard('{ArrowDown}');

      expect(screen.getByRole('menuitem', {name: 'Delete'})).toHaveFocus();
    });

    it('does not run a disabled action from the keyboard', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      open({id: 'r1', name: 'Editor', users: 3}, [
        {id: 'edit', label: 'Edit', onClick: () => {}},
        {...remove, onClick},
      ]);

      await user.keyboard('{ArrowDown}{Enter}');

      expect(onClick).not.toHaveBeenCalled();
    });
  });
});
