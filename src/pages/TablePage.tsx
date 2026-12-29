import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  ChevronDown,
  Download,
  ExternalLink,
  EyeOff,
  Filter,
  Info,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/rpcClient';
import { ALL_COLUMN_TYPES, DataTypeIcon, formatCellValue } from '../components/DataTypeIcon';
import { Modal } from '../components/Modal';
import { RecordSelectorModal } from '../components/RecordSelectorModal';
import type {
  CellValue,
  ColumnDataType,
  FilterOperator,
  FilterRule,
  ForeignKeyConstraint,
  JoinableLink,
  RecordRow,
  RecordsListResponse,
  SortEntry,
  TableInfo,
} from '../types/mathesar';

interface TablePageProps {
  databaseId: number;
  schemaOid: number;
  tableOid: number;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
  onTableUpdated?: () => void;
}

type InspectorTab = 'table' | 'column' | 'record' | 'cell';

const FILTER_OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: 'contains_case_insensitive', label: 'contains' },
  { value: 'equal', label: 'equals' },
  { value: 'not_equal', label: 'does not equal' },
  { value: 'starts_with_case_insensitive', label: 'starts with' },
  { value: 'greater', label: 'is greater than' },
  { value: 'lesser', label: 'is less than' },
  { value: 'null', label: 'is empty (NULL)' },
  { value: 'not_null', label: 'is not empty' },
];

