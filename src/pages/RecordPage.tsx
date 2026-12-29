import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ExternalLink, FileText, Plus, Table2, Trash2, X } from 'lucide-react';
import { api } from '../api/rpcClient';
import { DataTypeIcon, formatCellValue } from '../components/DataTypeIcon';
import { RecordSelectorModal } from '../components/RecordSelectorModal';
import type { CellValue, RecordDetailResponse } from '../types/mathesar';

interface RecordPageProps {
  databaseId: number;
  schemaOid: number;
  tableOid: number;
  recordId: string;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const RecordPage: React.FC<RecordPageProps> = ({
  databaseId,
  schemaOid,
  tableOid,
  recordId,
  navigate,
  onToast,
}) => {
  const [detail, setDetail] = useState<RecordDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [fkPicker, setFkPicker] = useState<{
    colId: number;
    targetTableOid: number;
    targetTableName: string;
    currentValue: CellValue;
  } | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.records.get(databaseId, tableOid, recordId);
      setDetail(res);
      const drafts: Record<string, string> = {};
      for (const col of res.table.columns) {
        const val = res.record[String(col.id)];
        drafts[String(col.id)] = val === null || val === undefined ? '' : String(val);
      }
      setDraftValues(drafts);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [databaseId, tableOid, recordId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleFieldSave = async (colId: number, value: unknown) => {
    try {
      await api.records.patch(databaseId, tableOid, recordId, {
        [String(colId)]: value === '' ? null : value,
      });
      await loadDetail();
      onToast('Saved record field');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update field');
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading record...</div>;
  }

  if (!detail) {
    return (
      <div className="p-8 space-y-3">
        <h1 className="text-lg font-semibold">Record not found</h1>
        <button
          type="button"
          onClick={() => navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${tableOid}`)}
          className="rounded bg-[var(--ms-primary)] px-3.5 py-1.5 text-sm text-white cursor-pointer"
        >
          Back to Table
        </button>
      </div>
    );
  }

  const outgoingFkByCol = new Map(
    detail.foreignKeys
      .filter((fk) => fk.sourceTableOid === tableOid)
      .map((fk) => [fk.sourceColumnId, fk]),
  );

  return (
    <div className="flex-1 overflow-y-auto px-6 py-7">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Record Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#f1d9f6] dark:bg-[#4a2854] text-[#7a3388] dark:text-[#f0cbf8] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-[var(--ms-fg-muted)]">
                {detail.table.name} Record
              </div>
              <h1 className="text-2xl font-semibold text-[var(--ms-fg)] m-0">{detail.summary}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${tableOid}`)
              }
              className="rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ms-bg-hover)] cursor-pointer"
            >
              Back to {detail.table.name}
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.records.delete(databaseId, tableOid, [recordId]);
                onToast('Deleted record');
                navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${tableOid}`);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-[var(--ms-danger)] hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Record
            </button>
          </div>
        </div>

        {/* Editable Record Fields Card */}
        <section className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] divide-y divide-[var(--ms-border)]">
          {detail.table.columns.map((col) => {
            const fk = outgoingFkByCol.get(col.id);
            const rawVal = detail.record[String(col.id)] ?? null;
            const linkedSummary =
              fk && rawVal !== null
                ? detail.linkedRecordSummaries?.[String(col.id)]?.[String(rawVal)]
                : undefined;

            return (
              <div
                key={col.id}
                className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 px-5 py-3.5"
              >
                <label
                  htmlFor={`rec-field-${col.id}`}
                  className="sm:col-span-3 flex items-center sm:justify-end gap-1.5 text-sm font-medium text-[var(--ms-fg)]"
                >
                  <DataTypeIcon type={col.type} isForeignKey={Boolean(fk)} />
                  <span>{col.name}</span>
                </label>

                <div className="sm:col-span-9">
                  {col.primaryKey ? (
                    <div className="text-sm font-mono text-[var(--ms-fg-muted)] px-3 py-2 rounded border border-[var(--ms-border)] bg-[var(--ms-bg-base)]">
                      {String(rawVal)}
                    </div>
                  ) : fk ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5">
                      {rawVal !== null ? (
                        <span className="inline-flex items-center gap-1.5 rounded px-2.5 py-0.5 text-xs font-medium bg-[var(--ms-accent-fk-bg)] text-[var(--ms-accent-fk-fg)] border border-[var(--ms-accent-fk-border)]">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/db/${databaseId}/schemas/${schemaOid}/tables/${fk.targetTableOid}/records/${rawVal}`,
                              )
                            }
                            className="hover:underline cursor-pointer"
                          >
                            {linkedSummary ?? `#${String(rawVal)}`}
                          </button>
                          <button
                            type="button"
                            aria-label={`Clear ${col.name}`}
                            onClick={() => void handleFieldSave(col.id, null)}
                            className="hover:opacity-70 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--ms-fg-subtle)]">Not linked</span>
                      )}
                      <button
                        type="button"
                        aria-label={`Change ${col.name}`}
                        onClick={() =>
                          setFkPicker({
                            colId: col.id,
                            targetTableOid: fk.targetTableOid,
                            targetTableName: col.name,
                            currentValue: rawVal,
                          })
                        }
                        className="rounded p-1 hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4 text-[var(--ms-fg-muted)]" />
                      </button>
                    </div>
                  ) : (
                    <input
                      id={`rec-field-${col.id}`}
                      type={col.type === 'date' ? 'date' : 'text'}
                      value={draftValues[String(col.id)] ?? ''}
                      onChange={(e) =>
                        setDraftValues((prev) => ({ ...prev, [String(col.id)]: e.target.value }))
                      }
                      onBlur={() => {
                        const prevStr = rawVal === null ? '' : String(rawVal);
                        const nextStr = draftValues[String(col.id)] ?? '';
                        if (nextStr !== prevStr) {
                          void handleFieldSave(col.id, nextStr);
                        }
                      }}
                      className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#3c83c5]"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* Related Records Sections */}
        {detail.relatedRecords.map((rel) => {
          const relPk = rel.columns.find((c) => c.primaryKey) ?? rel.columns[0];
          const displayCols = rel.columns.filter((c) => c.id !== rel.referencingColumnId);
          return (
            <section key={`${rel.tableOid}-${rel.referencingColumnId}`} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Table2 className="w-5 h-5 text-[var(--ms-accent-table)]" />
                  <h2 className="text-lg font-semibold text-[var(--ms-fg)] m-0">
                    {rel.tableName}
                  </h2>
                  <span className="text-xs text-[var(--ms-fg-muted)]">
                    ({rel.totalCount} related {rel.totalCount === 1 ? 'record' : 'records'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.records.add(databaseId, rel.tableOid, {
                      [String(rel.referencingColumnId)]: detail.record[String(detail.table.columns[0].id)],
                    });
                    await loadDetail();
                    onToast(`Added related record in ${rel.tableName}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add {rel.tableName} Record
                </button>
              </div>

              <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--ms-border)] bg-[var(--ms-bg-header)]">
                      <th className="w-10 px-2.5 py-2 border-r border-[var(--ms-border)] text-xs text-[var(--ms-fg-subtle)]">
                        #
                      </th>
                      {displayCols.map((c) => (
                        <th
                          key={c.id}
                          className="px-3 py-2 border-r border-[var(--ms-border)] text-xs font-semibold text-[var(--ms-fg)]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <DataTypeIcon
                              type={c.type}
                              isForeignKey={Boolean(rel.linkedRecordSummaries[String(c.id)])}
                            />
                            {c.name}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ms-border)]">
                    {rel.records.length === 0 ? (
                      <tr>
                        <td
                          colSpan={displayCols.length + 1}
                          className="px-4 py-6 text-center text-xs text-[var(--ms-fg-muted)]"
                        >
                          No related {rel.tableName.toLowerCase()} linked to this record.
                        </td>
                      </tr>
                    ) : (
                      rel.records.map((rec, idx) => {
                        const rPk = rec[String(relPk.id)];
                        return (
                          <tr key={String(rPk)} className="hover:bg-[var(--ms-bg-hover)]/40">
                            <td className="px-2.5 py-2 border-r border-[var(--ms-border)] text-xs text-[var(--ms-fg-subtle)] bg-[var(--ms-bg-header)]">
                              {idx + 1}
                            </td>
                            {displayCols.map((c) => {
                              const val = rec[String(c.id)] ?? null;
                              const linked =
                                val !== null
                                  ? rel.linkedRecordSummaries[String(c.id)]?.[String(val)]
                                  : undefined;
                              return (
                                <td
                                  key={c.id}
                                  className="px-3 py-2 border-r border-[var(--ms-border)]"
                                >
                                  {c.primaryKey ? (
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="tabular-nums">{String(val)}</span>
                                      <button
                                        type="button"
                                        aria-label={`Open ${rel.tableName} record ${String(val)}`}
                                        onClick={() =>
                                          navigate(
                                            `/db/${databaseId}/schemas/${schemaOid}/tables/${rel.tableOid}/records/${rPk}`,
                                          )
                                        }
                                        className="rounded p-0.5 text-[#4c74b9] hover:bg-[var(--ms-bg-selected)] cursor-pointer"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : linked ? (
                                    <span className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium bg-[var(--ms-accent-fk-bg)] text-[var(--ms-accent-fk-fg)] border border-[var(--ms-accent-fk-border)]">
                                      {linked}
                                    </span>
                                  ) : val === null ? (
                                    <span className="text-xs font-mono text-[var(--ms-fg-subtle)]">
                                      NULL
                                    </span>
                                  ) : (
                                    <span>{formatCellValue(val, c.type)}</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      {fkPicker && (
        <RecordSelectorModal
          open={true}
          databaseId={databaseId}
          tableOid={fkPicker.targetTableOid}
          tableName={fkPicker.targetTableName}
          currentValue={fkPicker.currentValue}
          onClose={() => setFkPicker(null)}
          onSelect={(val) => void handleFieldSave(fkPicker.colId, val)}
        />
      )}
    </div>
  );
};
