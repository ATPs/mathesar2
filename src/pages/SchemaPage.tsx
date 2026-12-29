import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Compass,
  GitFork,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/rpcClient';
import { Modal } from '../components/Modal';
import { RecordSelectorModal } from '../components/RecordSelectorModal';
import type { ExplorationDef, FormDef, SchemaInfo, TableInfo } from '../types/mathesar';

interface SchemaPageProps {
  databaseId: number;
  schemaOid: number;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
  onSchemaUpdated?: () => void;
}

export const SchemaPage: React.FC<SchemaPageProps> = ({
  databaseId,
  schemaOid,
  navigate,
  onToast,
  onSchemaUpdated,
}) => {
  const [schema, setSchema] = useState<SchemaInfo | null>(null);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [explorations, setExplorations] = useState<ExplorationDef[]>([]);
  const [forms, setForms] = useState<FormDef[]>([]);
  const [loading, setLoading] = useState(true);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameDesc, setRenameDesc] = useState('');

  const [newTableOpen, setNewTableOpen] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableDesc, setNewTableDesc] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [importName, setImportName] = useState('');
  const [importCsvText, setImportCsvText] = useState(
    'name,category,price\nEspresso Blend,Coffee,16.50\nMatcha Tin,Tea,24.00\nCeramic Mug,Merch,18.00',
  );

  const [newFormOpen, setNewFormOpen] = useState(false);
  const [newFormName, setNewFormName] = useState('');
  const [newFormTableOid, setNewFormTableOid] = useState<number>(0);

  const [findRecordTable, setFindRecordTable] = useState<TableInfo | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [schemasList, tablesList, expList, formsList] = await Promise.all([
        api.schemas.list(databaseId),
        api.tables.list(databaseId, schemaOid),
        api.explorations.list(databaseId, schemaOid),
        api.forms.list(databaseId, schemaOid),
      ]);
      const found = schemasList.find((s) => s.oid === schemaOid) ?? null;
      setSchema(found);
      setRenameValue(found?.name ?? '');
      setRenameDesc(found?.description ?? '');
      setTables(tablesList);
      setExplorations(expList);
      setForms(formsList);
      if (tablesList.length > 0) {
        setNewFormTableOid((prev) => prev || tablesList[0].oid);
      }
    } finally {
      setLoading(false);
    }
  }, [databaseId, schemaOid]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRenameSchema = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameValue.trim()) return;
    const updated = await api.schemas.patch(databaseId, schemaOid, {
      name: renameValue.trim(),
      description: renameDesc.trim(),
    });
    setSchema(updated);
    setRenameOpen(false);
    onSchemaUpdated?.();
    onToast(`Renamed schema to "${updated.name}"`);
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.tables.add({
      database_id: databaseId,
      schema_oid: schemaOid,
      table_name: newTableName.trim() || undefined,
      comment: newTableDesc.trim() || undefined,
    });
    setNewTableOpen(false);
    setNewTableName('');
    setNewTableDesc('');
    onToast(`Created table "${created.name}"`);
    navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${created.oid}`);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.importCsv({
        database_id: databaseId,
        schema_oid: schemaOid,
        table_name: importName.trim() || 'Imported Table',
        csv_text: importCsvText,
      });
      setImportOpen(false);
      setImportName('');
      onToast(`Imported "${created.name}" (${created.rowCount} rows)`);
      navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${created.oid}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const handleDeleteTable = async (t: TableInfo) => {
    await api.tables.delete(databaseId, t.oid);
    setTables((prev) => prev.filter((item) => item.oid !== t.oid));
    onToast(`Deleted table "${t.name}"`);
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormTableOid) return;
    const created = await api.forms.add({
      database_id: databaseId,
      schema_oid: schemaOid,
      base_table_oid: newFormTableOid,
      name: newFormName.trim() || 'New Form',
    });
    setNewFormOpen(false);
    setNewFormName('');
    onToast(`Created form "${created.name}"`);
    navigate(`/db/${databaseId}/schemas/${schemaOid}/forms/${created.id}`);
  };

  if (loading) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading schema...</div>;
  }

  if (!schema) {
    return <div className="p-8 text-sm">Schema not found.</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <section className="ms-banner-schema px-6 py-7">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ms-accent-schema)] mb-1">
              <GitFork className="w-4 h-4" />
              <span>Schema</span>
            </div>
            <h1 className="text-2xl font-semibold text-[var(--ms-fg)] m-0">{schema.name}</h1>
            {schema.description && (
              <p className="text-sm text-[var(--ms-fg-muted)] mt-1 m-0">{schema.description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRenameOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)]/80 px-3.5 py-2 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-surface)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Rename Schema</span>
            </button>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Tables Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Tables</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setNewTableOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Table</span>
              </button>
            </div>
          </div>

          {tables.length === 0 ? (
            <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--ms-fg-muted)] m-0">
                This schema does not have any tables yet.
              </p>
              <button
                type="button"
                onClick={() => setNewTableOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create your first table</span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] divide-y divide-[var(--ms-border)] overflow-hidden">
              {tables.map((t) => (
                <div
                  key={t.oid}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--ms-bg-hover)]/60 transition-colors"
                >
                  <a
                    href={`/db/${databaseId}/schemas/${schemaOid}/tables/${t.oid}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/db/${databaseId}/schemas/${schemaOid}/tables/${t.oid}`);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <Table2 className="w-4 h-4 text-[var(--ms-accent-table)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--ms-fg)] truncate">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-[var(--ms-fg-subtle)]">
                        {t.rowCount} {t.rowCount === 1 ? 'record' : 'records'} · {t.columns.length}{' '}
                        columns
                      </div>
                    </div>
                  </a>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setFindRecordTable(t)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
                    >
                      <Search className="w-3 h-3" />
                      <span>Find a Record</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTable(t)}
                      aria-label={`Delete table ${t.name}`}
                      className="rounded p-1.5 text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Explorations & Forms Column */}
        <div className="lg:col-span-5 space-y-8">
          {/* Explorations */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Explorations</h2>
              <button
                type="button"
                onClick={() => navigate(`/db/${databaseId}/schemas/${schemaOid}/explorations/new`)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Exploration</span>
              </button>
            </div>

            {explorations.length === 0 ? (
              <div className="rounded-lg border border-[#a9d0b9] bg-[#e9f5ee] dark:bg-[#1e3126] dark:border-[#355a44] p-6 text-center space-y-3">
                <h3 className="text-base font-semibold text-[#23543a] dark:text-[#98d8b5] m-0">
                  It&apos;s time to use your tables. Create your first exploration.
                </h3>
                <p className="text-xs text-[#2f6045] dark:text-[#a8cbb8] leading-relaxed m-0">
                  Explorations let you query across related tables to uncover trends and insights.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/db/${databaseId}/schemas/${schemaOid}/explorations/new`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#4c9a6e] bg-transparent px-3.5 py-1.5 text-sm font-medium text-[#23543a] dark:text-[#98d8b5] hover:bg-[#d8eee1] dark:hover:bg-[#274031] cursor-pointer"
                >
                  Open Data Explorer
                </button>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] divide-y divide-[var(--ms-border)]">
                {explorations.map((exp) => (
                  <a
                    key={exp.id}
                    href={`/db/${databaseId}/schemas/${schemaOid}/explorations/${exp.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/db/${databaseId}/schemas/${schemaOid}/explorations/${exp.id}`);
                    }}
                    className="flex items-start gap-3 px-4 py-3 hover:bg-[var(--ms-bg-hover)] transition-colors"
                  >
                    <Compass className="w-4 h-4 text-[var(--ms-accent-exploration)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--ms-fg)] truncate">
                        {exp.name}
                      </div>
                      {exp.description && (
                        <div className="text-xs text-[var(--ms-fg-muted)] mt-0.5 line-clamp-2">
                          {exp.description}
                        </div>
                      )}
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Forms */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Forms</h2>
              <button
                type="button"
                disabled={tables.length === 0}
                onClick={() => setNewFormOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Form</span>
              </button>
            </div>

            {forms.length === 0 ? (
              <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-5 text-center space-y-2.5">
                <p className="text-xs text-[var(--ms-fg-muted)] m-0">
                  Create shareable forms to collect new records directly into your tables.
                </p>
                {tables.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewFormOpen(true)}
                    className="rounded-md border border-[var(--ms-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                  >
                    Create Form
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] divide-y divide-[var(--ms-border)]">
                {forms.map((form) => (
                  <div
                    key={form.id}
                    className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-[var(--ms-bg-hover)] transition-colors"
                  >
                    <a
                      href={`/db/${databaseId}/schemas/${schemaOid}/forms/${form.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/db/${databaseId}/schemas/${schemaOid}/forms/${form.id}`);
                      }}
                      className="flex items-start gap-3 min-w-0 flex-1"
                    >
                      <ClipboardList className="w-4 h-4 text-[var(--ms-accent-form)] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--ms-fg)] truncate">
                          {form.name}
                        </div>
                        {form.description && (
                          <div className="text-xs text-[var(--ms-fg-muted)] mt-0.5 truncate">
                            {form.description}
                          </div>
                        )}
                      </div>
                    </a>
                    <button
                      type="button"
                      onClick={() => navigate(`/forms/${form.token}`)}
                      className="rounded border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)] cursor-pointer shrink-0"
                    >
                      Fill Form
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Rename Schema Modal */}
      <Modal open={renameOpen} title="Edit Schema" onClose={() => setRenameOpen(false)}>
        <form onSubmit={handleRenameSchema} className="space-y-4">
          <div>
            <label htmlFor="rename-schema-name" className="block text-sm font-medium mb-1">
              Schema Name
            </label>
            <input
              id="rename-schema-name"
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              required
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="rename-schema-desc" className="block text-sm font-medium mb-1">
              Description
            </label>
            <textarea
              id="rename-schema-desc"
              rows={2}
              value={renameDesc}
              onChange={(e) => setRenameDesc(e.target.value)}
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* New Table Modal */}
      <Modal open={newTableOpen} title="Create New Table" onClose={() => setNewTableOpen(false)}>
        <form onSubmit={handleCreateTable} className="space-y-4">
          <div>
            <label htmlFor="new-table-name" className="block text-sm font-medium mb-1">
              Table Name
            </label>
            <input
              id="new-table-name"
              type="text"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="e.g. Orders"
              autoFocus
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="new-table-desc" className="block text-sm font-medium mb-1">
              Description (optional)
            </label>
            <textarea
              id="new-table-desc"
              rows={2}
              value={newTableDesc}
              onChange={(e) => setNewTableDesc(e.target.value)}
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewTableOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Create Table
            </button>
          </div>
        </form>
      </Modal>

      {/* Import CSV Modal */}
      <Modal open={importOpen} title="Import Table from CSV" onClose={() => setImportOpen(false)}>
        <form onSubmit={handleImportCsv} className="space-y-4">
          <div>
            <label htmlFor="import-table-name" className="block text-sm font-medium mb-1">
              Table Name
            </label>
            <input
              id="import-table-name"
              type="text"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
              placeholder="e.g. Cafe Inventory"
              required
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="import-csv-file" className="block text-sm font-medium mb-1">
              Upload CSV File or Paste Data
            </label>
            <input
              id="import-csv-file"
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (!importName) {
                  setImportName(file.name.replace(/\.[^.]+$/, ''));
                }
                file.text().then((text) => setImportCsvText(text));
              }}
              className="block w-full text-xs text-[var(--ms-fg-muted)] mb-2"
            />
            <textarea
              rows={6}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              aria-label="CSV contents"
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-xs font-mono text-[var(--ms-fg)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Import Table
            </button>
          </div>
        </form>
      </Modal>

      {/* New Form Modal */}
      <Modal open={newFormOpen} title="Create Form" onClose={() => setNewFormOpen(false)}>
        <form onSubmit={handleCreateForm} className="space-y-4">
          <div>
            <label htmlFor="new-form-name" className="block text-sm font-medium mb-1">
              Form Name
            </label>
            <input
              id="new-form-name"
              type="text"
              value={newFormName}
              onChange={(e) => setNewFormName(e.target.value)}
              placeholder="e.g. New Entry Form"
              required
              autoFocus
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="new-form-table" className="block text-sm font-medium mb-1">
              Target Table
            </label>
            <select
              id="new-form-table"
              value={newFormTableOid}
              onChange={(e) => setNewFormTableOid(Number(e.target.value))}
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            >
              {tables.map((t) => (
                <option key={t.oid} value={t.oid}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewFormOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
            >
              Create Form
            </button>
          </div>
        </form>
      </Modal>

      {/* Find a Record Modal */}
      {findRecordTable && (
        <RecordSelectorModal
          open={true}
          databaseId={databaseId}
          tableOid={findRecordTable.oid}
          tableName={findRecordTable.name}
          allowClear={false}
          onClose={() => setFindRecordTable(null)}
          onSelect={(val) => {
            if (val !== null) {
              navigate(
                `/db/${databaseId}/schemas/${schemaOid}/tables/${findRecordTable.oid}/records/${val}`,
              );
            }
          }}
        />
      )}
    </div>
  );
};
