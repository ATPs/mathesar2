import React, { useState } from 'react';
import {
  ChevronRight,
  ClipboardList,
  Compass,
  Database,
  FileText,
  GitFork,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  Table2,
} from 'lucide-react';
import { Modal } from './Modal';

export interface BreadcrumbItem {
  label: string;
  href: string;
  kind: 'database' | 'schema' | 'table' | 'record' | 'exploration' | 'form';
}

interface AppHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  navigate: (path: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onToast: (msg: string) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  breadcrumbs,
  navigate,
  darkMode,
  onToggleDarkMode,
  onToast,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');

  const renderCrumbIcon = (kind: BreadcrumbItem['kind']) => {
    switch (kind) {
      case 'database':
        return <Database className="w-3.5 h-3.5 text-[var(--ms-accent-database)] shrink-0" />;
      case 'schema':
        return <GitFork className="w-3.5 h-3.5 text-[var(--ms-accent-schema)] shrink-0" />;
      case 'table':
        return <Table2 className="w-3.5 h-3.5 text-[var(--ms-accent-table)] shrink-0" />;
      case 'exploration':
        return <Compass className="w-3.5 h-3.5 text-[var(--ms-accent-exploration)] shrink-0" />;
      case 'form':
        return <ClipboardList className="w-3.5 h-3.5 text-[var(--ms-accent-form)] shrink-0" />;
      case 'record':
        return <FileText className="w-3.5 h-3.5 text-[#9a4aa8] shrink-0" />;
    }
  };

  return (
    <header className="h-12 shrink-0 border-b border-[var(--ms-border)] bg-[var(--ms-bg-surface)] px-3.5 flex items-center justify-between gap-3 z-20">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="flex items-center gap-2 text-[var(--ms-fg)] font-bold text-base tracking-tight hover:opacity-80 shrink-0 pr-1"
        >
          <img src="/mathesar-icon.svg" alt="" className="w-5 h-5" />
          <span>Mathesar</span>
        </a>

        <ChevronRight className="w-4 h-4 text-[var(--ms-fg-subtle)] shrink-0" aria-hidden="true" />

        {breadcrumbs.map((crumb, idx) => (
          <React.Fragment key={`${crumb.href}-${idx}`}>
            <a
              href={crumb.href}
              onClick={(e) => {
                e.preventDefault();
                navigate(crumb.href);
              }}
              className="flex items-center gap-1.5 px-1.5 py-1 rounded text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] whitespace-nowrap"
            >
              {renderCrumbIcon(crumb.kind)}
              <span className="max-w-[180px] truncate">{crumb.label}</span>
            </a>
            {idx < breadcrumbs.length - 1 && (
              <ChevronRight
                className="w-4 h-4 text-[var(--ms-fg-subtle)] shrink-0"
                aria-hidden="true"
              />
            )}
          </React.Fragment>
        ))}
      </nav>

      <div className="flex items-center gap-2 shrink-0 relative">
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm font-medium text-[#b5483a] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Feedback</span>
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label="User settings menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ms-border)] bg-[var(--ms-bg-header)] px-2.5 py-1.5 text-sm text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-52 rounded-md border border-[var(--ms-border)] bg-[var(--ms-bg-surface)] shadow-lg py-1.5 z-40">
                <div className="px-3 py-1.5 border-b border-[var(--ms-border)]">
                  <div className="text-xs font-semibold text-[var(--ms-fg)]">Admin</div>
                  <div className="text-[11px] text-[var(--ms-fg-subtle)]">
                    In-memory workspace
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleDarkMode();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer text-left"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal open={feedbackOpen} title="Send Feedback" onClose={() => setFeedbackOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!feedbackText.trim()) return;
            setFeedbackText('');
            setFeedbackOpen(false);
            onToast('Thank you for your feedback!');
          }}
        >
          <p className="text-sm text-[var(--ms-fg-muted)] m-0">
            Share notes, bug reports, or ideas about your Mathesar workspace experience.
          </p>
          <textarea
            rows={4}
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Tell us what works well or what could be improved..."
            aria-label="Feedback message"
            required
            className="w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-surface)] px-3 py-2 text-sm text-[var(--ms-fg)] focus:outline-none focus:ring-2 focus:ring-[#5380b6]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFeedbackOpen(false)}
              className="rounded-md border border-[var(--ms-border-strong)] px-3.5 py-1.5 text-sm font-medium text-[var(--ms-fg)] hover:bg-[var(--ms-bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--ms-primary)] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[var(--ms-primary-hover)] cursor-pointer"
            >
              Submit Feedback
            </button>
          </div>
        </form>
      </Modal>
    </header>
  );
};
