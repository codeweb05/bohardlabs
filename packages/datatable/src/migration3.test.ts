/**
 * What the 2.0 to 3.0 notes promise, held against the shipped types: the removed props are gone,
 * and a row action's handler gets the row and a context that can open the detail panel.
 */
import {describe, expectTypeOf, it} from 'vitest';

import type {DataTableLabels, DataTableProps, RowAction, RowActionContext, TableEventHandlers} from './index';
import type {TestRole} from './test/test-utils';

type RemovedProps =
  | 'enableVirtualization'
  | 'virtualRowHeight'
  | 'virtualOverscan'
  | 'loadingMessage'
  | 'enableSelectAll'
  | 'allowMultipleExpanded'
  | 'ariaDescribedBy'
  | 'onCellClick'
  | 'onCellDoubleClick'
  | 'onEditStart'
  | 'onEditEnd'
  | 'enableInlineEdit'
  | 'editMode';

describe('the 3.0 migration notes', () => {
  it('removed the 13 props that never did anything', () => {
    expectTypeOf<Extract<keyof DataTableProps<TestRole>, RemovedProps>>().toBeNever();
  });

  it('took the cell and edit events out of TableEventHandlers', () => {
    expectTypeOf<
      Extract<keyof TableEventHandlers<TestRole>, 'onCellClick' | 'onCellDoubleClick' | 'onEditStart' | 'onEditEnd'>
    >().toBeNever();
  });

  it('passes a row action the row and a context with openRowDetail', () => {
    expectTypeOf<Parameters<RowAction<TestRole>['onClick']>>().toEqualTypeOf<[TestRole, RowActionContext]>();
    expectTypeOf<RowActionContext['openRowDetail']>().toEqualTypeOf<() => void>();
  });

  it('added the row detail label keys', () => {
    expectTypeOf<DataTableLabels>().toHaveProperty('rowDetail');
    expectTypeOf<DataTableLabels>().toHaveProperty('rowDetailIndex');
    expectTypeOf<DataTableLabels>().toHaveProperty('previousRow');
    expectTypeOf<DataTableLabels>().toHaveProperty('nextRow');
    expectTypeOf<DataTableLabels>().toHaveProperty('closeRowDetail');
  });
});
