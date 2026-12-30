import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  alpha,
} from '@mui/material';
import type {ColumnFiltersState, Table} from '@tanstack/react-table';
import {useState} from 'react';
import type {ReactNode} from 'react';

import {ConfirmSlot} from '../config/ConfigContext';
import type {DataTableFeatures} from '../core/features';
import {useLabels} from '../i18n';
import type {
  BulkAction,
  BulkActionResult,
  DataTableColumnDef,
  ExportFormat,
  RowData,
  ServerTableState,
  TableDensity,
} from '../types';
import {ColumnVisibility} from './ColumnVisibility';
import {DensityToggle} from './DensityToggle';
import {DisplayMenu} from './DisplayMenu';
import {ExportMenu} from './ExportMenu';
import {FilterPanel} from './FilterPanel';
import {GlobalSearch} from './GlobalSearch';
import {performBulkAction} from './performBulkAction';
import {primaryOnTint} from './primaryOnTint';

interface DataTableToolbarProps<TData extends RowData> {
  readonly table: Table<DataTableFeatures, TData>;
  // Latest column definitions — passed explicitly so that React Compiler
  // re-renders this component (and its children, like FilterPanel) whenever the
  // caller updates a columnDef field such as `filterConfig.options`.
  // The `table` prop alone is a stable reference and does not signal these changes.
  readonly columns: readonly DataTableColumnDef<TData>[];

  // Global filter
  readonly enableGlobalFilter?: boolean;
  readonly globalFilterPlaceholder?: string;
  readonly globalFilterHelperText?: string;
  readonly globalFilter?: string;
  readonly onGlobalFilterChange?: (value: string) => void;

  // Column ordering
  readonly enableColumnOrdering?: boolean;

  // Column visibility
  readonly enableColumnVisibility?: boolean;

  // Column pinning
  readonly enableColumnPinning?: boolean;

  // Density
  readonly enableDensityToggle?: boolean;
  readonly density?: TableDensity;
  readonly onDensityChange?: (density: TableDensity) => void;

  // Display menu
  readonly enableDisplayMenu?: boolean;
  readonly wrapCells?: boolean;
  readonly onWrapCellsChange?: (wrapCells: boolean) => void;
  readonly isFullscreen?: boolean;
  readonly onFullscreenToggle?: () => void;
  readonly onFitColumns?: () => void;

  // Filtering
  readonly enableFiltering?: boolean;
  readonly columnFilters?: ColumnFiltersState;
  readonly onFiltersReset?: () => void;
  readonly filterPanelCloseSide?: 'start' | 'end';

  // Reset to default
  readonly onResetToDefault?: () => void;
  /** The Columns menu's "Reset columns": the column layout only */
  readonly onResetColumns?: () => void;

  // Export
  readonly enableExport?: boolean;
  readonly exportFormats?: readonly ExportFormat[];
  readonly exportFileName?: string;
  readonly enableCsvFormulaGuard?: boolean;
  readonly onExport?: (format: ExportFormat, data: TData[]) => void | Promise<void>;
  readonly onExportStart?: (format: ExportFormat) => void;
  readonly onExportComplete?: (format: ExportFormat, success: boolean) => void;
  readonly exportRows?: (state: ServerTableState) => Promise<readonly TData[]>;
  readonly exportRowLimit?: number;
  readonly totalRows?: number;
  readonly manualPagination?: boolean;

  // Mobile bulk actions
  readonly isMobile?: boolean;
  readonly bulkActions?: readonly BulkAction<TData>[];
  readonly selectedRows?: readonly TData[];
  readonly onBulkActionResult?: (action: BulkAction<TData>, result: BulkActionResult) => void;

  // The consumer's own controls, rendered right after the search box
  readonly toolbarContent?: ReactNode;
}

