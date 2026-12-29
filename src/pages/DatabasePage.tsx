import React, { useCallback, useEffect, useState } from 'react';
import { Database, GitFork, Plus, Search, Table2, Trash2 } from 'lucide-react';
import { api } from '../api/rpcClient';
import { Modal } from '../components/Modal';
import type { DatabaseInfo, SchemaInfo } from '../types/mathesar';

interface DatabasePageProps {
  databaseId: number;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const DatabasePage: React.FC<DatabasePageProps> = ({ databaseId, navigate, onToast }) => {
  const [database, setDatabase] = useState<DatabaseInfo | null>(null);
  const [schemas, setSchemas] = useState<SchemaInfo[]>([]);
  const [activeTab, setActiveTab] = useState<'schemas' | 'settings'>('schemas');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [schemaName, setSchemaName] = useState('');
  const [schemaDesc, setSchemaDesc] = useState('');
  const [editNickname, setEditNickname] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dbs, sch] = await Promise.all([
        api.databases.list(),
        api.schemas.list(databaseId),
      ]);
      const found = dbs.find((d) => d.id === databaseId) ?? null;
      setDatabase(found);
      setEditNickname(found?.nickname ?? '');
      setSchemas(sch);
    } finally {
      setLoading(false);
    }
  }, [databaseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSchemas = schemas.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const handleCreateSchema = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemaName.trim()) return;
    try {
      const created = await api.schemas.add(databaseId, schemaName.trim(), schemaDesc.trim());
      setSchemas((prev) => [...prev, created]);
      setCreateOpen(false);
      setSchemaName('');
      setSchemaDesc('');
      onToast(`Created schema "${created.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create schema');
    }
  };

  const handleDeleteSchema = async (schema: SchemaInfo) => {
    await api.schemas.delete(databaseId, schema.oid);
    setSchemas((prev) => prev.filter((s) => s.oid !== schema.oid));
    onToast(`Deleted schema "${schema.name}"`);
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!database) return;
    const updated = await api.databases.patch(database.id, { nickname: editNickname || null });
    setDatabase(updated);
    onToast('Database settings saved');
  };

  const handleDisconnect = async () => {
    if (!database) return;
    await api.databases.disconnect(database.id);
    onToast(`Disconnected "${database.nickname || database.name}"`);
    navigate('/');
  };

  if (loading) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading database...</div>;
  }

  if (!database) {
    return (
      <div className="p-8 space-y-3">
        <h1 className="text-xl font-semibold">Database not found</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-md bg-[var(--ms-primary)] px-3.5 py-2 text-sm text-white cursor-pointer"
        >
          Back to Databases
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <section className="ms-banner-database px-6 py-7">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ms-accent-database)] mb-1">
              <Database className="w-4 h-4" />
              <span>Database</span>
            </div>
            <h1 className="text-2xl font-semibold text-[var(--ms-fg)] m-0">
              {database.nickname || database.name}
            </h1>
            <div className="text-xs text-[var(--ms-fg-muted)] mt-1.5 flex items-center gap-2">
              <span>Database:</span>
              <code className="rounded bg-[var(--ms-bg-surface)] px-1.5 py-0.5 border border-[var(--ms-border)] font-mono text-[var(--ms-fg)]">
                {database.name} @ {database.host}:{database.port}
              </code>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-6 py-6 space-y-5">
        <div className="border-b border-[var(--ms-border)] flex items-center gap-6" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schemas'}
            onClick={() => setActiveTab('schemas')}
            className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'schemas'
                ? 'border-[var(--ms-accent-database)] text-[var(--ms-fg)]'
                : 'border-transparent text-[var(--ms-fg-muted)] hover:text-[var(--ms-fg)]'
            }`}
          >
            Schemas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            onClick={() => setActiveTab('settings')}
            className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'settings'
                ? 'border-[var(--ms-accent-database)] text-[var(--ms-fg)]'
                : 'border-transparent text-[var(--ms-fg-muted)] hover:text-[var(--ms-fg)]'
            }`}
          >
            Database Settings
          </button>
        </div>

        {activeTab === 'schemas' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[var(--ms-fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Schemas"
                  aria-label="Search Schemas"
                  className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] pl-9 pr-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#8e5cb5]"
                />
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Schema</span>
              </button>
            </div>

            <div className="space-y-3">
              {filteredSchemas.map((schema) => (
                <div
                  key={schema.oid}
                  className="flex items-center justify-between gap-4 rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-5 py-4 hover:border-[var(--ms-border-strong)] transition-colors"
                >
                  <a
                    href={`/db/${databaseId}/schemas/${schema.oid}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/db/${databaseId}/schemas/${schema.oid}`);
                    }}
                    className="flex items-start gap-3.5 min-w-0 flex-1"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#e66c55] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <GitFork className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-medium text-[var(--ms-fg)] truncate">
                        {schema.name}
                      </div>
                      {schema.description && (
                        <div className="text-xs text-[var(--ms-fg-muted)] mt-0.5 truncate">
                          {schema.description}
                        </div>
                      )}
                    </div>
                  </a>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ms-fg-muted)]">
                      <Table2 className="w-3.5 h-3.5" />
                      {schema.tableCount} {schema.tableCount === 1 ? 'table' : 'tables'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSchema(schema)}
                      aria-label={`Delete schema ${schema.name}`}
                      className="rounded p-1.5 text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-xl space-y-6">
            <form
              onSubmit={handleSaveNickname}
              className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-5 space-y-4"
            >
              <h3 className="text-base font-semibold m-0">Connection Details</h3>
              <div>
                <label htmlFor="db-nickname-input" className="block text-sm font-medium mb-1">
                  Display Nickname
                </label>
                <input
                  id="db-nickname-input"
                  type="text"
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  placeholder={database.name}
                  className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
              >
                Save Changes
              </button>
            </form>

            <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-[var(--ms-bg-surface)] p-5 space-y-3">
              <h3 className="text-base font-semibold text-[var(--ms-danger)] m-0">
                Disconnect Database
              </h3>
              <p className="text-xs text-[var(--ms-fg-muted)] m-0">
                Removes this database and its schemas from the active Mathesar workspace.
              </p>
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-md bg-[var(--ms-danger)] px-3.5 py-1.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
              >
                Disconnect Database
              </button>
            </div>
          </div>
        )}
      </main>

      <Modal open={createOpen} title="Create Schema" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateSchema} className="space-y-4">
          <div>
            <label htmlFor="schema-name-input" className="block text-sm font-medium mb-1">
              Name <span className="text-[var(--ms-danger)]">*</span>
            </label>
            <input
              id="schema-name-input"
              type="text"
              value={schemaName}
              onChange={(e) => setSchemaName(e.target.value)}
              placeholder="e.g. Sales & Orders"
              required
              autoFocus
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="schema-desc-input" className="block text-sm font-medium mb-1">
              Description
            </label>
            <textarea
              id="schema-desc-input"
              rows={2}
              value={schemaDesc}
              onChange={(e) => setSchemaDesc(e.target.value)}
              placeholder="Optional description of tables in this schema"
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
            >
              Create Schema
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
