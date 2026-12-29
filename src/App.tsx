import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/rpcClient';
import { AppHeader, type BreadcrumbItem } from './components/AppHeader';
import { DatabasePage } from './pages/DatabasePage';
import { ExplorationPage } from './pages/ExplorationPage';
import { FormBuilderPage } from './pages/FormBuilderPage';
import { HomePage } from './pages/HomePage';
import { PublicFormPage } from './pages/PublicFormPage';
import { RecordPage } from './pages/RecordPage';
import { SchemaPage } from './pages/SchemaPage';
import { TablePage } from './pages/TablePage';

type ParsedRoute =
  | { page: 'home' }
  | { page: 'database'; databaseId: number }
  | { page: 'schema'; databaseId: number; schemaOid: number }
  | { page: 'table'; databaseId: number; schemaOid: number; tableOid: number }
  | { page: 'record'; databaseId: number; schemaOid: number; tableOid: number; recordId: string }
  | {
      page: 'exploration';
      databaseId: number;
      schemaOid: number;
      explorationId: number | 'new';
    }
  | { page: 'form-builder'; databaseId: number; schemaOid: number; formId: number }
  | { page: 'public-form'; token: string };

function parsePath(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  let m: RegExpMatchArray | null;

  if ((m = clean.match(/^\/forms\/([^/]+)$/))) {
    return { page: 'public-form', token: decodeURIComponent(m[1]) };
  }
  if ((m = clean.match(/^\/db\/(\d+)\/schemas\/(\d+)\/tables\/(\d+)\/records\/([^/]+)$/))) {
    return {
      page: 'record',
      databaseId: Number(m[1]),
      schemaOid: Number(m[2]),
      tableOid: Number(m[3]),
      recordId: decodeURIComponent(m[4]),
    };
  }
  if ((m = clean.match(/^\/db\/(\d+)\/schemas\/(\d+)\/tables\/(\d+)$/))) {
    return {
      page: 'table',
      databaseId: Number(m[1]),
      schemaOid: Number(m[2]),
      tableOid: Number(m[3]),
    };
  }
  if ((m = clean.match(/^\/db\/(\d+)\/schemas\/(\d+)\/explorations\/(new|\d+)$/))) {
    return {
      page: 'exploration',
      databaseId: Number(m[1]),
      schemaOid: Number(m[2]),
      explorationId: m[3] === 'new' ? 'new' : Number(m[3]),
    };
  }
  if ((m = clean.match(/^\/db\/(\d+)\/schemas\/(\d+)\/forms\/(\d+)$/))) {
    return {
      page: 'form-builder',
      databaseId: Number(m[1]),
      schemaOid: Number(m[2]),
      formId: Number(m[3]),
    };
  }
  if ((m = clean.match(/^\/db\/(\d+)\/schemas\/(\d+)$/))) {
    return { page: 'schema', databaseId: Number(m[1]), schemaOid: Number(m[2]) };
  }
  if ((m = clean.match(/^\/db\/(\d+)$/))) {
    return { page: 'database', databaseId: Number(m[1]) };
  }
  return { page: 'home' };
}

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [breadcrumbVersion, setBreadcrumbVersion] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('mathesar-theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('mathesar-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    if (path !== window.location.pathname) {
      window.history.pushState({}, '', path);
      setPathname(path);
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const route = parsePath(pathname);

  // Dynamically resolve breadcrumbs for the active route
  useEffect(() => {
    let active = true;
    const resolveCrumbs = async () => {
      if (route.page === 'home' || route.page === 'public-form') {
        if (active) setBreadcrumbs([]);
        return;
      }
      const crumbs: BreadcrumbItem[] = [];
      const dbs = await api.databases.list();
      const db = dbs.find((d) => d.id === route.databaseId);
      if (db) {
        crumbs.push({
          label: db.nickname || db.name,
          href: `/db/${db.id}`,
          kind: 'database',
        });
      }

      if ('schemaOid' in route) {
        const schemas = await api.schemas.list(route.databaseId);
        const schema = schemas.find((s) => s.oid === route.schemaOid);
        if (schema) {
          crumbs.push({
            label: schema.name,
            href: `/db/${route.databaseId}/schemas/${schema.oid}`,
            kind: 'schema',
          });
        }
      }

      if (route.page === 'table' || route.page === 'record') {
        try {
          const table = await api.tables.get(route.databaseId, route.tableOid);
          crumbs.push({
            label: table.name,
            href: `/db/${route.databaseId}/schemas/${route.schemaOid}/tables/${table.oid}`,
            kind: 'table',
          });
          if (route.page === 'record') {
            const rec = await api.records.get(route.databaseId, route.tableOid, route.recordId);
            crumbs.push({
              label: rec.summary,
              href: `/db/${route.databaseId}/schemas/${route.schemaOid}/tables/${table.oid}/records/${route.recordId}`,
              kind: 'record',
            });
          }
        } catch {
          // Ignore missing table/record for breadcrumb
        }
      } else if (route.page === 'exploration') {
        if (route.explorationId === 'new') {
          crumbs.push({
            label: 'New Exploration',
            href: pathname,
            kind: 'exploration',
          });
        } else {
          try {
            const exp = await api.explorations.get(route.databaseId, route.explorationId);
            crumbs.push({
              label: exp.name,
              href: pathname,
              kind: 'exploration',
            });
          } catch {
            // ignore
          }
        }
      } else if (route.page === 'form-builder') {
        try {
          const f = await api.forms.getById(route.databaseId, route.formId);
          crumbs.push({
            label: f.name,
            href: pathname,
            kind: 'form',
          });
        } catch {
          // ignore
        }
      }

      if (active) setBreadcrumbs(crumbs);
    };

    void resolveCrumbs();
    return () => {
      active = false;
    };
  }, [pathname, breadcrumbVersion]);

  const refreshBreadcrumbs = useCallback(() => {
    setBreadcrumbVersion((v) => v + 1);
  }, []);

  return (
    <div className="h-full flex flex-col bg-[var(--ms-bg-base)] text-[var(--ms-fg)]">
      <AppHeader
        breadcrumbs={breadcrumbs}
        navigate={navigate}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onToast={showToast}
      />

      {route.page === 'home' && <HomePage navigate={navigate} onToast={showToast} />}

      {route.page === 'database' && (
        <DatabasePage databaseId={route.databaseId} navigate={navigate} onToast={showToast} />
      )}

      {route.page === 'schema' && (
        <SchemaPage
          databaseId={route.databaseId}
          schemaOid={route.schemaOid}
          navigate={navigate}
          onToast={showToast}
          onSchemaUpdated={refreshBreadcrumbs}
        />
      )}

      {route.page === 'table' && (
        <TablePage
          databaseId={route.databaseId}
          schemaOid={route.schemaOid}
          tableOid={route.tableOid}
          navigate={navigate}
          onToast={showToast}
          onTableUpdated={refreshBreadcrumbs}
        />
      )}

      {route.page === 'record' && (
        <RecordPage
          databaseId={route.databaseId}
          schemaOid={route.schemaOid}
          tableOid={route.tableOid}
          recordId={route.recordId}
          navigate={navigate}
          onToast={showToast}
        />
      )}

      {route.page === 'exploration' && (
        <ExplorationPage
          databaseId={route.databaseId}
          schemaOid={route.schemaOid}
          explorationId={route.explorationId}
          navigate={navigate}
          onToast={showToast}
        />
      )}

      {route.page === 'form-builder' && (
        <FormBuilderPage
          databaseId={route.databaseId}
          schemaOid={route.schemaOid}
          formId={route.formId}
          navigate={navigate}
          onToast={showToast}
        />
      )}

      {route.page === 'public-form' && (
        <PublicFormPage formToken={route.token} navigate={navigate} onToast={showToast} />
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 rounded-md bg-[#262522] text-white px-4 py-2.5 text-sm shadow-lg border border-white/10"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
export default App;