export const TablePage: React.FC<TablePageProps> = ({
  databaseId,
  schemaOid,
  tableOid,
  navigate,
  onToast,
  onTableUpdated,
}) => {
  const [table, setTable] = useState<TableInfo | null>(null);
  const [schemaTables, setSchemaTables] = useState<TableInfo[]>([]);
  const [foreignKeys, setForeignKeys] = useState<ForeignKeyConstraint[]>([]);
  const [joinableLinks, setJoinableLinks] = useState<JoinableLink[]>([]);
  const [recordsData, setRecordsData] = useState<RecordsListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Query controls
  const [filters, setFilters] = useState<FilterRule[]>([]);
  const [filterCombination, setFilterCombination] = useState<'and' | 'or'>('and');
  const [sorts, setSorts] = useState<SortEntry[]>([]);
  const [groupByColumnId, setGroupByColumnId] = useState<number | null>(null);
  const [hiddenColumnIds, setHiddenColumnIds] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);

  // Active toolbar panel
  const [openPanel, setOpenPanel] = useState<'filter' | 'sort' | 'group' | 'hide' | null>(null);

  // Selection & editing
  const [selectedCell, setSelectedCell] = useState<{ rowIdx: number; colId: number } | null>(null);
  const [editingCell, setEditingCell] = useState<{
    recordId: CellValue;
    colId: number;
    draft: string;
  } | null>(null);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());

  // Inspector
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('table');
  const [tableNameDraft, setTableNameDraft] = useState('');
  const [tableDescDraft, setTableDescDraft] = useState('');

  // Modals
  const [addColOpen, setAddColOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<ColumnDataType>('text');

  const [addRelOpen, setAddRelOpen] = useState(false);
  const [relTargetTableOid, setRelTargetTableOid] = useState<number>(0);
  const [relColName, setRelColName] = useState('');

  const [fkPickerState, setFkPickerState] = useState<{
    recordId: CellValue;
    colId: number;
    targetTableOid: number;
    targetTableName: string;
    currentValue: CellValue;
  } | null>(null);

  const loadMetadata = useCallback(async () => {
    const [t, allTables, fks, links] = await Promise.all([
      api.tables.get(databaseId, tableOid),
      api.tables.list(databaseId, schemaOid),
      api.dataModeling.listForeignKeys(databaseId, tableOid),
      api.tables.listJoinable(databaseId, tableOid),
    ]);
    setTable(t);
    setTableNameDraft(t.name);
    setTableDescDraft(t.description ?? '');
    setSchemaTables(allTables);
    setForeignKeys(fks);
    setJoinableLinks(links);
    const other = allTables.find((x) => x.oid !== t.oid);
    if (other) setRelTargetTableOid((prev) => prev || other.oid);
  }, [databaseId, schemaOid, tableOid]);

  const loadRecords = useCallback(async () => {
    const res = await api.records.list({
      database_id: databaseId,
      table_oid: tableOid,
      limit: pageSize,
      offset: page * pageSize,
      filters,
      filter_combination: filterCombination,
      order: sorts,
      group_by_column_id: groupByColumnId,
    });
    setRecordsData(res);
  }, [databaseId, tableOid, pageSize, page, filters, filterCombination, sorts, groupByColumnId]);

  useEffect(() => {
    setLoading(true);
    setSelectedCell(null);
    setEditingCell(null);
    setSelectedRowIds(new Set());
    setFilters([]);
    setSorts([]);
    setGroupByColumnId(null);
    setHiddenColumnIds([]);
    setPage(0);
    loadMetadata().finally(() => setLoading(false));
  }, [loadMetadata]);

  useEffect(() => {
    if (!loading) {
      void loadRecords();
    }
  }, [loading, loadRecords]);

  const fkBySourceCol = useMemo(() => {
    const map = new Map<number, ForeignKeyConstraint>();
    for (const fk of foreignKeys) {
      if (fk.sourceTableOid === tableOid) {
        map.set(fk.sourceColumnId, fk);
      }
    }
    return map;
  }, [foreignKeys, tableOid]);

  const visibleColumns = useMemo(
    () => (table ? table.columns.filter((c) => !hiddenColumnIds.includes(c.id)) : []),
    [table, hiddenColumnIds],
  );

  const pkColumn = useMemo(
    () => table?.columns.find((c) => c.primaryKey) ?? table?.columns[0] ?? null,
    [table],
  );

  const selectedColumn = useMemo(() => {
    if (!table || !selectedCell) return table?.columns[0] ?? null;
    return table.columns.find((c) => c.id === selectedCell.colId) ?? null;
  }, [table, selectedCell]);

  const selectedRecord: RecordRow | null = useMemo(() => {
    if (!recordsData || !selectedCell) return null;
    return recordsData.results[selectedCell.rowIdx] ?? null;
  }, [recordsData, selectedCell]);

  const saveCellEdit = async (recordId: CellValue, colId: number, rawValue: string) => {
    try {
      await api.records.patch(databaseId, tableOid, recordId, {
        [String(colId)]: rawValue === '' ? null : rawValue,
      });
      setEditingCell(null);
      await loadRecords();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save cell');
    }
  };

  const handleAddRecord = async () => {
    try {
      const created = await api.records.add(databaseId, tableOid, {});
      await loadRecords();
      onToast(`Added new record #${String(created[String(pkColumn?.id ?? 1)])}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add record');
    }
  };

  const handleDeleteSelectedRows = async () => {
    if (selectedRowIds.size === 0) return;
    const ids = Array.from(selectedRowIds);
    await api.records.delete(databaseId, tableOid, ids);
    setSelectedRowIds(new Set());
    setSelectedCell(null);
    await loadRecords();
    onToast(`Deleted ${ids.length} ${ids.length === 1 ? 'record' : 'records'}`);
  };

  const handleSaveTableProperties = async () => {
    if (!table || !tableNameDraft.trim()) return;
    const updated = await api.tables.patch(databaseId, tableOid, {
      name: tableNameDraft.trim(),
      description: tableDescDraft.trim() || null,
    });
    setTable(updated);
    onTableUpdated?.();
    onToast('Saved table properties');
  };

  const handleAddColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    await api.columns.add({
      database_id: databaseId,
      table_oid: tableOid,
      name: newColName.trim(),
      type: newColType,
    });
    setAddColOpen(false);
    setNewColName('');
    await Promise.all([loadMetadata(), loadRecords()]);
    onToast(`Added column "${newColName.trim()}"`);
  };

  const handleAddRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relTargetTableOid) return;
    const target = schemaTables.find((t) => t.oid === relTargetTableOid);
    const colName =
      relColName.trim() || `${(target?.name ?? 'linked').toLowerCase().replace(/\s+/g, '_')}_id`;
    await api.dataModeling.addForeignKey({
      database_id: databaseId,
      referrer_table_oid: tableOid,
      referent_table_oid: relTargetTableOid,
      column_name: colName,
    });
    setAddRelOpen(false);
    setRelColName('');
    await Promise.all([loadMetadata(), loadRecords()]);
    onToast(`Linked to "${target?.name}" via column "${colName}"`);
  };

  const toggleColumnSort = (colId: number) => {
    setSorts((prev) => {
      const existing = prev.find((s) => s.attnum === colId);
      if (!existing) return [{ attnum: colId, direction: 'asc' }];
      if (existing.direction === 'asc') return [{ attnum: colId, direction: 'desc' }];
      return [];
    });
  };

  if (loading || !table) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading table...</div>;
  }

  const rows = recordsData?.results ?? [];
  const totalCount = recordsData?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const outgoingLinks = joinableLinks.filter((l) => l.direction === 'outgoing');
  const incomingLinks = joinableLinks.filter((l) => l.direction === 'incoming');

  const renderRow = (row: RecordRow, rowIdx: number) => {
    const pkVal = pkColumn ? row[String(pkColumn.id)] : rowIdx + 1;
    const rowIdStr = String(pkVal);
    const isRowChecked = selectedRowIds.has(rowIdStr);
    const isRowActive = selectedCell?.rowIdx === rowIdx;

    return (
      <tr
        key={rowIdStr}
        className={`border-b border-[var(--ms-border)] transition-colors ${
          isRowChecked
            ? 'bg-[var(--ms-bg-selected)]/60'
            : isRowActive
              ? 'bg-[var(--ms-bg-hover)]/40'
              : 'bg-[var(--ms-bg-surface)] hover:bg-[var(--ms-bg-hover)]/40'
        }`}
      >
        <td
          className={`w-12 px-2 py-1.5 border-r border-[var(--ms-border)] text-center text-xs select-none ${
            isRowActive
              ? 'bg-[var(--ms-bg-selected-header)] text-[var(--ms-fg)] font-semibold'
              : 'bg-[var(--ms-bg-header)] text-[var(--ms-fg-subtle)]'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <input
              type="checkbox"
              checked={isRowChecked}
              aria-label={`Select record ${rowIdStr}`}
              onChange={(e) => {
                setSelectedRowIds((prev) => {
                  const next = new Set(prev);
                  if (e.target.checked) next.add(rowIdStr);
                  else next.delete(rowIdStr);
                  return next;
                });
              }}
              className="rounded border-[var(--ms-border-strong)] cursor-pointer"
            />
            <span className="w-5 text-right tabular-nums">{page * pageSize + rowIdx + 1}</span>
          </div>
        </td>

        {visibleColumns.map((col) => {
          const val = row[String(col.id)] ?? null;
          const fk = fkBySourceCol.get(col.id);
          const linkedLabel =
            fk && val !== null
              ? recordsData?.linkedRecordSummaries?.[String(col.id)]?.[String(val)]
              : undefined;
          const isSelected = selectedCell?.rowIdx === rowIdx && selectedCell?.colId === col.id;
          const isEditing =
            editingCell !== null &&
            String(editingCell.recordId) === rowIdStr &&
            editingCell.colId === col.id;

          return (
            <td
              key={col.id}
              onClick={() => {
                setSelectedCell({ rowIdx, colId: col.id });
              }}
              onDoubleClick={() => {
                if (col.primaryKey) return;
                if (fk) {
                  const targetTable = schemaTables.find((t) => t.oid === fk.targetTableOid);
                  setFkPickerState({
                    recordId: pkVal,
                    colId: col.id,
                    targetTableOid: fk.targetTableOid,
                    targetTableName: targetTable?.name ?? 'Related Table',
                    currentValue: val,
                  });
                  return;
                }
                setEditingCell({
                  recordId: pkVal,
                  colId: col.id,
                  draft: val === null ? '' : String(val),
                });
              }}
              className={`${col.primaryKey ? 'min-w-[88px]' : 'min-w-[140px]'} max-w-[300px] px-2.5 py-1.5 border-r border-[var(--ms-border)] text-sm align-middle ${
                isSelected ? 'ring-2 ring-inset ring-[#3c83c5]' : ''
              }`}
            >
              {isEditing ? (
                <input
                  type={col.type === 'date' ? 'date' : 'text'}
                  value={editingCell.draft}
                  autoFocus
                  aria-label={`Edit ${col.name} for record ${rowIdStr}`}
                  onChange={(e) =>
                    setEditingCell((prev) => (prev ? { ...prev, draft: e.target.value } : null))
                  }
                  onBlur={() => void saveCellEdit(pkVal, col.id, editingCell.draft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      void saveCellEdit(pkVal, col.id, editingCell.draft);
                    } else if (e.key === 'Escape') {
                      setEditingCell(null);
                    }
                  }}
                  className="w-full bg-[var(--ms-bg-surface)] text-[var(--ms-fg)] text-sm px-1 py-0.5 focus:outline-none"
                />
              ) : col.primaryKey ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-nums text-[var(--ms-fg)]">{String(val)}</span>
                  <button
                    type="button"
                    title="Open Record Page"
                    aria-label={`Open record ${rowIdStr} page`}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(
                        `/db/${databaseId}/schemas/${schemaOid}/tables/${tableOid}/records/${pkVal}`,
                      );
                    }}
                    className="rounded p-1 text-[#4c74b9] hover:bg-[var(--ms-bg-selected)] cursor-pointer shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : fk ? (
                <div className="flex items-center justify-between gap-1.5">
                  {val !== null ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          `/db/${databaseId}/schemas/${schemaOid}/tables/${fk.targetTableOid}/records/${val}`,
                        );
                      }}
                      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium bg-[var(--ms-accent-fk-bg)] text-[var(--ms-accent-fk-fg)] border border-[var(--ms-accent-fk-border)] hover:brightness-95 truncate max-w-[200px] cursor-pointer"
                    >
                      {linkedLabel ?? `#${String(val)}`}
                    </button>
                  ) : (
                    <span className="text-xs text-[var(--ms-fg-subtle)] italic">NULL</span>
                  )}
                  <button
                    type="button"
                    aria-label={`Select linked record for ${col.name} row ${rowIdStr}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetTable = schemaTables.find((t) => t.oid === fk.targetTableOid);
                      setFkPickerState({
                        recordId: pkVal,
                        colId: col.id,
                        targetTableOid: fk.targetTableOid,
                        targetTableName: targetTable?.name ?? 'Related Table',
                        currentValue: val,
                      });
                    }}
                    className="rounded p-0.5 text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-subtle)] cursor-pointer shrink-0"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : val === null ? (
                <span className="text-[11px] font-mono text-[var(--ms-fg-subtle)]">NULL</span>
              ) : (
                <div className="truncate text-[var(--ms-fg)]" title={formatCellValue(val, col.type)}>
                  {formatCellValue(val, col.type)}
                </div>
              )}
            </td>
          );
        })}

        <td className="w-10 border-r border-[var(--ms-border)] bg-[var(--ms-bg-base)]/40" />
      </tr>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Table Actions Toolbar */}
      <div className="shrink-0 border-b border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-2">
            <div className="w-8 h-8 rounded-md bg-[var(--ms-accent-table)] text-white flex items-center justify-center shrink-0">
              <Table2 className="w-4 h-4" />
            </div>
            <h1 className="text-lg font-semibold text-[var(--ms-fg)] m-0">{table.name}</h1>
          </div>

          <button
            type="button"
            onClick={() => setOpenPanel(openPanel === 'filter' ? null : 'filter')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              filters.length > 0 || openPanel === 'filter'
                ? 'border-[#3c83c5] bg-[#e9f3fc] text-[#1d4e89] dark:bg-[#1e3a5f] dark:text-[#b6d7ff]'
                : 'border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filter{filters.length > 0 ? ` (${filters.length})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel(openPanel === 'sort' ? null : 'sort')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              sorts.length > 0 || openPanel === 'sort'
                ? 'border-[#3c83c5] bg-[#e9f3fc] text-[#1d4e89] dark:bg-[#1e3a5f] dark:text-[#b6d7ff]'
                : 'border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort{sorts.length > 0 ? ` (${sorts.length})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel(openPanel === 'group' ? null : 'group')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              groupByColumnId || openPanel === 'group'
                ? 'border-[#3c83c5] bg-[#e9f3fc] text-[#1d4e89] dark:bg-[#1e3a5f] dark:text-[#b6d7ff]'
                : 'border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Group{groupByColumnId ? ' (1)' : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel(openPanel === 'hide' ? null : 'hide')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              hiddenColumnIds.length > 0 || openPanel === 'hide'
                ? 'border-[#3c83c5] bg-[#e9f3fc] text-[#1d4e89] dark:bg-[#1e3a5f] dark:text-[#b6d7ff]'
                : 'border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Hide{hiddenColumnIds.length > 0 ? ` (${hiddenColumnIds.length})` : ''}</span>
          </button>

          <a
            href={`/api/export/table/${databaseId}/${tableOid}`}
            download
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-2.5 py-1.5 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>

          {selectedRowIds.size > 0 && (
            <button
              type="button"
              onClick={handleDeleteSelectedRows}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-danger)] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete {selectedRowIds.size} Selected</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setInspectorOpen((o) => !o)}
          aria-pressed={inspectorOpen}
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
            inspectorOpen
              ? 'border-[var(--ms-border-strong)] bg-[var(--ms-bg-subtle)] text-[var(--ms-fg)]'
              : 'border-[var(--ms-border)] bg-[var(--ms-bg-surface)] text-[var(--ms-fg-muted)] hover:bg-[var(--ms-bg-hover)]'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span>Inspector</span>
        </button>
      </div>

      {/* Collapsible Filter / Sort / Group / Hide Bar */}
      {openPanel && (
        <div className="shrink-0 border-b border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-4 py-3 text-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)]">
              {openPanel === 'filter' && 'Filter Records'}
              {openPanel === 'sort' && 'Sort Records'}
              {openPanel === 'group' && 'Group Records'}
              {openPanel === 'hide' && 'Show / Hide Columns'}
            </span>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Close panel"
              className="rounded p-0.5 hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {openPanel === 'filter' && (
            <div className="space-y-2">
              {filters.map((rule, idx) => (
                <div key={rule.id} className="flex flex-wrap items-center gap-2">
                  {idx === 0 ? (
                    <span className="w-14 text-[var(--ms-fg-muted)] font-medium">Where</span>
                  ) : (
                    <select
                      aria-label="Filter combination"
                      value={filterCombination}
                      onChange={(e) => setFilterCombination(e.target.value as 'and' | 'or')}
                      className="w-14 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-1.5 py-1"
                    >
                      <option value="and">AND</option>
                      <option value="or">OR</option>
                    </select>
                  )}
                  <select
                    aria-label="Filter column"
                    value={rule.columnId}
                    onChange={(e) =>
                      setFilters((prev) =>
                        prev.map((r) =>
                          r.id === rule.id ? { ...r, columnId: Number(e.target.value) } : r,
                        ),
                      )
                    }
                    className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1"
                  >
                    {table.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter operator"
                    value={rule.operator}
                    onChange={(e) =>
                      setFilters((prev) =>
                        prev.map((r) =>
                          r.id === rule.id
                            ? { ...r, operator: e.target.value as FilterOperator }
                            : r,
                        ),
                      )
                    }
                    className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1"
                  >
                    {FILTER_OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                  {rule.operator !== 'null' && rule.operator !== 'not_null' && (
                    <input
                      type="text"
                      value={rule.value}
                      placeholder="Value..."
                      aria-label="Filter value"
                      onChange={(e) => {
                        setPage(0);
                        setFilters((prev) =>
                          prev.map((r) => (r.id === rule.id ? { ...r, value: e.target.value } : r)),
                        );
                      }}
                      className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1 min-w-[160px]"
                    />
                  )}
                  <button
                    type="button"
                    aria-label="Remove filter rule"
                    onClick={() => setFilters((prev) => prev.filter((r) => r.id !== rule.id))}
                    className="rounded p-1 text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const defaultCol = table.columns[1] ?? table.columns[0];
                    setFilters((prev) => [
                      ...prev,
                      {
                        id: `f-${Date.now()}`,
                        columnId: defaultCol.id,
                        operator: 'contains_case_insensitive',
                        value: '',
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1 font-medium hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Filter Condition
                </button>
                {filters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilters([])}
                    className="text-[var(--ms-danger)] hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>
          )}

          {openPanel === 'sort' && (
            <div className="space-y-2">
              {sorts.map((s, idx) => (
                <div key={`${s.attnum}-${idx}`} className="flex items-center gap-2">
                  <span className="w-16 text-[var(--ms-fg-muted)]">
                    {idx === 0 ? 'Sort by' : 'Then by'}
                  </span>
                  <select
                    aria-label="Sort column"
                    value={s.attnum}
                    onChange={(e) =>
                      setSorts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, attnum: Number(e.target.value) } : item,
                        ),
                      )
                    }
                    className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1"
                  >
                    {table.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort direction"
                    value={s.direction}
                    onChange={(e) =>
                      setSorts((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, direction: e.target.value as 'asc' | 'desc' }
                            : item,
                        ),
                      )
                    }
                    className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1"
                  >
                    <option value="asc">Ascending</option>
                    <option value="desc">Descending</option>
                  </select>
                  <button
                    type="button"
                    aria-label="Remove sort"
                    onClick={() => setSorts((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setSorts((prev) => [
                    ...prev,
                    { attnum: (table.columns[1] ?? table.columns[0]).id, direction: 'asc' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1 font-medium hover:bg-[var(--ms-bg-hover)] cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Sort Column
              </button>
            </div>
          )}

          {openPanel === 'group' && (
            <div className="flex items-center gap-2">
              <label htmlFor="group-col-select" className="text-[var(--ms-fg-muted)]">
                Group by column:
              </label>
              <select
                id="group-col-select"
                value={groupByColumnId ?? ''}
                onChange={(e) =>
                  setGroupByColumnId(e.target.value ? Number(e.target.value) : null)
                }
                className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1"
              >
                <option value="">None (Ungrouped)</option>
                {table.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {openPanel === 'hide' && (
            <div className="flex flex-wrap gap-2">
              {table.columns.map((c) => {
                const hidden = hiddenColumnIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-2.5 py-1 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={!hidden}
                      onChange={() =>
                        setHiddenColumnIds((prev) =>
                          prev.includes(c.id)
                            ? prev.filter((id) => id !== c.id)
                            : [...prev, c.id],
                        )
                      }
                    />
                    <span>{c.name}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Spreadsheet Grid + Right Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="flex-1 overflow-auto bg-[var(--ms-bg-base)]">
            <table className="w-max min-w-full border-collapse text-left">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)]">
                  <th className="w-12 px-2 py-2 border-r border-[var(--ms-border)] text-center text-xs text-[var(--ms-fg-subtle)]">
                    #
                  </th>
                  {visibleColumns.map((col) => {
                    const isFk = fkBySourceCol.has(col.id);
                    const sortEntry = sorts.find((s) => s.attnum === col.id);
                    const isColSelected = selectedCell?.colId === col.id;
                    return (
                      <th
                        key={col.id}
                        onClick={() => {
                          setSelectedCell({ rowIdx: selectedCell?.rowIdx ?? 0, colId: col.id });
                          setInspectorTab('column');
                        }}
                        className={`${col.primaryKey ? 'min-w-[88px]' : 'min-w-[140px]'} max-w-[300px] px-2.5 py-2 border-r border-[var(--ms-border)] text-xs font-semibold select-none cursor-pointer transition-colors ${
                          isColSelected
                            ? 'bg-[var(--ms-bg-selected-header)] text-[var(--ms-fg)]'
                            : 'text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <DataTypeIcon type={col.type} isForeignKey={isFk} />
                            <span className="truncate">{col.name}</span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Sort by ${col.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleColumnSort(col.id);
                            }}
                            className={`rounded p-0.5 hover:bg-[var(--ms-bg-surface)] cursor-pointer ${
                              sortEntry ? 'text-[#3c83c5]' : 'text-[var(--ms-fg-subtle)] opacity-60'
                            }`}
                          >
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                  <th className="w-10 px-2 py-2 border-r border-[var(--ms-border)] text-center">
                    <button
                      type="button"
                      onClick={() => setAddColOpen(true)}
                      aria-label="Add Column"
                      title="Add Column"
                      className="rounded p-1 text-[var(--ms-fg-muted)] hover:bg-[var(--ms-bg-subtle)] hover:text-[var(--ms-fg)] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleColumns.length + 2}
                      className="px-6 py-10 text-center text-sm text-[var(--ms-fg-muted)] bg-[var(--ms-bg-surface)]"
                    >
                      No records found. Click <strong>+ New Record</strong> below to add one.
                    </td>
                  </tr>
                ) : recordsData?.groups ? (
                  recordsData.groups.map((grp) => (
                    <React.Fragment key={grp.key}>
                      <tr className="bg-[var(--ms-bg-subtle)] border-b border-[var(--ms-border-strong)]">
                        <td
                          colSpan={visibleColumns.length + 2}
                          className="px-3.5 py-1.5 text-xs font-semibold text-[var(--ms-fg)]"
                        >
                          {grp.displayValue}{' '}
                          <span className="font-normal text-[var(--ms-fg-muted)] ml-1">
                            ({grp.count} {grp.count === 1 ? 'record' : 'records'})
                          </span>
                        </td>
                      </tr>
                      {grp.resultIndices.map((idx) => renderRow(rows[idx], idx))}
                    </React.Fragment>
                  ))
                ) : (
                  rows.map((row, idx) => renderRow(row, idx))
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Status & Pagination Bar */}
          <div className="shrink-0 border-t border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAddRecord}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Record</span>
              </button>
              <span className="text-xs text-[var(--ms-fg-muted)] tabular-nums">
                {totalCount === 0
                  ? 'Showing 0 records'
                  : `Showing ${page * pageSize + 1}–${Math.min(totalCount, (page + 1) * pageSize)} of ${totalCount}`}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1 disabled:opacity-40 hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
              >
                Prev
              </button>
              <span className="px-2 py-1 rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1 disabled:opacity-40 hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
              >
                Next
              </button>
              <select
                aria-label="Records per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
                className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2 py-1"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={500}>500</option>
              </select>
              <button
                type="button"
                onClick={() => void loadRecords()}
                className="inline-flex items-center gap-1 rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1 hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right-Hand 4-Tab Inspector */}
        {inspectorOpen && (
          <aside className="hidden md:flex w-80 shrink-0 border-l border-[var(--ms-border)] bg-[var(--ms-bg-surface)] flex-col overflow-hidden">
            <div className="grid grid-cols-4 border-b border-[var(--ms-border)] bg-[var(--ms-bg-header)] text-xs font-medium">
              {(['table', 'column', 'record', 'cell'] as InspectorTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setInspectorTab(tab)}
                  className={`py-2.5 capitalize border-b-2 transition-colors cursor-pointer ${
                    inspectorTab === tab
                      ? 'border-[#8e5cb5] bg-[var(--ms-bg-surface)] text-[var(--ms-fg)] font-semibold'
                      : 'border-transparent text-[var(--ms-fg-muted)] hover:text-[var(--ms-fg)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5 text-sm">
              {inspectorTab === 'table' && (
                <>
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                      Table Properties
                    </h3>
                    <div>
                      <label htmlFor="insp-table-name" className="block text-xs font-medium mb-1">
                        Name
                      </label>
                      <input
                        id="insp-table-name"
                        type="text"
                        value={tableNameDraft}
                        onChange={(e) => setTableNameDraft(e.target.value)}
                        className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="insp-table-desc" className="block text-xs font-medium mb-1">
                        Description
                      </label>
                      <textarea
                        id="insp-table-desc"
                        rows={2}
                        value={tableDescDraft}
                        onChange={(e) => setTableDescDraft(e.target.value)}
                        className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveTableProperties}
                      className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
                    >
                      Save Table Properties
                    </button>
                  </div>

                  <hr className="border-[var(--ms-border)]" />

                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                      Relationships
                    </h3>
                    {outgoingLinks.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[var(--ms-fg-muted)] flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" /> References From This Table
                        </div>
                        {outgoingLinks.map((link) => (
                          <button
                            key={link.constraintOid}
                            type="button"
                            onClick={() =>
                              navigate(
                                `/db/${databaseId}/schemas/${schemaOid}/tables/${link.targetTableOid}`,
                              )
                            }
                            className="w-full text-left rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)] p-2.5 hover:border-[var(--ms-border-strong)] cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ms-fg)]">
                              <Table2 className="w-3.5 h-3.5 text-[var(--ms-accent-table)]" />
                              <span>{link.targetTableName}</span>
                            </div>
                            <div className="text-[11px] text-[var(--ms-fg-muted)] mt-1 flex items-center gap-1">
                              <span>via</span>
                              <Link2 className="w-3 h-3 text-[#b65a9a]" />
                              <span>{link.sourceColumnName}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {incomingLinks.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[var(--ms-fg-muted)]">
                          Referenced By Other Tables
                        </div>
                        {incomingLinks.map((link) => (
                          <button
                            key={link.constraintOid}
                            type="button"
                            onClick={() =>
                              navigate(
                                `/db/${databaseId}/schemas/${schemaOid}/tables/${link.targetTableOid}`,
                              )
                            }
                            className="w-full text-left rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)] p-2.5 hover:border-[var(--ms-border-strong)] cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ms-fg)]">
                              <Table2 className="w-3.5 h-3.5 text-[var(--ms-accent-table)]" />
                              <span>{link.targetTableName}</span>
                            </div>
                            <div className="text-[11px] text-[var(--ms-fg-muted)] mt-1">
                              via {link.targetTableName}.{link.targetColumnName}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {outgoingLinks.length === 0 && incomingLinks.length === 0 && (
                      <p className="text-xs text-[var(--ms-fg-subtle)] m-0">
                        No foreign key relationships yet.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={schemaTables.length < 2}
                      onClick={() => setAddRelOpen(true)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ms-bg-subtle)] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create Relationship
                    </button>
                  </div>

                  <hr className="border-[var(--ms-border)]" />

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                      Actions
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.tables.delete(databaseId, tableOid);
                        onToast(`Deleted table "${table.name}"`);
                        navigate(`/db/${databaseId}/schemas/${schemaOid}`);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-[var(--ms-danger)] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Table
                    </button>
                  </div>
                </>
              )}

              {inspectorTab === 'column' && selectedColumn && (
                <div className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                    Column Properties
                  </h3>
                  <div>
                    <label htmlFor="insp-col-name" className="block text-xs font-medium mb-1">
                      Column Name
                    </label>
                    <input
                      id="insp-col-name"
                      type="text"
                      defaultValue={selectedColumn.name}
                      key={`col-name-${selectedColumn.id}`}
                      onBlur={async (e) => {
                        const val = e.target.value.trim();
                        if (!val || val === selectedColumn.name) return;
                        await api.columns.patch({
                          database_id: databaseId,
                          table_oid: tableOid,
                          column_id: selectedColumn.id,
                          name: val,
                        });
                        await loadMetadata();
                        onToast(`Renamed column to "${val}"`);
                      }}
                      className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="insp-col-type" className="block text-xs font-medium mb-1">
                      Data Type
                    </label>
                    <select
                      id="insp-col-type"
                      disabled={selectedColumn.primaryKey}
                      value={selectedColumn.type}
                      onChange={async (e) => {
                        await api.columns.patch({
                          database_id: databaseId,
                          table_oid: tableOid,
                          column_id: selectedColumn.id,
                          type: e.target.value as ColumnDataType,
                        });
                        await Promise.all([loadMetadata(), loadRecords()]);
                        onToast('Updated column data type');
                      }}
                      className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-sm disabled:opacity-60"
                    >
                      {ALL_COLUMN_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      disabled={selectedColumn.primaryKey}
                      checked={!selectedColumn.nullable}
                      onChange={async (e) => {
                        await api.columns.patch({
                          database_id: databaseId,
                          table_oid: tableOid,
                          column_id: selectedColumn.id,
                          nullable: !e.target.checked,
                        });
                        await loadMetadata();
                      }}
                    />
                    <span>Disallow NULL values</span>
                  </label>
                  {!selectedColumn.primaryKey && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.columns.delete(databaseId, tableOid, selectedColumn.id);
                        setSelectedCell(null);
                        await Promise.all([loadMetadata(), loadRecords()]);
                        onToast(`Deleted column "${selectedColumn.name}"`);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-red-300 px-3 py-1.5 text-xs font-medium text-[var(--ms-danger)] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Column
                    </button>
                  )}
                </div>
              )}

              {inspectorTab === 'record' && (
                <div className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                    Selected Record
                  </h3>
                  {selectedRecord && pkColumn ? (
                    <>
                      <div className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)] p-3">
                        <div className="text-xs text-[var(--ms-fg-subtle)]">Record Summary</div>
                        <div className="text-sm font-semibold mt-0.5">
                          {recordsData?.recordSummaries[String(selectedRecord[String(pkColumn.id)])] ??
                            `#${String(selectedRecord[String(pkColumn.id)])}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/db/${databaseId}/schemas/${schemaOid}/tables/${tableOid}/records/${selectedRecord[String(pkColumn.id)]}`,
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-[var(--ms-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open Record Page
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const id = selectedRecord[String(pkColumn.id)];
                          await api.records.delete(databaseId, tableOid, [id]);
                          setSelectedCell(null);
                          await loadRecords();
                          onToast(`Deleted record #${String(id)}`);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-red-300 px-3 py-1.5 text-xs font-medium text-[var(--ms-danger)] hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Record
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--ms-fg-muted)] m-0">
                      Click any cell in the grid to inspect its record.
                    </p>
                  )}
                </div>
              )}

              {inspectorTab === 'cell' && (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                    Cell Content
                  </h3>
                  {selectedRecord && selectedColumn && pkColumn ? (
                    <>
                      <div className="text-xs text-[var(--ms-fg-muted)]">
                        Column: <strong className="text-[var(--ms-fg)]">{selectedColumn.name}</strong>
                      </div>
                      <textarea
                        rows={5}
                        readOnly={selectedColumn.primaryKey}
                        key={`cell-${String(selectedRecord[String(pkColumn.id)])}-${selectedColumn.id}`}
                        defaultValue={
                          selectedRecord[String(selectedColumn.id)] === null
                            ? ''
                            : String(selectedRecord[String(selectedColumn.id)])
                        }
                        onBlur={(e) => {
                          if (!selectedColumn.primaryKey) {
                            void saveCellEdit(
                              selectedRecord[String(pkColumn.id)],
                              selectedColumn.id,
                              e.target.value,
                            );
                          }
                        }}
                        className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-2 text-xs font-mono"
                      />
                    </>
                  ) : (
                    <p className="text-xs text-[var(--ms-fg-muted)] m-0">
                      Select a cell to view or edit its full value.
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add Column Modal */}
      <Modal open={addColOpen} title="Add Column" onClose={() => setAddColOpen(false)}>
        <form onSubmit={handleAddColumn} className="space-y-4">
          <div>
            <label htmlFor="add-col-name" className="block text-sm font-medium mb-1">
              Column Name
            </label>
            <input
              id="add-col-name"
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. notes"
              required
              autoFocus
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="add-col-type" className="block text-sm font-medium mb-1">
              Data Type
            </label>
            <select
              id="add-col-type"
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as ColumnDataType)}
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm"
            >
              {ALL_COLUMN_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddColOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Add Column
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Relationship Modal */}
      <Modal
        open={addRelOpen}
        title="Create Foreign Key Relationship"
        onClose={() => setAddRelOpen(false)}
      >
        <form onSubmit={handleAddRelationship} className="space-y-4">
          <div>
            <label htmlFor="rel-target-table" className="block text-sm font-medium mb-1">
              Target Table
            </label>
            <select
              id="rel-target-table"
              value={relTargetTableOid}
              onChange={(e) => setRelTargetTableOid(Number(e.target.value))}
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm"
            >
              {schemaTables
                .filter((t) => t.oid !== table.oid)
                .map((t) => (
                  <option key={t.oid} value={t.oid}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor="rel-col-name" className="block text-sm font-medium mb-1">
              New Link Column Name in &ldquo;{table.name}&rdquo;
            </label>
            <input
              id="rel-col-name"
              type="text"
              value={relColName}
              onChange={(e) => setRelColName(e.target.value)}
              placeholder="e.g. related_id"
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddRelOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Create Link
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Selector for FK Cells */}
      {fkPickerState && (
        <RecordSelectorModal
          open={true}
          databaseId={databaseId}
          tableOid={fkPickerState.targetTableOid}
          tableName={fkPickerState.targetTableName}
          currentValue={fkPickerState.currentValue}
          onClose={() => setFkPickerState(null)}
          onSelect={async (val) => {
            await api.records.patch(databaseId, tableOid, fkPickerState.recordId, {
              [String(fkPickerState.colId)]: val,
            });
            await loadRecords();
          }}
        />
      )}
    </div>
  );
};
