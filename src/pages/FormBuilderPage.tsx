import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  ExternalLink,
  Globe,
  Link2,
  Plus,
  Save,
  Table2,
  Trash2,
} from 'lucide-react';
import { api } from '../api/rpcClient';
import type { FkInteractionRule, FormDef, FormFieldDef, TableInfo } from '../types/mathesar';

interface FormBuilderPageProps {
  databaseId: number;
  schemaOid: number;
  formId: number;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const FormBuilderPage: React.FC<FormBuilderPageProps> = ({
  databaseId,
  schemaOid,
  formId,
  navigate,
  onToast,
}) => {
  const [form, setForm] = useState<FormDef | null>(null);
  const [baseTable, setBaseTable] = useState<TableInfo | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.forms
      .getById(databaseId, formId)
      .then(async (f) => {
        const t = await api.tables.get(databaseId, f.baseTableOid);
        if (!active) return;
        setForm(f);
        setBaseTable(t);
        setSelectedFieldKey(f.fields[0]?.key ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [databaseId, formId]);

  if (loading || !form || !baseTable) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading Form Builder...</div>;
  }

  const selectedField = form.fields.find((f) => f.key === selectedFieldKey) ?? null;

  const updateField = (key: string, patch: Partial<FormFieldDef>) => {
    setForm((prev) =>
      prev
        ? {
            ...prev,
            fields: prev.fields.map((f) => (f.key === key ? { ...f, ...patch } : f)),
          }
        : null,
    );
  };

  const removeField = (key: string) => {
    setForm((prev) =>
      prev ? { ...prev, fields: prev.fields.filter((f) => f.key !== key) } : null,
    );
    if (selectedFieldKey === key) setSelectedFieldKey(null);
  };

  const availableUnusedColumns = baseTable.columns.filter(
    (c) => !c.primaryKey && !form.fields.some((f) => f.columnId === c.id),
  );

  const handleSave = async () => {
    const saved = await api.forms.patch(form);
    setForm(saved);
    onToast(`Saved form "${saved.name}"`);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Top Toolbar */}
      <div className="shrink-0 border-b border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[var(--ms-accent-form)] text-white flex items-center justify-center">
            <ClipboardList className="w-4 h-4" />
          </div>
          <h1 className="text-lg font-semibold text-[var(--ms-fg)] m-0">{form.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ms-primary)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={async () => {
              const updated = await api.forms.patch({
                ...form,
                publishPublic: !form.publishPublic,
              });
              setForm(updated);
              onToast(
                updated.publishPublic ? 'Form is now shared via link' : 'Public link disabled',
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-3 py-1.5 text-xs font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{form.publishPublic ? 'Shared via link' : 'Private'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(`/forms/${form.token}`)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2f9e8f] bg-[#e9f7f5] dark:bg-[#193c37] px-3 py-1.5 text-xs font-medium text-[#1b6b61] dark:text-[#7ee0d2] hover:brightness-95 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Public Form
          </button>
        </div>
      </div>

      {/* Main Split: Form Canvas + Field Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 bg-[var(--ms-bg-base)]">
          <div className="max-w-2xl mx-auto rounded-xl border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-7 space-y-6 shadow-xs">
            <div className="space-y-2">
              <input
                type="text"
                value={form.name}
                aria-label="Form title"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full text-2xl font-semibold text-[var(--ms-fg)] bg-transparent border-b border-transparent hover:border-[var(--ms-border)] focus:border-[#3c83c5] focus:outline-none pb-1"
              />
              <textarea
                rows={2}
                value={form.description ?? ''}
                aria-label="Form description"
                placeholder="Add a short description for respondents..."
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full text-sm text-[var(--ms-fg-muted)] bg-transparent border border-transparent hover:border-[var(--ms-border)] focus:border-[#3c83c5] rounded p-1 focus:outline-none resize-none"
              />
            </div>

            <div className="space-y-4">
              {form.fields.map((field) => {
                const isSelected = selectedFieldKey === field.key;
                return (
                  <div
                    key={field.key}
                    onClick={() => setSelectedFieldKey(field.key)}
                    className={`rounded-lg border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#3c83c5] ring-2 ring-[#3c83c5]/20 bg-[#f6faff] dark:bg-[#1d2b3a]'
                        : 'border-[var(--ms-border)] hover:border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="font-medium text-sm text-[var(--ms-fg)]">
                        {field.isRequired && (
                          <span className="text-[var(--ms-danger)] mr-1">*</span>
                        )}
                        {field.label}
                      </div>
                      <div className="flex items-center gap-2">
                        {field.kind === 'foreign_key' && (
                          <span className="rounded bg-[var(--ms-bg-header)] border border-[var(--ms-border)] px-2 py-0.5 text-[11px] text-[var(--ms-fg-muted)]">
                            {field.fkInteractionRule === 'must_pick'
                              ? 'Can only choose'
                              : field.fkInteractionRule === 'can_pick_or_create'
                                ? 'Can choose or create'
                                : 'Must create new'}
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove ${field.label} field`}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeField(field.key);
                          }}
                          className="rounded p-1 text-[var(--ms-fg-subtle)] hover:text-[var(--ms-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {field.help && (
                      <div className="text-xs text-[var(--ms-fg-muted)] mb-2">{field.help}</div>
                    )}
                    <div className="h-9 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)]/60 px-3 flex items-center text-xs text-[var(--ms-fg-subtle)]">
                      {field.kind === 'foreign_key'
                        ? 'Select a linked record...'
                        : 'Respondent input field'}
                    </div>
                  </div>
                );
              })}
            </div>

            {availableUnusedColumns.length > 0 && (
              <div className="pt-2 border-t border-[var(--ms-border)] flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--ms-fg-muted)]">Add column field:</span>
                {availableUnusedColumns.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        fields: [
                          ...form.fields,
                          {
                            key: c.name.toLowerCase().replace(/\s+/g, '_'),
                            columnId: c.id,
                            label: c.name,
                            help: '',
                            isRequired: !c.nullable,
                            kind: 'scalar_column',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-header)] px-2.5 py-1 text-xs hover:bg-[var(--ms-bg-subtle)] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector */}
        <aside className="hidden md:flex w-80 shrink-0 border-l border-[var(--ms-border)] bg-[var(--ms-bg-surface)] flex-col overflow-y-auto p-4 space-y-5 text-sm">
          <div className="text-xs font-semibold text-[var(--ms-fg-muted)]">
            Form &gt; {selectedField ? selectedField.key : 'Settings'}
          </div>

          {selectedField ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                  Field Properties
                </h3>
                <div>
                  <label htmlFor="fb-label" className="block text-xs font-medium mb-1">
                    Label
                  </label>
                  <input
                    id="fb-label"
                    type="text"
                    value={selectedField.label}
                    onChange={(e) => updateField(selectedField.key, { label: e.target.value })}
                    className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="fb-help" className="block text-xs font-medium mb-1">
                    Help Text
                  </label>
                  <input
                    id="fb-help"
                    type="text"
                    value={selectedField.help}
                    onChange={(e) => updateField(selectedField.key, { help: e.target.value })}
                    className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--ms-fg-muted)]">
                  <span>Column:</span>
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--ms-border)] px-1.5 py-0.5 bg-[var(--ms-bg-base)]">
                    <Table2 className="w-3 h-3 text-[var(--ms-accent-table)]" />
                    {baseTable.name}
                  </span>
                  <span>.</span>
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--ms-border)] px-1.5 py-0.5 bg-[var(--ms-bg-base)]">
                    {selectedField.kind === 'foreign_key' && (
                      <Link2 className="w-3 h-3 text-[#b65a9a]" />
                    )}
                    {selectedField.key}
                  </span>
                </div>
              </div>

              <hr className="border-[var(--ms-border)]" />

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ms-fg-muted)] m-0">
                  Rules
                </h3>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedField.isRequired}
                    onChange={(e) =>
                      updateField(selectedField.key, { isRequired: e.target.checked })
                    }
                  />
                  <span>Mark field as required</span>
                </label>

                {selectedField.kind === 'foreign_key' && (
                  <div>
                    <label htmlFor="fb-fk-rule" className="block text-xs font-medium mb-1">
                      Linked Record Behavior
                    </label>
                    <select
                      id="fb-fk-rule"
                      value={selectedField.fkInteractionRule ?? 'must_pick'}
                      onChange={(e) =>
                        updateField(selectedField.key, {
                          fkInteractionRule: e.target.value as FkInteractionRule,
                        })
                      }
                      className="w-full rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-2.5 py-1.5 text-xs"
                    >
                      <option value="must_pick">Can only choose existing record</option>
                      <option value="can_pick_or_create">Can choose or create new</option>
                      <option value="must_create">Must create new</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--ms-fg-muted)]">
              Click a field in the form editor to configure its label, help text, and validation
              rules.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
};
