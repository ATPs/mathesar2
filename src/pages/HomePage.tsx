import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Database,
  ExternalLink,
  Heart,
  Mail,
  MessageCircle,
  Plus,
  Search,
} from 'lucide-react';
import { api } from '../api/rpcClient';
import { Modal } from '../components/Modal';
import type { DatabaseInfo } from '../types/mathesar';

interface HomePageProps {
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ navigate, onToast }) => {
  const [databases, setDatabases] = useState<DatabaseInfo[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [dbName, setDbName] = useState('');
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDatabases = async () => {
    setLoading(true);
    try {
      const list = await api.databases.list();
      setDatabases(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDatabases();
  }, []);

  const filtered = databases.filter((db) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      db.name.toLowerCase().includes(q) ||
      (db.nickname ?? '').toLowerCase().includes(q) ||
      db.host.toLowerCase().includes(q)
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbName.trim()) {
      setError('Database name is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.databases.create({
        database: dbName.trim(),
        nickname: nickname.trim() || null,
      });
      setDatabases((prev) => [...prev, created]);
      setCreateOpen(false);
      setDbName('');
      setNickname('');
      onToast(`Created database "${created.nickname || created.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create database');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <section className="ms-banner-home px-6 py-8">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-2xl font-semibold text-[var(--ms-fg)] m-0">
            Welcome to Mathesar!
          </h1>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Databases</h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Database</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ms-fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Databases"
              aria-label="Search Databases"
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] pl-9 pr-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#8e5cb5]"
            />
          </div>

          {loading ? (
            <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-6 text-sm text-[var(--ms-fg-muted)]">
              Loading databases...
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-6 text-sm text-[var(--ms-fg-muted)]">
              No databases match your search.
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((db) => (
                <a
                  key={db.id}
                  href={`/db/${db.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/db/${db.id}`);
                  }}
                  className="flex items-center gap-4 rounded-lg border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-5 py-4 hover:border-[var(--ms-border-strong)] hover:shadow-xs transition-all"
                >
                  <div className="w-10 h-10 rounded-full bg-[#e4d5f0] dark:bg-[#3f2c52] flex items-center justify-center shrink-0">
                    <Database className="w-5 h-5 text-[var(--ms-accent-database)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-medium text-[var(--ms-fg)] truncate">
                      {db.nickname ? (
                        <>
                          {db.nickname}{' '}
                          <span className="text-sm font-normal text-[var(--ms-fg-muted)]">
                            ({db.name})
                          </span>
                        </>
                      ) : (
                        db.name
                      )}
                    </div>
                    <div className="text-xs text-[var(--ms-fg-subtle)] mt-0.5">
                      {db.host}:{db.port} · {db.schemaCount ?? 0} schema
                      {db.schemaCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Resources</h2>
          <div className="space-y-5 text-sm">
            <div>
              <a
                href="https://docs.mathesar.org"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 font-medium text-[var(--ms-fg)] hover:underline"
              >
                <span className="w-6 h-6 rounded-full bg-[var(--ms-bg-subtle)] inline-flex items-center justify-center">
                  <BookOpen className="w-3.5 h-3.5" />
                </span>
                Documentation
                <ExternalLink className="w-3 h-3 text-[var(--ms-fg-subtle)]" />
              </a>
              <p className="text-xs text-[var(--ms-fg-muted)] mt-1 leading-relaxed m-0">
                Explore all the features Mathesar has to offer in our User Guide.
              </p>
            </div>

            <div>
              <a
                href="https://mathesar.org/community"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 font-medium text-[var(--ms-fg)] hover:underline"
              >
                <span className="w-6 h-6 rounded-full bg-[var(--ms-bg-subtle)] inline-flex items-center justify-center">
                  <MessageCircle className="w-3.5 h-3.5" />
                </span>
                Connect with Us
                <ExternalLink className="w-3 h-3 text-[var(--ms-fg-subtle)]" />
              </a>
              <p className="text-xs text-[var(--ms-fg-muted)] mt-1 leading-relaxed m-0">
                Share ideas, get help, and contribute to discussions with the community.
              </p>
            </div>

            <div>
              <a
                href="https://mathesar.org/mailing-list"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 font-medium text-[var(--ms-fg)] hover:underline"
              >
                <span className="w-6 h-6 rounded-full bg-[var(--ms-bg-subtle)] inline-flex items-center justify-center">
                  <Mail className="w-3.5 h-3.5" />
                </span>
                Stay Informed
                <ExternalLink className="w-3 h-3 text-[var(--ms-fg-subtle)]" />
              </a>
              <p className="text-xs text-[var(--ms-fg-muted)] mt-1 leading-relaxed m-0">
                Keep up to date with releases and news from the Mathesar Foundation.
              </p>
            </div>

            <div>
              <a
                href="https://mathesar.org/donate"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 font-medium text-[var(--ms-fg)] hover:underline"
              >
                <span className="w-6 h-6 rounded-full bg-[#f8e1df] dark:bg-[#492522] inline-flex items-center justify-center">
                  <Heart className="w-3.5 h-3.5 text-[#cf563c]" />
                </span>
                Support Our Mission
                <ExternalLink className="w-3 h-3 text-[var(--ms-fg-subtle)]" />
              </a>
              <p className="text-xs text-[var(--ms-fg-muted)] mt-1 leading-relaxed m-0">
                Help build and maintain Mathesar, an open-source 501(c)(3) nonprofit project.
              </p>
            </div>
          </div>
        </aside>
      </main>

      <Modal open={createOpen} title="Create New Database" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="new-db-name" className="block text-sm font-medium text-[var(--ms-fg)] mb-1">
              Database Name <span className="text-[var(--ms-danger)]">*</span>
            </label>
            <input
              id="new-db-name"
              type="text"
              value={dbName}
              onChange={(e) => setDbName(e.target.value)}
              placeholder="e.g. inventory_db"
              required
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div>
            <label htmlFor="new-db-nick" className="block text-sm font-medium text-[var(--ms-fg)] mb-1">
              Nickname (optional)
            </label>
            <input
              id="new-db-nick"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Store Inventory"
              className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[var(--ms-primary)] px-4 py-1.5 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Database'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
