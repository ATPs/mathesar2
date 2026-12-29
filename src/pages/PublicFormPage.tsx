import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ClipboardList } from 'lucide-react';
import { api } from '../api/rpcClient';
import type { CellValue, FormDef } from '../types/mathesar';

interface PublicFormPageProps {
  formToken: string;
  navigate: (path: string) => void;
  onToast: (msg: string) => void;
}

export const PublicFormPage: React.FC<PublicFormPageProps> = ({
  formToken,
  navigate,
  onToast,
}) => {
  const [form, setForm] = useState<FormDef | null>(null);
  const [fkOptions, setFkOptions] = useState<Record<string, { key: CellValue; label: string }[]>>(
    {},
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.forms
      .getByToken(formToken)
      .then(async (f) => {
        const optEntries = await Promise.all(
          f.fields
            .filter((fld) => fld.kind === 'foreign_key' && fld.relatedTableOid)
            .map(async (fld) => {
              const res = await api.records.listSummaries(f.databaseId, fld.relatedTableOid!);
              return [fld.key, res.results] as const;
            }),
        );
        if (!active) return;
        setForm(f);
        setFkOptions(Object.fromEntries(optEntries));
      })
      .catch(() => {
        if (active) setForm(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.forms.submit(form.token, values);
      setSubmittedMsg(res.message);
      setValues({});
      onToast('Form response recorded!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-[var(--ms-fg-muted)]">Loading form...</div>;
  }

  if (!form) {
    return (
      <div className="p-8 text-center space-y-3">
        <h1 className="text-xl font-semibold">Form not found</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-md bg-[var(--ms-primary)] px-4 py-2 text-sm text-white cursor-pointer"
        >
          Go to Mathesar Home
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 bg-[var(--ms-bg-base)]">
      <div className="max-w-xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() =>
            navigate(`/db/${form.databaseId}/schemas/${form.schemaOid}/forms/${form.id}`)
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ms-fg-muted)] hover:text-[var(--ms-fg)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Form Builder
        </button>

        <div className="rounded-xl border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] p-7 shadow-xs">
          {submittedMsg ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-[var(--ms-primary)] mx-auto" />
              <h2 className="text-xl font-semibold text-[var(--ms-fg)] m-0">Response Recorded</h2>
              <p className="text-sm text-[var(--ms-fg-muted)] m-0">{submittedMsg}</p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedMsg(null)}
                  className="rounded-md border border-[var(--ms-border-strong)] px-4 py-2 text-sm font-medium hover:bg-[var(--ms-bg-hover)] cursor-pointer"
                >
                  Submit Another Response
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/db/${form.databaseId}/schemas/${form.schemaOid}/tables/${form.baseTableOid}`,
                    )
                  }
                  className="rounded-md bg-[var(--ms-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
                >
                  View Table Records
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="border-b border-[var(--ms-border)] pb-4">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ms-accent-form)] mb-1">
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Mathesar Form</span>
                </div>
                <h1 className="text-2xl font-semibold text-[var(--ms-fg)] m-0">{form.name}</h1>
                {form.description && (
                  <p className="text-sm text-[var(--ms-fg-muted)] mt-1.5 mb-0">
                    {form.description}
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {error}
                </div>
              )}

              {form.fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <label
                    htmlFor={`pub-field-${field.key}`}
                    className="block text-sm font-medium text-[var(--ms-fg)]"
                  >
                    {field.isRequired && <span className="text-[var(--ms-danger)] mr-1">*</span>}
                    {field.label}
                  </label>
                  {field.help && (
                    <div className="text-xs text-[var(--ms-fg-muted)]">{field.help}</div>
                  )}

                  {field.kind === 'foreign_key' ? (
                    <select
                      id={`pub-field-${field.key}`}
                      required={field.isRequired}
                      value={values[field.key] ?? ''}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#2f9e8f]"
                    >
                      <option value="">Select {field.label}...</option>
                      {(fkOptions[field.key] ?? []).map((opt) => (
                        <option key={String(opt.key)} value={String(opt.key)}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`pub-field-${field.key}`}
                      type="text"
                      required={field.isRequired}
                      value={values[field.key] ?? ''}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#2f9e8f]"
                    />
                  )}
                </div>
              ))}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[var(--ms-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--ms-primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : form.submitButtonLabel || 'Submit'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
