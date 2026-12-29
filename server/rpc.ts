import type { Request, Response } from 'express';
import Papa from 'papaparse';
import type {
  CellValue,
  ColumnDataType,
  ExplorationColumn,
  ExplorationDef,
  FilterRule,
  FormDef,
  RpcRequest,
  SortEntry,
} from '../src/types/mathesar';
import { MathesarEngine } from './engine';

export const engine = new MathesarEngine();

export function handleRpcCall(req: Request, res: Response): void {
  const body = req.body as RpcRequest;
  if (!body || typeof body.method !== 'string') {
    res.status(400).json({
      jsonrpc: '2.0',
      id: body?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC request' },
    });
    return;
  }

  const p = (body.params ?? {}) as Record<string, any>;

  try {
    let result: unknown;
    switch (body.method) {
      // Databases
      case 'databases.configured.list':
        result = engine.listDatabases();
        break;
      case 'databases.setup.create_new':
        result = engine.createDatabase({
          name: p.database,
          nickname: p.nickname,
          host: p.host,
          port: p.port,
        });
        break;
      case 'databases.configured.patch':
        result = engine.patchDatabase(Number(p.database_id), p.patch ?? {});
        break;
      case 'databases.configured.disconnect':
        result = engine.disconnectDatabase(Number(p.database_id));
        break;

      // Schemas
      case 'schemas.list':
        result = engine.listSchemas(Number(p.database_id));
        break;
      case 'schemas.add':
        result = engine.addSchema({
          databaseId: Number(p.database_id),
          name: p.name,
          description: p.description,
        });
        break;
      case 'schemas.patch':
        result = engine.patchSchema({
          databaseId: Number(p.database_id),
          schemaOid: Number(p.schema_oid),
          name: p.patch?.name,
          description: p.patch?.description,
        });
        break;
      case 'schemas.delete':
        engine.deleteSchema(Number(p.database_id), Number(p.schema_oid));
        result = null;
        break;

      // Tables
      case 'tables.list_with_metadata':
        result = engine.listTables(Number(p.database_id), Number(p.schema_oid));
        break;
      case 'tables.get_with_metadata':
        result = engine.getTable(Number(p.database_id), Number(p.table_oid));
        break;
      case 'tables.add':
        result = engine.addTable({
          databaseId: Number(p.database_id),
          schemaOid: Number(p.schema_oid),
          name: p.table_name,
          description: p.comment,
          columns: p.columns,
          initialRows: p.initial_rows,
        });
        break;
      case 'tables.patch':
        result = engine.patchTable({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          name: p.table_data_dict?.name,
          description: p.table_data_dict?.description,
          recordSummaryTemplate: p.record_summary_template,
        });
        break;
      case 'tables.delete':
        engine.deleteTable(Number(p.database_id), Number(p.table_oid));
        result = null;
        break;
      case 'tables.list_joinable':
        result = engine.listJoinableLinks(Number(p.database_id), Number(p.table_oid));
        break;

      // Columns
      case 'columns.add':
        result = engine.addColumn({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          name: p.name,
          type: p.type as ColumnDataType,
          nullable: p.nullable,
          description: p.description,
        });
        break;
      case 'columns.patch':
        result = engine.patchColumn({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          columnId: Number(p.column_id),
          name: p.name,
          type: p.type as ColumnDataType | undefined,
          nullable: p.nullable,
          description: p.description,
        });
        break;
      case 'columns.delete':
        engine.deleteColumn(Number(p.database_id), Number(p.table_oid), Number(p.column_id));
        result = null;
        break;

      // Relationships
      case 'data_modeling.list_foreign_keys':
        result = engine.listForeignKeys(
          Number(p.database_id),
          p.table_oid !== undefined ? Number(p.table_oid) : undefined,
        );
        break;
      case 'data_modeling.add_foreign_key_column':
        result = engine.addForeignKeyLink({
          databaseId: Number(p.database_id),
          sourceTableOid: Number(p.referrer_table_oid),
          targetTableOid: Number(p.referent_table_oid),
          columnName: p.column_name,
        });
        break;

      // Records
      case 'records.list':
        result = engine.listRecords({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          limit: p.limit,
          offset: p.offset,
          filters: p.filters as FilterRule[] | undefined,
          filterCombination: p.filter_combination,
          order: p.order as SortEntry[] | undefined,
          groupByColumnId: p.group_by_column_id,
          search: p.search,
        });
        break;
      case 'records.list_summaries':
        result = engine.listRecordSummaries({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          search: p.search,
          limit: p.limit,
        });
        break;
      case 'records.get':
        result = engine.getRecordDetail({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          recordId: p.record_id as CellValue,
        });
        break;
      case 'records.add':
        result = engine.addRecord({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          recordDef: p.record_def ?? {},
        });
        break;
      case 'records.patch':
        result = engine.patchRecord({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          recordId: p.record_id as CellValue,
          recordDef: p.record_def ?? {},
        });
        break;
      case 'records.delete':
        result = engine.deleteRecords({
          databaseId: Number(p.database_id),
          tableOid: Number(p.table_oid),
          recordIds: p.record_ids ?? [],
        });
        break;

      // Explorations
      case 'explorations.list':
        result = engine.listExplorations(Number(p.database_id), Number(p.schema_oid));
        break;
      case 'explorations.get':
        result = engine.getExploration(Number(p.database_id), Number(p.exploration_id));
        break;
      case 'explorations.save':
        result = engine.saveExploration(p.exploration as ExplorationDef);
        break;
      case 'explorations.delete':
        engine.deleteExploration(Number(p.database_id), Number(p.exploration_id));
        result = null;
        break;
      case 'explorations.run':
        result = engine.runExploration({
          databaseId: Number(p.database_id),
          baseTableOid: Number(p.base_table_oid),
          columns: (p.columns ?? []) as ExplorationColumn[],
          filters: p.filters as FilterRule[] | undefined,
          sort: p.sort,
          summarization: p.summarization,
        });
        break;

      // Forms
      case 'forms.list':
        result = engine.listForms(Number(p.database_id), Number(p.schema_oid));
        break;
      case 'forms.get':
        result =
          p.form_token !== undefined
            ? engine.getFormByToken(String(p.form_token))
            : engine.getFormById(Number(p.database_id), Number(p.form_id));
        break;
      case 'forms.add':
        result = engine.addForm({
          databaseId: Number(p.database_id),
          schemaOid: Number(p.schema_oid),
          baseTableOid: Number(p.base_table_oid),
          name: p.name,
          description: p.description,
        });
        break;
      case 'forms.patch':
        result = engine.patchForm(p.form as FormDef);
        break;
      case 'forms.delete':
        engine.deleteForm(Number(p.database_id), Number(p.form_id));
        result = null;
        break;
      case 'forms.submit':
        result = engine.submitForm({
          formToken: String(p.form_token),
          values: p.values ?? {},
        });
        break;

      default:
        res.status(501).json({
          jsonrpc: '2.0',
          id: body.id,
          error: { code: -32601, message: `Method "${body.method}" is not yet migrated` },
        });
        return;
    }

    res.json({ jsonrpc: '2.0', id: body.id, result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(400).json({
      jsonrpc: '2.0',
      id: body.id,
      error: { code: -32000, message },
    });
  }
}

export function handleExportCsv(req: Request, res: Response): void {
  try {
    const databaseId = Number(req.params.databaseId);
    const tableOid = Number(req.params.tableOid);
    const table = engine.getTable(databaseId, tableOid);
    const { results, linkedRecordSummaries } = engine.listRecords({
      databaseId,
      tableOid,
      limit: 10000,
    });
    const headers = table.columns.map((c) => c.name);
    const data = results.map((row) =>
      table.columns.map((c) => {
        const val = row[String(c.id)];
        if (val === null || val === undefined) return '';
        return linkedRecordSummaries[String(c.id)]?.[String(val)] ?? String(val);
      }),
    );
    const csv = Papa.unparse({ fields: headers, data });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${table.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv"`,
    );
    res.send(csv);
  } catch (err: unknown) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Export failed' });
  }
}

export function handleImportCsv(req: Request, res: Response): void {
  try {
    const { database_id, schema_oid, table_name, csv_text } = req.body as {
      database_id: number;
      schema_oid: number;
      table_name?: string;
      csv_text: string;
    };
    if (!csv_text || !csv_text.trim()) {
      res.status(400).json({ error: 'CSV content is empty' });
      return;
    }
    const parsed = Papa.parse<Record<string, string>>(csv_text.trim(), {
      header: true,
      skipEmptyLines: true,
    });
    const fields = parsed.meta.fields ?? [];
    if (fields.length === 0) {
      res.status(400).json({ error: 'Could not detect columns in CSV' });
      return;
    }

    const columns = fields.map((name) => {
      const sampleValues = parsed.data
        .slice(0, 20)
        .map((r) => r[name])
        .filter((v) => v !== undefined && v !== '');
      let type: ColumnDataType = 'text';
      if (sampleValues.length > 0) {
        if (sampleValues.every((v) => /^-?\d+$/.test(v.trim()))) type = 'integer';
        else if (sampleValues.every((v) => /^-?\d+(\.\d+)?$/.test(v.trim()))) type = 'numeric';
        else if (sampleValues.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.trim()))) type = 'date';
        else if (sampleValues.every((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim())))
          type = 'email';
      }
      return { name, type, nullable: true };
    });

    const table = engine.addTable({
      databaseId: Number(database_id),
      schemaOid: Number(schema_oid),
      name: table_name?.trim() || 'Imported Table',
      columns,
      initialRows: parsed.data,
    });

    res.json({ table });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'CSV import failed' });
  }
}
