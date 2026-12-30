import CloseIcon from '@mui/icons-material/Close';
import FilterListIcon from '@mui/icons-material/FilterList';
import {
  Badge,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type {Column, ColumnFiltersState, Table} from '@tanstack/react-table';
import {useId, useState} from 'react';

import type {DataTableFeatures} from '../core/features';
import {BooleanFilter} from '../filters/BooleanFilter';
import {DateFilter} from '../filters/DateFilter';
import {NumberFilter} from '../filters/NumberFilter';
import {SelectFilter} from '../filters/SelectFilter';
import {TextFilter} from '../filters/TextFilter';
import {useLabels} from '../i18n';
import type {DataTableColumnDef, RowData} from '../types';

interface FilterPanelProps<TData extends RowData> {
  readonly table: Table<DataTableFeatures, TData>;
  // Latest column definitions. Read filterConfig from these (rather than from
  // `column.columnDef` on the cached table column instance) so that updates to
  // dynamic options (e.g. async-loaded select options) take effect on re-render.
  readonly columns: readonly DataTableColumnDef<TData>[];
  readonly onReset?: () => void;
  readonly columnFilters?: ColumnFiltersState;
  /** Which end of the header holds the close button. */
  readonly closeSide?: 'start' | 'end';
}

export function FilterPanel<TData extends RowData>({
  table,
  columns,
  onReset,
  columnFilters = [],
  closeSide = 'start',
}: Readonly<FilterPanelProps<TData>>) {
  const labels = useLabels();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [open, setOpen] = useState(false);
  const titleId = useId();

  // Build a lookup of fresh columnDefs keyed by id so renderFilter sees latest
  // filterConfig (e.g. async-loaded select options) on each render. The table's
  // cached column instance may hold a stale columnDef.
  const columnDefById = new Map<string, DataTableColumnDef<TData>>();
  for (const def of columns) {
    if (def.id != null) columnDefById.set(def.id, def);
  }

  // Get filterable columns
  const filterableColumns = table.getAllLeafColumns().filter((col) => {
    const columnDef = (columnDefById.get(col.id) ?? col.columnDef) as DataTableColumnDef<TData>;
    if (columnDef.enableFiltering === false || col.id === 'select' || col.id === 'actions') return false;
    // With no accessor there is no value to match, so any filter would empty the table. The
    // server, or the column's own `filterFn`, can still make sense of one.
    return col.accessorFn !== undefined || columnDef.filterFn !== undefined || table.options.manualFiltering === true;
  });

  // Count active column filters (global filter is shown separately in toolbar)
  const activeFilterCount = columnFilters.length;

  // Render filter for a column based on its type
  const renderFilter = (column: Column<DataTableFeatures, TData>, label: string) => {
    const columnDef = (columnDefById.get(column.id) ?? column.columnDef) as DataTableColumnDef<TData>;
    const filterConfig = columnDef.filterConfig;
    const filterType = filterConfig?.type ?? 'text';

    switch (filterType) {
      case 'select':
        return (
          <SelectFilter
            column={column}
            label={label}
            options={filterConfig?.options ?? []}
            placeholder={filterConfig?.placeholder}
          />
        );
      case 'number':
        return (
          <NumberFilter
            column={column}
            label={label}
            min={filterConfig?.min}
            max={filterConfig?.max}
            placeholder={filterConfig?.placeholder}
          />
        );
      case 'date':
        return <DateFilter column={column} label={label} placeholder={filterConfig?.placeholder} />;
      case 'boolean':
        return <BooleanFilter column={column} label={label} />;
      case 'custom':
        if (filterConfig?.renderFilter) {
          return (
            <>
              {filterConfig.renderFilter({
                column,
                value: column.getFilterValue(),
                onChange: (value) => column.setFilterValue(value),
              })}
            </>
          );
        }
        return <TextFilter column={column} label={label} placeholder={filterConfig?.placeholder} />;
      case 'text':
      default:
        return <TextFilter column={column} label={label} placeholder={filterConfig?.placeholder} />;
    }
  };

  const isClearButtonVisible = activeFilterCount > 0 && onReset;

  const closeButton = (
    <IconButton onClick={() => setOpen(false)} size="small" aria-label={labels.close}>
      <CloseIcon fontSize="small" />
    </IconButton>
  );
  const title = (
    <Typography
      id={titleId}
      variant="subtitle1"
      sx={{
        fontWeight: 600,
        // At the end, the title takes the free space and pushes "Clear all" and close right.
        ...(closeSide === 'end' && {flex: '1 1 auto', minWidth: 0}),
      }}
    >
      {labels.filters}
    </Typography>
  );
  const clearButton = (
    <Button size="small" onClick={onReset} sx={{visibility: isClearButtonVisible ? 'visible' : 'hidden'}}>
      {labels.clearAll}
    </Button>
  );

  const filterContent = (
    <Box sx={{p: 2}}>
      {/* Header */}
      {closeSide === 'end' ? (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 1, mb: 2}}>
          {title}
          {clearButton}
          {closeButton}
        </Box>
      ) : (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            mb: 2,
          }}
        >
          <Box sx={{display: 'flex', alignItems: 'center', gap: 1}}>
            {closeButton}
            {title}
          </Box>
          {clearButton}
        </Box>
      )}

      <Divider sx={{mb: 2}} />

      {/* Filter fields */}
      {filterableColumns.length === 0 ? (
        <Typography
          variant="body2"
          sx={{
            color: 'text.secondary',
          }}
        >
          {labels.noActiveFilters}
        </Typography>
      ) : (
        <Box sx={{display: 'flex', flexDirection: 'column', gap: 2}}>
          {filterableColumns.map((column) => {
            const columnDef = (columnDefById.get(column.id) ?? column.columnDef) as DataTableColumnDef<TData>;
            const label = typeof columnDef.header === 'string' ? columnDef.header : column.id;

            return (
              <Box key={column.id}>
                <Typography
                  variant="caption"
                  sx={{
                    color: 'text.secondary',
                    mb: 0.5,
                    display: 'block',
                  }}
                >
                  {label}
                </Typography>
                {renderFilter(column, label)}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );

  const filterIcon = <FilterListIcon sx={{fontSize: {xs: '1.25rem', sm: '1.5rem'}}} />;

  return (
    <>
      <Tooltip title={labels.filters}>
        <IconButton
          onClick={() => setOpen(true)}
          size="small"
          // The badge's count is visible text, so the name has to carry it too.
          aria-label={
            activeFilterCount > 0 ? `${labels.filters}, ${labels.activeFilters(activeFilterCount)}` : labels.filters
          }
          sx={{
            p: {xs: 0.5, sm: 1},
          }}
        >
          {/* No Badge at zero: MUI keeps the last count in the DOM while it hides, and axe reads
              that digit as visible text missing from the name. */}
          {activeFilterCount > 0 ? (
            <Badge
              badgeContent={activeFilterCount}
              color="primary"
              sx={{
                '& .MuiBadge-badge': {
                  fontSize: '0.625rem',
                  height: 16,
                  minWidth: 16,
                },
              }}
            >
              {filterIcon}
            </Badge>
          ) : (
            filterIcon
          )}
        </IconButton>
      </Tooltip>

      <Drawer
        anchor={isMobile ? 'bottom' : 'right'}
        open={open}
        onClose={() => setOpen(false)}
        // A modal panel sits at the modal layer, as a dialog does. At the drawer layer, where MUI puts a
        // temporary drawer, an app's fixed bar (`zIndex.drawer + 1`, MUI's own clipped-drawer recipe)
        // covers the panel's heading and its close button, and the backdrop leaves the bar undimmed.
        sx={{zIndex: theme.zIndex.modal}}
        slotProps={{
          paper: {
            'aria-labelledby': titleId,
            sx: {
              width: isMobile ? '100%' : 320,
              maxHeight: isMobile ? '80vh' : '100%',
              borderRadius: isMobile ? '16px 16px 0 0' : 0,
            },
          },
        }}
      >
        {filterContent}
      </Drawer>
    </>
  );
}