export function DataTableToolbar<TData extends RowData>({
  table,
  columns,
  enableGlobalFilter = true,
  globalFilterPlaceholder,
  globalFilterHelperText,
  globalFilter = '',
  onGlobalFilterChange,
  enableColumnVisibility = false,
  enableColumnOrdering = false,
  enableColumnPinning = false,
  enableDensityToggle = false,
  density = 'comfortable',
  onDensityChange,
  enableDisplayMenu = false,
  wrapCells = false,
  onWrapCellsChange,
  isFullscreen = false,
  onFullscreenToggle,
  onFitColumns,
  enableFiltering = true,
  columnFilters = [],
  onFiltersReset,
  filterPanelCloseSide,
  onResetToDefault,
  onResetColumns,
  enableExport = false,
  exportFormats = ['csv'],
  exportFileName = 'export',
  enableCsvFormulaGuard,
  onExport,
  onExportStart,
  onExportComplete,
  exportRows,
  exportRowLimit,
  totalRows,
  manualPagination,
  isMobile = false,
  bulkActions,
  selectedRows,
  onBulkActionResult,
  toolbarContent,
}: Readonly<DataTableToolbarProps<TData>>) {
  const labels = useLabels();
  const showDisplayMenu = enableDisplayMenu && onWrapCellsChange !== undefined && onFullscreenToggle !== undefined;
  const [bulkMenuAnchor, setBulkMenuAnchor] = useState<HTMLElement | null>(null);
  const [isBulkActionLoading, setIsBulkActionLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState<BulkAction<TData> | null>(null);

  const runBulkAction = async (action: BulkAction<TData>) => {
    setIsBulkActionLoading(true);
    try {
      // Same as the desktop bar: on success the rows are gone, so the
      // count chip and the next action must not still point at them.
      // Left alone on failure so the user can retry the same selection,
      // and narrowed to the failed rows when the action says which.
      const outcome = await performBulkAction(table, action, selectedRows as TData[]);
      if (outcome) onBulkActionResult?.(action, outcome.result);
    } catch (error) {
      console.error(`Bulk action "${action.id}" failed:`, error);
    } finally {
      setIsBulkActionLoading(false);
      setConfirmAction(null);
    }
  };

  const confirmMessage = confirmAction?.confirmMessage ?? '';

  const hasActiveFilters = columnFilters.length > 0 || globalFilter.length > 0;
  const activeFilterCount = columnFilters.length + (globalFilter ? 1 : 0);
  const showMobileBulkMenu =
    isMobile && bulkActions && bulkActions.length > 0 && selectedRows && selectedRows.length > 0;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: {xs: 'column', sm: 'row'},
        alignItems: {xs: 'stretch', sm: 'center'},
        justifyContent: 'space-between',
        gap: {xs: 2.75, sm: 2},
        px: {xs: 1.5, sm: 2},
        pt: {xs: 1, sm: 1.25},
        pb: {xs: 1, sm: globalFilterHelperText ? 2.5 : 1.25},
        // A wash of the theme's own text colour, so the tint follows a branded palette.
        bgcolor: (theme) => alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.02 : 0.01),
        borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
      }}
    >
      {/* Left side - Search and filters */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: {xs: 1, sm: 1.5},
          flex: 1,
          flexWrap: 'wrap',
        }}
      >
        {/* Global Search. With toolbarContent it shares this row instead of taking the full width:
            GlobalSearch flexes and the content sits at its end. Without toolbarContent nothing here
            changes from today. */}
        {enableGlobalFilter &&
          (toolbarContent != null ? (
            <Box sx={{display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 0.5, minWidth: 0}}>
              <GlobalSearch
                flexible
                value={globalFilter}
                onChange={onGlobalFilterChange ?? (() => {})}
                placeholder={globalFilterPlaceholder}
                helperText={globalFilterHelperText}
              />
              {/* Ahead of the chip and Reset filters, which come and go with the table's own
                  filters, so the consumer's control does not jump when one is set. */}
              <Box sx={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5, flexShrink: 0}}>
                {toolbarContent}
              </Box>
            </Box>
          ) : (
            <GlobalSearch
              value={globalFilter}
              onChange={onGlobalFilterChange ?? (() => {})}
              placeholder={globalFilterPlaceholder}
              helperText={globalFilterHelperText}
            />
          ))}

        {/* Consumer controls with no search box to share a row with. */}
        {!enableGlobalFilter && toolbarContent != null && (
          <Box sx={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5}}>{toolbarContent}</Box>
        )}

        {/* Active filters indicator */}
        {enableFiltering && hasActiveFilters && (
          <Chip
            label={labels.activeFilters(activeFilterCount)}
            size="small"
            color="primary"
            variant="outlined"
            sx={{
              height: 28,
              fontSize: '0.75rem',
              color: primaryOnTint,
            }}
          />
        )}

        {/* Reset filters button */}
        {enableFiltering && hasActiveFilters && onFiltersReset && (
          <Button
            size="small"
            startIcon={<FilterAltOffIcon sx={{fontSize: '1rem'}} />}
            onClick={onFiltersReset}
            sx={{
              fontSize: {xs: '0.75rem', sm: '0.8125rem'},
              minWidth: 'auto',
              px: 1.5,
              color: primaryOnTint,
            }}
          >
            {labels.resetFilters}
          </Button>
        )}

        {/* Mobile bulk actions menu */}
        {showMobileBulkMenu && (
          <>
            <Chip
              label={`${selectedRows.length} ${labels.selected}`}
              size="small"
              color="primary"
              variant="filled"
              sx={{height: 24, fontSize: '0.75rem', fontWeight: 600}}
            />
            {isBulkActionLoading && <CircularProgress size={18} />}
            <IconButton
              size="small"
              onClick={(e) => setBulkMenuAnchor(e.currentTarget)}
              aria-label={labels.actions}
              disabled={isBulkActionLoading}
              sx={{p: 0.5}}
            >
              <MoreVertIcon fontSize="small" />
            </IconButton>
            <Menu
              anchorEl={bulkMenuAnchor}
              open={Boolean(bulkMenuAnchor)}
              onClose={() => setBulkMenuAnchor(null)}
              anchorOrigin={{vertical: 'bottom', horizontal: 'right'}}
              transformOrigin={{vertical: 'top', horizontal: 'right'}}
              slotProps={{paper: {sx: {minWidth: 160, maxWidth: 280}}}}
            >
              {bulkActions.map((action) => {
                const disabled =
                  isBulkActionLoading ||
                  (typeof action.disabled === 'function'
                    ? action.disabled(selectedRows as TData[])
                    : (action.disabled ?? false));
                return (
                  <MenuItem
                    key={action.id}
                    disabled={disabled}
                    onClick={() => {
                      setBulkMenuAnchor(null);
                      // The menu is the phone's version of the desktop bar, so a
                      // destructive action asks first here as it does there.
                      if (action.confirmMessage) {
                        setConfirmAction(action);
                        return;
                      }
                      void runBulkAction(action);
                    }}
                    sx={{color: action.color ? `${action.color}.main` : undefined}}
                  >
                    {action.icon && (
                      <ListItemIcon sx={{color: action.color ? `${action.color}.main` : undefined, minWidth: 36}}>
                        {action.icon}
                      </ListItemIcon>
                    )}
                    <ListItemText>{action.label}</ListItemText>
                  </MenuItem>
                );
              })}
            </Menu>
            <ConfirmSlot
              open={Boolean(confirmAction)}
              onClose={() => setConfirmAction(null)}
              onConfirm={async () => {
                if (confirmAction) await runBulkAction(confirmAction);
              }}
              title={confirmAction?.label ?? ''}
              message={typeof confirmMessage === 'function' ? confirmMessage(selectedRows.length) : confirmMessage}
              confirmColor={confirmAction?.color === 'error' ? 'error' : 'primary'}
              isLoading={isBulkActionLoading}
            />
          </>
        )}
      </Box>

      {/* Right side - Actions */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          flexShrink: 0,
        }}
      >
        {/* Density toggle */}
        {enableDensityToggle && onDensityChange && <DensityToggle density={density} onChange={onDensityChange} />}

        {/* Display menu: wrap, fullscreen, fit */}
        {showDisplayMenu && (
          <DisplayMenu
            wrapCells={wrapCells}
            onWrapCellsChange={onWrapCellsChange}
            isFullscreen={isFullscreen}
            onFullscreenToggle={onFullscreenToggle}
            onFitColumns={onFitColumns}
          />
        )}

        {/* Column Visibility */}
        {enableColumnVisibility && (
          <>
            {(enableDensityToggle || showDisplayMenu) && <Divider orientation="vertical" flexItem sx={{mx: 0.5}} />}
            <ColumnVisibility
              table={table}
              enableReordering={enableColumnOrdering}
              enablePinning={enableColumnPinning}
              isMobile={isMobile}
              onReset={onResetColumns}
            />
          </>
        )}

        {/* Filter Panel */}
        {enableFiltering && (
          <>
            {(enableDensityToggle || showDisplayMenu || enableColumnVisibility) && (
              <Divider orientation="vertical" flexItem sx={{mx: 0.5}} />
            )}
            <FilterPanel
              table={table}
              columns={columns}
              onReset={onFiltersReset}
              columnFilters={columnFilters}
              closeSide={filterPanelCloseSide}
            />
          </>
        )}

        {/* Export */}
        {enableExport && (
          <>
            <Divider orientation="vertical" flexItem sx={{mx: 0.5}} />
            <ExportMenu
              table={table}
              formats={exportFormats}
              fileName={exportFileName}
              enableCsvFormulaGuard={enableCsvFormulaGuard}
              onExport={onExport}
              onExportStart={onExportStart}
              onExportComplete={onExportComplete}
              exportRows={exportRows}
              exportRowLimit={exportRowLimit}
              totalRows={totalRows}
              manualPagination={manualPagination}
            />
          </>
        )}

        {/* Reset to Default */}
        {onResetToDefault && (
          <>
            <Divider orientation="vertical" flexItem sx={{mx: 0.5}} />
            <Tooltip title={labels.resetToDefaultTooltip}>
              <IconButton
                size="small"
                onClick={onResetToDefault}
                aria-label={labels.resetToDefault}
                sx={{
                  color: 'text.secondary',
                  '&:hover': {
                    color: 'primary.main',
                  },
                }}
              >
                <RestartAltIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </>
        )}
      </Box>
    </Box>
  );
}
