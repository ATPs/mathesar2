import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Download,
  Plus,
  Save,
  Table2,
  Trash2,
} from 'lucide-react';
import Papa from 'papaparse';
import { api } from '../api/rpcClient';
import { DataTypeIcon } from '../components/DataTypeIcon';
import type {
  ExplorationColumn,
  ExplorationDef,
  ExplorationRunResult,
  JoinableLink,
  TableInfo,
} from '../types/mathesar';

interface ExplorationPageProps {
  databaseId: number;
  schemaOid: number;
  explorationId: number | 'new';
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const ExplorationPage: React.FC<ExplorationPageProps> = ({
  databaseId,
  schemaOid,
  explorationId,
  navigate,
  onToast,
}) => {
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [joinableLinks, setJoinableLinks] = useState<JoinableLink[]>([]);
  const [name, setName] = useState('Untitled Exploration');
  const [description, setDescription] = useState('');
  const [savedId, setSavedId] = useState<number | undefined>(
    explorationId === 'new' ? undefined : explorationId,
  );
  const [baseTableOid, setBaseTableOid] = useState<number>(0);
  const [columns, setColumns] = useState<ExplorationColumn[]>([]);
  const [sortAlias, setSortAlias] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [groupByAlias, setGroupByAlias] = useState<string>('');
  const [sidebarTab, setSidebarTab] = useState<'columns' | 'transform'>('columns');
  const [expandedLinks, setExpandedLinks] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<ExplorationRunResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.tables.list(databaseId, schemaOid),
      explorationId === 'new'
        ? Promise.resolve(null)
        : api.explorations.get(databaseId, explorationId),
    ])
      .then(([tablesList, exp]) => {
        if (!active) return;
        setTables(tablesList);
        if (exp) {
          setSavedId(exp.id);
          setName(exp.name);
          setDescription(exp.description ?? '');
          setBaseTableOid(exp.baseTableOid);
          setColumns(exp.columns);
          if (exp.sort[0]) {
            setSortAlias(exp.sort[0].alias);
            setSortDir(exp.sort[0].direction);
          }
          setGroupByAlias(exp.summarization?.groupByAlias ?? '');
        } else if (tablesList.length > 0) {
          const first = tablesList[0];
          setBaseTableOid(first.oid);
          setColumns(
            first.columns.slice(0, 4).map((c) => ({
              alias: c.name.toLowerCase().replace(/\s+/g, '_'),
              displayName: c.name,
              sourceTableOid: first.oid,
              sourceColumnId: c.id,
            })),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [databaseId, schemaOid, explorationId]);

  useEffect(() => {
    if (!baseTableOid) return;
    api.tables.listJoinable(databaseId, baseTableOid).then(setJoinableLinks);
  }, [databaseId, baseTableOid]);

  const runQuery = useCallback(async () => {
    if (!baseTableOid || columns.length === 0) {
      setResult(null);
      return;
    }
    const res = await api.explorations.run({
      database_id: databaseId,
      base_table_oid: baseTableOid,
      columns,
      sort: sortAlias ? [{ alias: sortAlias, direction: sortDir }] : [],
      summarization: groupByAlias
        ? { groupByAlias, aggregations: [] }
        : null,
    });
    setResult(res);
  }, [databaseId, baseTableOid, columns, sortAlias, sortDir, groupByAlias]);

  useEffect(() => {
    if (!loading) {
      void runQuery();
    }
  }, [loading, runQuery]);

  const baseTable = tables.find((t) => t.oid === baseTableOid) ?? null;

  const addColumn = (
    tableObj: TableInfo,
    colId: number,
    colName: string,
    viaConstraintOid?: number,
  ) => {
    const baseAlias = colName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    let alias = baseAlias;
    let i = 2;
    while (columns.some((c) => c.alias === alias)) {
      alias = `${baseAlias}_${i++}`;
    }
    setColumns((prev) => [
      ...prev,
      {
        alias,
        displayName: viaConstraintOid ? `${tableObj.name} ${colName}` : colName,
        sourceTableOid: tableObj.oid,
        sourceColumnId: colId,
        viaConstraintOid,
      },
    ]);
  };

  const handleSave = async () => {
    if (!baseTableOid) return;
    const payload: Omit<ExplorationDef, 'id'> & { id?: number } = {
      id: savedId,
      databaseId,
      schemaOid,
      name: name.trim() || 'Untitled Exploration',
      description: description.trim() || null,
      baseTableOid,
      columns,
      filters: [],
      sort: sortAlias ? [{ alias: sortAlias, direction: sortDir }] : [],
      summarization: groupByAlias ? { groupByAlias, aggregations: [] } : null,
    };
    const saved = await api.explorations.save(payload);
    setSavedId(saved.id);
    onToast(`Saved exploration "${saved.name}"`);
    if (explorationId === 'new') {
      navigate(`/db/${databaseId}/schemas/${schemaOid}/explorations/${saved.id}`);
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    const fields = result.columns.map((c) => c.displayName);
    const data = result.rows.map((row) =>
      result.columns.map((c) => {
        const val = row[c.alias];
        if (Array.isArray(val)) return val.join('; ');
        return val === null || val === undefined ? '' : String(val);
      }),
    );
    const csv = Papa.unparse({ fields, data });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'exploration'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading Data Explorer...</div>;
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Top Bar */}
      <div className="shrink-0 border-b border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#6990c5] text-white flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Exploration name"
              className="text-lg font-semibold text-[var(--ms-fg)] bg-transparent border-b border-transparent hover:border-[var(--ms-border)] focus:border-[#5380b6] focus:outline-none"
            />
            <div className="text-xs text-[var(--ms-fg-muted)] flex items-center gap-2 mt-0.5">
              <span>Based on</span>
              <select
                aria-label="Base Table"
                value={baseTableOid}
                onChange={(e) => {
                  const oid = Number(e.target.value);
                  setBaseTableOid(oid);
                  const t = tables.find((x) => x.oid === oid);
                  if (t) {
                    setColumns(
                      t.columns.slice(0, 4).map((c) => ({
                        alias: c.name.toLowerCase().replace(/\s+/g, '_'),
                        displayName: c.name,
                        sourceTableOid: t.oid,
                        sourceColumnId: c.id,
                      })),
                    );
                    setSortAlias('');
                    setGroupByAlias('');
                  }
                }}
                className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2 py-0.5 text-xs font-medium text-[var(--ms-fg)]"
              >
                {tables.map((t) => (
                  <option key={t.oid} value={t.oid}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!result}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-3 py-1.5 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)] disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          {savedId && (
            <button
              type="button"
              onClick={async () => {
                await api.explorations.delete(databaseId, savedId);
                onToast(`Deleted exploration "${name}"`);
                navigate(`/db/${databaseId}/schemas/${schemaOid}`);
              }}
              aria-label="Delete Exploration"
              className="rounded-md border border-red-300 px-2.5 py-1.5 text-xs text-[var(--ms-danger)] hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body Split: Left Column Picker + Results Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside className="w-80 shrink-0 border-r border-[var(--ms-border)] bg-[var(--ms-bg-surface)] flex flex-col overflow-hidden">
          <div className="grid grid-cols-2 border-b border-[var(--ms-border)] bg-[var(--ms-bg-header)] text-xs font-medium">
            <button
              type="button"
              onClick={() => setSidebarTab('columns')}
              className={`py-2.5 border-b-2 cursor-pointer ${
                sidebarTab === 'columns'
                  ? 'border-[#8e5cb5] bg-[var(--ms-bg-surface)] text-[var(--ms-fg)] font-semibold'
                  : 'border-transparent text-[var(--ms-fg-muted)]'
              }`}
            >
              Select Columns
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('transform')}
              className={`py-2.5 border-b-2 cursor-pointer ${
                sidebarTab === 'transform'
                  ? 'border-[#8e5cb5] bg-[var(--ms-bg-surface)] text-[var(--ms-fg)] font-semibold'
                  : 'border-transparent text-[var(--ms-fg-muted)]'
              }`}
            >
              Transform Results
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
            {sidebarTab === 'columns' ? (
              <>
                <p className="text-[var(--ms-fg-muted)] m-0 leading-relaxed">
                  Select columns from the base table or its linked tables to include in this
                  exploration.
                </p>

                {baseTable && (
                  <div className="space-y-2">
                    <div className="font-semibold text-[var(--ms-fg)]">From Base Table</div>
                    <div className="space-y-1.5">
                      {baseTable.columns.map((c) => {
                        const count = columns.filter(
                          (col) => col.sourceTableOid === baseTable.oid && col.sourceColumnId === c.id,
                        ).length;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => addColumn(baseTable, c.id, c.name)}
                            className="w-full flex items-center justify-between rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)] px-2.5 py-2 hover:border-[var(--ms-border-strong)] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <DataTypeIcon type={c.type} />
                              <span className="truncate font-medium text-[var(--ms-fg)]">
                                {c.name}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[var(--ms-fg-muted)]">
                              {count > 0 && (
                                <span className="rounded bg-[var(--ms-bg-subtle)] px-1.5 py-0.5 text-[10px]">
                                  {count}
                                </span>
                              )}
                              <Plus className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {joinableLinks.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-semibold text-[var(--ms-fg)]">Related Tables</div>
                    <div className="space-y-2">
                      {joinableLinks.map((link) => {
                        const relTable = tables.find((t) => t.oid === link.targetTableOid);
                        if (!relTable) return null;
                        const expanded = expandedLinks.has(link.constraintOid);
                        return (
                          <div
                            key={link.constraintOid}
                            className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)] overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLinks((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(link.constraintOid)) next.delete(link.constraintOid);
                                  else next.add(link.constraintOid);
                                  return next;
                                })
                              }
                              className="w-full flex items-center gap-1.5 px-2.5 py-2 text-left hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <Table2 className="w-3.5 h-3.5 text-[var(--ms-accent-table)] shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold text-[var(--ms-fg)] truncate">
                                  {relTable.name}
                                </div>
                                <div className="text-[10px] text-[var(--ms-fg-subtle)]">
                                  via {link.direction === 'outgoing' ? link.sourceColumnName : link.targetColumnName}
                                </div>
                              </div>
                            </button>
                            {expanded && (
                              <div className="border-t border-[var(--ms-border)] p-2 space-y-1 bg-[var(--ms-bg-surface)]">
                                {relTable.columns.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() =>
                                      addColumn(relTable, c.id, c.name, link.constraintOid)
                                    }
                                    className="w-full flex items-center justify-between rounded px-2 py-1.5 hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-1.5 truncate">
                                      <DataTypeIcon type={c.type} />
                                      <span className="truncate">{c.name}</span>
                                    </span>
                                    <Plus className="w-3 h-3 text-[var(--ms-fg-muted)]" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor="exp-sort-col" className="block font-semibold mb-1">
                    Sort Results By
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      id="exp-sort-col"
                      value={sortAlias}
                      onChange={(e) => setSortAlias(e.target.value)}
                      className="flex-1 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1.5"
                    >
                      <option value="">None</option>
                      {columns.map((c) => (
                        <option key={c.alias} value={c.alias}>
                          {c.displayName}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Sort Direction"
                      value={sortDir}
                      onChange={(e) => setSortDir(e.target.value as 'asc' | 'desc')}
                      className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1.5"
                    >
                      <option value="asc">Asc</option>
                      <option value="desc">Desc</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="exp-summarize-col" className="block font-semibold mb-1">
                    Summarize / Group By
                  </label>
                  <select
                    id="exp-summarize-col"
                    value={groupByAlias}
                    onChange={(e) => setGroupByAlias(e.target.value)}
                    className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1.5"
                  >
                    <option value="">No Summarization</option>
                    {columns.map((c) => (
                      <option key={c.alias} value={c.alias}>
                        {c.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="exp-desc-input" className="block font-semibold mb-1">
                    Description
                  </label>
                  <textarea
                    id="exp-desc-input"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what this exploration shows..."
                    className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2 py-1.5"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Results Table */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--ms-bg-base)]">
          <div className="flex-1 overflow-auto">
            {!result || result.columns.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--ms-fg-muted)]">
                Add columns from the left panel to preview query results.
              </div>
            ) : (
              <table className="w-max min-w-full border-collapse text-left">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)]">
                    <th className="w-10 px-2.5 py-2 border-r border-[var(--ms-border)] text-center text-xs text-[var(--ms-fg-subtle)]">
                      #
                    </th>
                    {result.columns.map((c) => (
                      <th
                        key={c.alias}
                        className="min-w-[140px] max-w-[320px] px-3 py-2 border-r border-[var(--ms-border)] text-xs font-semibold text-[var(--ms-fg)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <DataTypeIcon type={c.type} />
                            <span className="truncate">{c.displayName}</span>
                          </span>
                          {!groupByAlias && (
                            <button
                              type="button"
                              aria-label={`Remove column ${c.displayName}`}
                              onClick={() =>
                                setColumns((prev) => prev.filter((item) => item.alias !== c.alias))
                              }
                              className="text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-border)] bg-[var(--ms-bg-surface)]">
                  {result.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--ms-bg-hover)]/40">
                      <td className="px-2.5 py-1.5 border-r border-[var(--ms-border)] text-center text-xs text-[var(--ms-fg-subtle)] bg-[var(--ms-bg-header)] tabular-nums">
                        {idx + 1}
                      </td>
                      {result.columns.map((c) => {
                        const val = row[c.alias];
                        return (
                          <td
                            key={c.alias}
                            className="min-w-[140px] max-w-[360px] px-3 py-1.5 border-r border-[var(--ms-border)] text-sm"
                          >
                            {Array.isArray(val) ? (
                              <div className="flex flex-wrap gap-1">
                                {val.map((item, i) => (
                                  <span
                                    key={i}
                                    className="inline-block rounded-full border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-2.5 py-0.5 text-xs text-[var(--ms-fg)] truncate max-w-[260px]"
                                    title={item}
                                  >
                                    {item}
                                  </span>
                                ))}
                              </div>
                            ) : val === null || val === undefined ? (
                              <span className="rounded bg-[var(--ms-bg-subtle)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--ms-fg-subtle)]">
                                NULL
                              </span>
                            ) : (
                              <div className="truncate" title={String(val)}>
                                {String(val)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-4 py-2 text-xs text-[var(--ms-fg-muted)]">
            Showing 1–{result?.totalCount ?? 0} of {result?.totalCount ?? 0}
          </div>
        </div>
      </div>
    </div>
  );
};
