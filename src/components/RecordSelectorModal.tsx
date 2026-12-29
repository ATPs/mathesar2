import React, { useEffect, useState } from 'react';
import { Search, Table2 } from 'lucide-react';
import { api } from '../api/rpcClient';
import type { CellValue } from '../types/mathesar';
import { Modal } from './Modal';

interface RecordSelectorModalProps {
  open: boolean;
  databaseId: number;
  tableOid: number;
  tableName: string;
  currentValue?: CellValue;
  onSelect: (value: CellValue, label: string) => void;
  onClose: () => void;
  allowClear?: boolean;
}

export const RecordSelectorModal: React.FC<RecordSelectorModalProps> = ({
  open,
  databaseId,
  tableOid,
  tableName,
  currentValue,
  onSelect,
  onClose,
  allowClear = true,
}) => {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<{ key: CellValue; label: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    api.records
      .listSummaries(databaseId, tableOid, search)
      .then((res) => {
        if (active) setItems(res.results);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, databaseId, tableOid, search]);

  return (
    <Modal open={open} title={`Select a Record from ${tableName}`} onClose={onClose}>
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ms-fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tableName}...`}
            aria-label={`Search ${tableName}`}
            autoFocus
            className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] pl-9 pr-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#5380b6]"
          />
        </div>

        <div className="border border-[var(--ms-border)] rounded-md divide-y divide-[var(--ms-border)] max-h-72 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-sm text-[var(--ms-fg-muted)] text-center">Loading records...</div>
          ) : items.length === 0 ? (
            <div className="p-4 text-sm text-[var(--ms-fg-muted)] text-center">No matching records found.</div>
          ) : (
            items.map((item) => {
              const isCurrent =
                currentValue !== undefined &&
                currentValue !== null &&
                String(item.key) === String(currentValue);
              return (
                <button
                  key={String(item.key)}
                  type="button"
                  onClick={() => {
                    onSelect(item.key, item.label);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-[var(--ms-bg-hover)] cursor-pointer transition-colors ${
                    isCurrent ? 'bg-[var(--ms-bg-selected)] font-medium' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Table2 className="w-3.5 h-3.5 text-[var(--ms-accent-table)] shrink-0" />
                    <span className="truncate text-[var(--ms-fg)]">{item.label}</span>
                  </span>
                  <span className="text-xs font-mono text-[var(--ms-fg-subtle)] ml-3 shrink-0">
                    #{String(item.key)}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {allowClear && (
          <div className="flex justify-between items-center pt-1">
            <button
              type="button"
              onClick={() => {
                onSelect(null, '');
                onClose();
              }}
              className="text-xs text-[var(--ms-danger)] hover:underline cursor-pointer"
            >
              Clear linked value (set NULL)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--ms-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
};
