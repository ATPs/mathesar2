import type {
  CellValue,
  ColumnDataType,
  ColumnInfo,
  DatabaseInfo,
  ExplorationColumn,
  ExplorationDef,
  ExplorationRunResult,
  FilterRule,
  ForeignKeyConstraint,
  FormDef,
  JoinableLink,
  RecordDetailResponse,
  RecordRow,
  RecordsListResponse,
  RpcResponse,
  SchemaInfo,
  SortEntry,
  TableInfo,
} from '../types/mathesar';

let rpcIdCounter = 1;

export async function rpcCall<T>(
  method: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const id = rpcIdCounter++;
  const res = await fetch('/api/rpc/v0/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  const payload = (await res.json()) as RpcResponse<T>;
  if (payload.error) {
    throw new Error(payload.error.message || `RPC error (${payload.error.code})`);
  }
  return payload.result as T;
}

export const api = {
  databases: {
    list: () => rpcCall<DatabaseInfo[]>('databases.configured.list'),
    create: (params: { database: string; nickname?: string | null; host?: string; port?: number }) =>
      rpcCall<DatabaseInfo>('databases.setup.create_new', params),
    patch: (database_id: number, patch: { nickname?: string | null; name?: string }) =>
      rpcCall<DatabaseInfo>('databases.configured.patch', { database_id, patch }),
    disconnect: (database_id: number) =>
      rpcCall<{ disconnected: boolean }>('databases.configured.disconnect', { database_id }),
  },
  schemas: {
    list: (database_id: number) => rpcCall<SchemaInfo[]>('schemas.list', { database_id }),
    add: (database_id: number, name: string, description?: string) =>
      rpcCall<SchemaInfo>('schemas.add', { database_id, name, description }),
    patch: (database_id: number, schema_oid: number, patch: { name?: string; description?: string }) =>
      rpcCall<SchemaInfo>('schemas.patch', { database_id, schema_oid, patch }),
    delete: (database_id: number, schema_oid: number) =>
      rpcCall<null>('schemas.delete', { database_id, schema_oid }),
  },
  tables: {
    list: (database_id: number, schema_oid: number) =>
      rpcCall<TableInfo[]>('tables.list_with_metadata', { database_id, schema_oid }),
    get: (database_id: number, table_oid: number) =>
      rpcCall<TableInfo>('tables.get_with_metadata', { database_id, table_oid }),
    add: (params: {
      database_id: number;
      schema_oid: number;
      table_name?: string;
      comment?: string;
      columns?: { name: string; type: ColumnDataType }[];
    }) => rpcCall<TableInfo>('tables.add', params),
    patch: (
      database_id: number,
      table_oid: number,
      table_data_dict: { name?: string; description?: string | null },
      record_summary_template?: (string | number)[],
    ) =>
      rpcCall<TableInfo>('tables.patch', {
        database_id,
        table_oid,
        table_data_dict,
        record_summary_template,
      }),
    delete: (database_id: number, table_oid: number) =>
      rpcCall<null>('tables.delete', { database_id, table_oid }),
    listJoinable: (database_id: number, table_oid: number) =>
      rpcCall<JoinableLink[]>('tables.list_joinable', { database_id, table_oid }),
  },
  columns: {
    add: (params: {
      database_id: number;
      table_oid: number;
      name: string;
      type: ColumnDataType;
      nullable?: boolean;
      description?: string;
    }) => rpcCall<ColumnInfo>('columns.add', params),
    patch: (params: {
      database_id: number;
      table_oid: number;
      column_id: number;
      name?: string;
      type?: ColumnDataType;
      nullable?: boolean;
      description?: string | null;
    }) => rpcCall<ColumnInfo>('columns.patch', params),
    delete: (database_id: number, table_oid: number, column_id: number) =>
      rpcCall<null>('columns.delete', { database_id, table_oid, column_id }),
  },
  dataModeling: {
    listForeignKeys: (database_id: number, table_oid?: number) =>
      rpcCall<ForeignKeyConstraint[]>('data_modeling.list_foreign_keys', {
        database_id,
        table_oid,
      }),
    addForeignKey: (params: {
      database_id: number;
      referrer_table_oid: number;
      referent_table_oid: number;
      column_name: string;
    }) =>
      rpcCall<{ column: ColumnInfo; constraint: ForeignKeyConstraint }>(
        'data_modeling.add_foreign_key_column',
        params,
      ),
  },
  records: {
    list: (params: {
      database_id: number;
      table_oid: number;
      limit?: number;
      offset?: number;
      filters?: FilterRule[];
      filter_combination?: 'and' | 'or';
      order?: SortEntry[];
      group_by_column_id?: number | null;
      search?: string;
    }) => rpcCall<RecordsListResponse>('records.list', params),
    listSummaries: (database_id: number, table_oid: number, search?: string) =>
      rpcCall<{ count: number; results: { key: CellValue; label: string }[] }>(
        'records.list_summaries',
        { database_id, table_oid, search, limit: 100 },
      ),
    get: (database_id: number, table_oid: number, record_id: CellValue) =>
      rpcCall<RecordDetailResponse>('records.get', { database_id, table_oid, record_id }),
    add: (database_id: number, table_oid: number, record_def: Record<string, unknown>) =>
      rpcCall<RecordRow>('records.add', { database_id, table_oid, record_def }),
    patch: (
      database_id: number,
      table_oid: number,
      record_id: CellValue,
      record_def: Record<string, unknown>,
    ) => rpcCall<RecordRow>('records.patch', { database_id, table_oid, record_id, record_def }),
    delete: (database_id: number, table_oid: number, record_ids: CellValue[]) =>
      rpcCall<CellValue[]>('records.delete', { database_id, table_oid, record_ids }),
  },
  explorations: {
    list: (database_id: number, schema_oid: number) =>
      rpcCall<ExplorationDef[]>('explorations.list', { database_id, schema_oid }),
    get: (database_id: number, exploration_id: number) =>
      rpcCall<ExplorationDef>('explorations.get', { database_id, exploration_id }),
    save: (exploration: Omit<ExplorationDef, 'id'> & { id?: number }) =>
      rpcCall<ExplorationDef>('explorations.save', { exploration }),
    delete: (database_id: number, exploration_id: number) =>
      rpcCall<null>('explorations.delete', { database_id, exploration_id }),
    run: (params: {
      database_id: number;
      base_table_oid: number;
      columns: ExplorationColumn[];
      filters?: FilterRule[];
      sort?: { alias: string; direction: 'asc' | 'desc' }[];
      summarization?: ExplorationDef['summarization'];
    }) => rpcCall<ExplorationRunResult>('explorations.run', params),
  },
  forms: {
    list: (database_id: number, schema_oid: number) =>
      rpcCall<FormDef[]>('forms.list', { database_id, schema_oid }),
    getById: (database_id: number, form_id: number) =>
      rpcCall<FormDef>('forms.get', { database_id, form_id }),
    getByToken: (form_token: string) => rpcCall<FormDef>('forms.get', { form_token }),
    add: (params: {
      database_id: number;
      schema_oid: number;
      base_table_oid: number;
      name: string;
      description?: string;
    }) => rpcCall<FormDef>('forms.add', params),
    patch: (form: FormDef) => rpcCall<FormDef>('forms.patch', { form }),
    delete: (database_id: number, form_id: number) =>
      rpcCall<null>('forms.delete', { database_id, form_id }),
    submit: (form_token: string, values: Record<string, unknown>) =>
      rpcCall<{ record: RecordRow; message: string }>('forms.submit', { form_token, values }),
  },
  importCsv: async (params: {
    database_id: number;
    schema_oid: number;
    table_name?: string;
    csv_text: string;
  }): Promise<TableInfo> => {
    const res = await fetch('/api/import/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as { table?: TableInfo; error?: string };
    if (!res.ok || !data.table) {
      throw new Error(data.error || 'CSV import failed');
    }
    return data.table;
  },
};
