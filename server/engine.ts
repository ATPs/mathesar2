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
  RecordGroup,
  RecordRow,
  RecordsListResponse,
  RelatedRecordsSection,
  SchemaInfo,
  SortEntry,
  TableInfo,
} from '../src/types/mathesar';
import { createInitialStoreState, type MathesarStoreState, type StoredTable } from './seedData';

export class MathesarEngine {
  private state: MathesarStoreState;

  constructor(initialState?: MathesarStoreState) {
    this.state = initialState ?? createInitialStoreState();
  }

  private getTableOrThrow(databaseId: number, tableOid: number): StoredTable {
    const table = this.state.tables.find(
      (t) => t.databaseId === databaseId && t.oid === tableOid,
    );
    if (!table) {
      throw new Error(`Table ${tableOid} not found in database ${databaseId}`);
    }
    return table;
  }

  private getPkColumn(table: StoredTable): ColumnInfo {
    return table.columns.find((c) => c.primaryKey) ?? table.columns[0];
  }

  public formatRecordSummary(table: StoredTable, row: RecordRow): string {
    const pkCol = this.getPkColumn(table);
    if (!table.recordSummaryTemplate || table.recordSummaryTemplate.length === 0) {
      const val = row[String(pkCol.id)];
      return val === null || val === undefined ? 'NULL' : String(val);
    }
    const parts = table.recordSummaryTemplate.map((part) => {
      if (typeof part === 'string') return part;
      const val = row[String(part)];
      return val === null || val === undefined ? '' : String(val);
    });
    const result = parts.join('').trim();
    if (result) return result;
    const fallback = row[String(pkCol.id)];
    return fallback === null || fallback === undefined ? '(Empty)' : String(fallback);
  }

  public coerceValue(type: ColumnDataType, raw: unknown): CellValue {
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    if (type === 'integer') {
      const n = Number(raw);
      if (Number.isNaN(n)) throw new Error(`Invalid integer value: ${String(raw)}`);
      return Math.trunc(n);
    }
    if (type === 'numeric' || type === 'money') {
      const cleaned = typeof raw === 'string' ? raw.replace(/[$,\s]/g, '') : raw;
      const n = Number(cleaned);
      if (Number.isNaN(n)) throw new Error(`Invalid numeric value: ${String(raw)}`);
      return Math.round(n * 100) / 100;
    }
    if (type === 'boolean') {
      if (typeof raw === 'boolean') return raw;
      const s = String(raw).trim().toLowerCase();
      if (s === 'true' || s === '1' || s === 'yes') return true;
      if (s === 'false' || s === '0' || s === 'no') return false;
      throw new Error(`Invalid boolean value: ${String(raw)}`);
    }
    return String(raw);
  }

  // ==================== DATABASES ====================

  public listDatabases(): DatabaseInfo[] {
    return this.state.databases.map((db) => ({
      ...db,
      schemaCount: this.state.schemas.filter((s) => s.databaseId === db.id).length,
    }));
  }

  public createDatabase(params: {
    name: string;
    nickname?: string | null;
    host?: string;
    port?: number;
  }): DatabaseInfo {
    const cleanName = params.name.trim();
    if (!cleanName) throw new Error('Database name is required');
    const id = this.state.nextIds.database++;
    const db: DatabaseInfo = {
      id,
      name: cleanName,
      nickname: params.nickname?.trim() || null,
      host: params.host?.trim() || 'in-memory',
      port: params.port ?? 5432,
    };
    this.state.databases.push(db);
    // Create default 'public' schema just like PostgreSQL
    this.state.schemas.push({
      oid: this.state.nextIds.schema++,
      databaseId: id,
      name: 'public',
      description: 'standard public schema',
    });
    return { ...db, schemaCount: 1 };
  }

  public patchDatabase(
    databaseId: number,
    patch: { nickname?: string | null; name?: string },
  ): DatabaseInfo {
    const db = this.state.databases.find((d) => d.id === databaseId);
    if (!db) throw new Error(`Database ${databaseId} not found`);
    if (patch.name !== undefined && patch.name.trim()) db.name = patch.name.trim();
    if (patch.nickname !== undefined) db.nickname = patch.nickname?.trim() || null;
    return {
      ...db,
      schemaCount: this.state.schemas.filter((s) => s.databaseId === db.id).length,
    };
  }

  public disconnectDatabase(databaseId: number): { disconnected: boolean } {
    const idx = this.state.databases.findIndex((d) => d.id === databaseId);
    if (idx === -1) throw new Error(`Database ${databaseId} not found`);
    this.state.databases.splice(idx, 1);
    const removedTableOids = new Set(
      this.state.tables.filter((t) => t.databaseId === databaseId).map((t) => t.oid),
    );
    this.state.schemas = this.state.schemas.filter((s) => s.databaseId !== databaseId);
    this.state.tables = this.state.tables.filter((t) => t.databaseId !== databaseId);
    this.state.foreignKeys = this.state.foreignKeys.filter(
      (fk) => !removedTableOids.has(fk.sourceTableOid) && !removedTableOids.has(fk.targetTableOid),
    );
    this.state.explorations = this.state.explorations.filter((e) => e.databaseId !== databaseId);
    this.state.forms = this.state.forms.filter((f) => f.databaseId !== databaseId);
    return { disconnected: true };
  }

  // ==================== SCHEMAS ====================

  public listSchemas(databaseId: number): SchemaInfo[] {
    return this.state.schemas
      .filter((s) => s.databaseId === databaseId)
      .map((s) => ({
        ...s,
        tableCount: this.state.tables.filter(
          (t) => t.databaseId === databaseId && t.schemaOid === s.oid,
        ).length,
      }));
  }

  public addSchema(params: {
    databaseId: number;
    name: string;
    description?: string | null;
  }): SchemaInfo {
    const name = params.name.trim();
    if (!name) throw new Error('Schema name is required');
    const duplicate = this.state.schemas.find(
      (s) => s.databaseId === params.databaseId && s.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) throw new Error(`Schema "${name}" already exists`);
    const oid = this.state.nextIds.schema++;
    const schema = {
      oid,
      databaseId: params.databaseId,
      name,
      description: params.description?.trim() || null,
    };
    this.state.schemas.push(schema);
    return { ...schema, tableCount: 0 };
  }

  public patchSchema(params: {
    databaseId: number;
    schemaOid: number;
    name?: string;
    description?: string | null;
  }): SchemaInfo {
    const schema = this.state.schemas.find(
      (s) => s.databaseId === params.databaseId && s.oid === params.schemaOid,
    );
    if (!schema) throw new Error(`Schema ${params.schemaOid} not found`);
    if (params.name !== undefined && params.name.trim()) {
      schema.name = params.name.trim();
    }
    if (params.description !== undefined) {
      schema.description = params.description?.trim() || null;
    }
    return {
      ...schema,
      tableCount: this.state.tables.filter(
        (t) => t.databaseId === params.databaseId && t.schemaOid === schema.oid,
      ).length,
    };
  }

  public deleteSchema(databaseId: number, schemaOid: number): void {
    const removedTableOids = new Set(
      this.state.tables
        .filter((t) => t.databaseId === databaseId && t.schemaOid === schemaOid)
        .map((t) => t.oid),
    );
    this.state.schemas = this.state.schemas.filter(
      (s) => !(s.databaseId === databaseId && s.oid === schemaOid),
    );
    this.state.tables = this.state.tables.filter(
      (t) => !(t.databaseId === databaseId && t.schemaOid === schemaOid),
    );
    this.state.foreignKeys = this.state.foreignKeys.filter(
      (fk) => !removedTableOids.has(fk.sourceTableOid) && !removedTableOids.has(fk.targetTableOid),
    );
    this.state.explorations = this.state.explorations.filter(
      (e) => !(e.databaseId === databaseId && e.schemaOid === schemaOid),
    );
    this.state.forms = this.state.forms.filter(
      (f) => !(f.databaseId === databaseId && f.schemaOid === schemaOid),
    );
  }

  // ==================== TABLES & COLUMNS ====================

  private toTableInfo(t: StoredTable): TableInfo {
    return {
      oid: t.oid,
      schemaOid: t.schemaOid,
      databaseId: t.databaseId,
      name: t.name,
      description: t.description,
      type: t.type,
      columns: t.columns.map((c) => ({ ...c })),
      recordSummaryTemplate: [...t.recordSummaryTemplate],
      rowCount: t.rows.length,
    };
  }

  public listTables(databaseId: number, schemaOid: number): TableInfo[] {
    return this.state.tables
      .filter((t) => t.databaseId === databaseId && t.schemaOid === schemaOid)
      .map((t) => this.toTableInfo(t));
  }

  public getTable(databaseId: number, tableOid: number): TableInfo {
    return this.toTableInfo(this.getTableOrThrow(databaseId, tableOid));
  }

  public addTable(params: {
    databaseId: number;
    schemaOid: number;
    name?: string;
    description?: string | null;
    columns?: { name: string; type: ColumnDataType; nullable?: boolean }[];
    initialRows?: Record<string, unknown>[];
  }): TableInfo {
    const existing = this.state.tables.filter(
      (t) => t.databaseId === params.databaseId && t.schemaOid === params.schemaOid,
    );
    const tableName = params.name?.trim() || `Table ${existing.length + 1}`;
    const oid = this.state.nextIds.table++;

    const columns: ColumnInfo[] = [
      {
        id: 1,
        name: 'id',
        type: 'integer',
        nullable: false,
        primaryKey: true,
        description: null,
        defaultValue: 'AUTO INCREMENT',
      },
    ];

    const extraCols =
      params.columns && params.columns.length > 0
        ? params.columns
        : [
            { name: 'Column 1', type: 'text' as ColumnDataType, nullable: true },
            { name: 'Column 2', type: 'text' as ColumnDataType, nullable: true },
          ];

    extraCols.forEach((c, idx) => {
      if (c.name.toLowerCase() === 'id' && idx === 0) return;
      columns.push({
        id: columns.length + 1,
        name: c.name.trim() || `Column ${columns.length}`,
        type: c.type || 'text',
        nullable: c.nullable ?? true,
        primaryKey: false,
        description: null,
        defaultValue: null,
      });
    });

    const firstNonPk = columns.find((c) => !c.primaryKey);
    const stored: StoredTable = {
      oid,
      schemaOid: params.schemaOid,
      databaseId: params.databaseId,
      name: tableName,
      description: params.description?.trim() || null,
      type: 'table',
      columns,
      recordSummaryTemplate: firstNonPk ? [firstNonPk.id] : [1],
      rows: [],
      nextPk: 1,
    };

    if (params.initialRows && params.initialRows.length > 0) {
      for (const rawRow of params.initialRows) {
        const row: RecordRow = { '1': stored.nextPk++ };
        for (const c of stored.columns) {
          if (c.primaryKey) continue;
          const val = rawRow[c.name] ?? rawRow[String(c.id)] ?? null;
          try {
            row[String(c.id)] = this.coerceValue(c.type, val);
          } catch {
            row[String(c.id)] = val === null || val === undefined ? null : String(val);
          }
        }
        stored.rows.push(row);
      }
    }

    this.state.tables.push(stored);
    return this.toTableInfo(stored);
  }

  public patchTable(params: {
    databaseId: number;
    tableOid: number;
    name?: string;
    description?: string | null;
    recordSummaryTemplate?: (string | number)[];
  }): TableInfo {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    if (params.name !== undefined && params.name.trim()) {
      table.name = params.name.trim();
    }
    if (params.description !== undefined) {
      table.description = params.description?.trim() || null;
    }
    if (params.recordSummaryTemplate !== undefined) {
      table.recordSummaryTemplate = params.recordSummaryTemplate;
    }
    return this.toTableInfo(table);
  }

  public deleteTable(databaseId: number, tableOid: number): void {
    this.state.tables = this.state.tables.filter(
      (t) => !(t.databaseId === databaseId && t.oid === tableOid),
    );
    this.state.foreignKeys = this.state.foreignKeys.filter(
      (fk) => fk.sourceTableOid !== tableOid && fk.targetTableOid !== tableOid,
    );
    this.state.explorations = this.state.explorations.filter(
      (e) => !(e.databaseId === databaseId && e.baseTableOid === tableOid),
    );
    this.state.forms = this.state.forms.filter(
      (f) => !(f.databaseId === databaseId && f.baseTableOid === tableOid),
    );
  }

  public addColumn(params: {
    databaseId: number;
    tableOid: number;
    name: string;
    type: ColumnDataType;
    nullable?: boolean;
    description?: string | null;
  }): ColumnInfo {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const maxId = table.columns.reduce((acc, c) => Math.max(acc, c.id), 0);
    const newCol: ColumnInfo = {
      id: maxId + 1,
      name: params.name.trim() || `Column ${maxId + 1}`,
      type: params.type || 'text',
      nullable: params.nullable ?? true,
      primaryKey: false,
      description: params.description?.trim() || null,
      defaultValue: null,
    };
    table.columns.push(newCol);
    for (const row of table.rows) {
      row[String(newCol.id)] = null;
    }
    return { ...newCol };
  }

  public patchColumn(params: {
    databaseId: number;
    tableOid: number;
    columnId: number;
    name?: string;
    type?: ColumnDataType;
    nullable?: boolean;
    description?: string | null;
  }): ColumnInfo {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const col = table.columns.find((c) => c.id === params.columnId);
    if (!col) throw new Error(`Column ${params.columnId} not found`);
    if (params.name !== undefined && params.name.trim()) col.name = params.name.trim();
    if (params.nullable !== undefined && !col.primaryKey) col.nullable = params.nullable;
    if (params.description !== undefined) col.description = params.description?.trim() || null;
    if (params.type !== undefined && params.type !== col.type && !col.primaryKey) {
      col.type = params.type;
      for (const row of table.rows) {
        try {
          row[String(col.id)] = this.coerceValue(params.type, row[String(col.id)]);
        } catch {
          row[String(col.id)] = null;
        }
      }
    }
    return { ...col };
  }

  public deleteColumn(databaseId: number, tableOid: number, columnId: number): void {
    const table = this.getTableOrThrow(databaseId, tableOid);
    const col = table.columns.find((c) => c.id === columnId);
    if (!col) throw new Error(`Column ${columnId} not found`);
    if (col.primaryKey) throw new Error('Cannot delete primary key column');
    table.columns = table.columns.filter((c) => c.id !== columnId);
    for (const row of table.rows) {
      delete row[String(columnId)];
    }
    this.state.foreignKeys = this.state.foreignKeys.filter(
      (fk) =>
        !(fk.sourceTableOid === tableOid && fk.sourceColumnId === columnId) &&
        !(fk.targetTableOid === tableOid && fk.targetColumnId === columnId),
    );
  }

  // ==================== RELATIONSHIPS / FOREIGN KEYS ====================

  public listForeignKeys(databaseId: number, tableOid?: number): ForeignKeyConstraint[] {
    const dbTableOids = new Set(
      this.state.tables.filter((t) => t.databaseId === databaseId).map((t) => t.oid),
    );
    return this.state.foreignKeys.filter((fk) => {
      if (!dbTableOids.has(fk.sourceTableOid) || !dbTableOids.has(fk.targetTableOid)) return false;
      if (tableOid === undefined) return true;
      return fk.sourceTableOid === tableOid || fk.targetTableOid === tableOid;
    });
  }

  public listJoinableLinks(databaseId: number, tableOid: number): JoinableLink[] {
    const links: JoinableLink[] = [];
    for (const fk of this.listForeignKeys(databaseId, tableOid)) {
      const sourceTable = this.state.tables.find((t) => t.oid === fk.sourceTableOid);
      const targetTable = this.state.tables.find((t) => t.oid === fk.targetTableOid);
      if (!sourceTable || !targetTable) continue;
      const sourceCol = sourceTable.columns.find((c) => c.id === fk.sourceColumnId);
      const targetCol = targetTable.columns.find((c) => c.id === fk.targetColumnId);
      if (!sourceCol || !targetCol) continue;

      if (fk.sourceTableOid === tableOid) {
        links.push({
          constraintOid: fk.oid,
          direction: 'outgoing',
          sourceColumnId: sourceCol.id,
          sourceColumnName: sourceCol.name,
          targetTableOid: targetTable.oid,
          targetTableName: targetTable.name,
          targetColumnId: targetCol.id,
          targetColumnName: targetCol.name,
        });
      } else {
        links.push({
          constraintOid: fk.oid,
          direction: 'incoming',
          sourceColumnId: targetCol.id,
          sourceColumnName: targetCol.name,
          targetTableOid: sourceTable.oid,
          targetTableName: sourceTable.name,
          targetColumnId: sourceCol.id,
          targetColumnName: sourceCol.name,
        });
      }
    }
    return links;
  }

  public addForeignKeyLink(params: {
    databaseId: number;
    sourceTableOid: number;
    targetTableOid: number;
    columnName: string;
  }): { column: ColumnInfo; constraint: ForeignKeyConstraint } {
    const sourceTable = this.getTableOrThrow(params.databaseId, params.sourceTableOid);
    const targetTable = this.getTableOrThrow(params.databaseId, params.targetTableOid);
    const targetPk = this.getPkColumn(targetTable);
    const colName =
      params.columnName.trim() || `${targetTable.name.toLowerCase().replace(/\s+/g, '_')}_id`;

    const column = this.addColumn({
      databaseId: params.databaseId,
      tableOid: sourceTable.oid,
      name: colName,
      type: targetPk.type,
      nullable: true,
    });

    const constraint: ForeignKeyConstraint = {
      oid: this.state.nextIds.constraint++,
      name: `${sourceTable.name}_${colName}_fkey`,
      sourceTableOid: sourceTable.oid,
      sourceColumnId: column.id,
      targetTableOid: targetTable.oid,
      targetColumnId: targetPk.id,
    };
    this.state.foreignKeys.push(constraint);
    return { column, constraint };
  }

  // ==================== RECORDS: FILTER, SORT, GROUP, CRUD ====================

  private buildLinkedSummaries(
    databaseId: number,
    table: StoredTable,
    rows: RecordRow[],
  ): Record<string, Record<string, string>> {
    const linked: Record<string, Record<string, string>> = {};
    const outgoingFks = this.state.foreignKeys.filter((fk) => fk.sourceTableOid === table.oid);

    for (const fk of outgoingFks) {
      const targetTable = this.state.tables.find(
        (t) => t.databaseId === databaseId && t.oid === fk.targetTableOid,
      );
      if (!targetTable) continue;
      const map: Record<string, string> = {};
      const neededIds = new Set<string>();
      for (const row of rows) {
        const v = row[String(fk.sourceColumnId)];
        if (v !== null && v !== undefined) neededIds.add(String(v));
      }
      for (const targetRow of targetTable.rows) {
        const targetKey = targetRow[String(fk.targetColumnId)];
        if (targetKey !== null && targetKey !== undefined && neededIds.has(String(targetKey))) {
          map[String(targetKey)] = this.formatRecordSummary(targetTable, targetRow);
        }
      }
      linked[String(fk.sourceColumnId)] = map;
    }
    return linked;
  }

  public evaluateFilterRule(
    row: RecordRow,
    rule: FilterRule,
    linkedSummaries?: Record<string, Record<string, string>>,
  ): boolean {
    const rawVal = row[String(rule.columnId)];
    const linkedDisplay =
      rawVal !== null && rawVal !== undefined
        ? linkedSummaries?.[String(rule.columnId)]?.[String(rawVal)]
        : undefined;
    const compareText = linkedDisplay ?? (rawVal === null || rawVal === undefined ? '' : String(rawVal));

    switch (rule.operator) {
      case 'null':
        return rawVal === null || rawVal === undefined || rawVal === '';
      case 'not_null':
        return rawVal !== null && rawVal !== undefined && rawVal !== '';
      case 'contains_case_insensitive':
        return compareText.toLowerCase().includes(rule.value.toLowerCase());
      case 'starts_with_case_insensitive':
        return compareText.toLowerCase().startsWith(rule.value.toLowerCase());
      case 'equal': {
        if (typeof rawVal === 'number' && rule.value !== '' && !Number.isNaN(Number(rule.value))) {
          return rawVal === Number(rule.value);
        }
        return compareText.toLowerCase() === rule.value.toLowerCase();
      }
      case 'not_equal': {
        if (typeof rawVal === 'number' && rule.value !== '' && !Number.isNaN(Number(rule.value))) {
          return rawVal !== Number(rule.value);
        }
        return compareText.toLowerCase() !== rule.value.toLowerCase();
      }
      case 'greater': {
        if (rawVal === null || rawVal === undefined) return false;
        const numA = Number(rawVal);
        const numB = Number(rule.value);
        if (!Number.isNaN(numA) && !Number.isNaN(numB) && rule.value.trim() !== '') {
          return numA > numB;
        }
        return String(rawVal) > rule.value;
      }
      case 'lesser': {
        if (rawVal === null || rawVal === undefined) return false;
        const numA = Number(rawVal);
        const numB = Number(rule.value);
        if (!Number.isNaN(numA) && !Number.isNaN(numB) && rule.value.trim() !== '') {
          return numA < numB;
        }
        return String(rawVal) < rule.value;
      }
      default:
        return true;
    }
  }

  public compareValues(a: CellValue, b: CellValue, direction: 'asc' | 'desc'): number {
    const mult = direction === 'asc' ? 1 : -1;
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    if (typeof a === 'number' && typeof b === 'number') {
      return (a - b) * mult;
    }
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * mult;
  }

  public listRecords(params: {
    databaseId: number;
    tableOid: number;
    limit?: number;
    offset?: number;
    filters?: FilterRule[];
    filterCombination?: 'and' | 'or';
    order?: SortEntry[];
    groupByColumnId?: number | null;
    search?: string;
  }): RecordsListResponse {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const allLinkedSummaries = this.buildLinkedSummaries(params.databaseId, table, table.rows);

    let filtered = [...table.rows];

    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter((row) => {
        const summary = this.formatRecordSummary(table, row).toLowerCase();
        if (summary.includes(q)) return true;
        return table.columns.some((c) => {
          const val = row[String(c.id)];
          if (val === null || val === undefined) return false;
          const display = allLinkedSummaries[String(c.id)]?.[String(val)] ?? String(val);
          return display.toLowerCase().includes(q);
        });
      });
    }

    const activeFilters = (params.filters ?? []).filter(
      (f) => f.operator === 'null' || f.operator === 'not_null' || f.value.trim() !== '',
    );
    if (activeFilters.length > 0) {
      const comb = params.filterCombination ?? 'and';
      filtered = filtered.filter((row) =>
        comb === 'and'
          ? activeFilters.every((r) => this.evaluateFilterRule(row, r, allLinkedSummaries))
          : activeFilters.some((r) => this.evaluateFilterRule(row, r, allLinkedSummaries)),
      );
    }

    const sortEntries: SortEntry[] = [...(params.order ?? [])];
    if (params.groupByColumnId) {
      sortEntries.unshift({ attnum: params.groupByColumnId, direction: 'asc' });
    }
    if (sortEntries.length === 0) {
      sortEntries.push({ attnum: pkCol.id, direction: 'asc' });
    }

    filtered.sort((rowA, rowB) => {
      for (const s of sortEntries) {
        const valA = rowA[String(s.attnum)] ?? null;
        const valB = rowB[String(s.attnum)] ?? null;
        const dispA =
          valA !== null && allLinkedSummaries[String(s.attnum)]?.[String(valA)]
            ? allLinkedSummaries[String(s.attnum)][String(valA)]
            : valA;
        const dispB =
          valB !== null && allLinkedSummaries[String(s.attnum)]?.[String(valB)]
            ? allLinkedSummaries[String(s.attnum)][String(valB)]
            : valB;
        const cmp = this.compareValues(dispA, dispB, s.direction);
        if (cmp !== 0) return cmp;
      }
      return 0;
    });

    const totalCount = filtered.length;
    const offset = Math.max(0, params.offset ?? 0);
    const limit = Math.max(1, params.limit ?? 50);
    const pageRows = filtered.slice(offset, offset + limit).map((r) => ({ ...r }));

    const recordSummaries: Record<string, string> = {};
    for (const row of pageRows) {
      const pkVal = row[String(pkCol.id)];
      if (pkVal !== null && pkVal !== undefined) {
        recordSummaries[String(pkVal)] = this.formatRecordSummary(table, row);
      }
    }

    let groups: RecordGroup[] | null = null;
    if (params.groupByColumnId) {
      const colKey = String(params.groupByColumnId);
      const groupMap = new Map<string, RecordGroup>();
      pageRows.forEach((row, index) => {
        const rawVal = row[colKey] ?? null;
        const groupKey = rawVal === null ? '__NULL__' : String(rawVal);
        const displayValue =
          rawVal === null
            ? 'NULL'
            : allLinkedSummaries[colKey]?.[String(rawVal)] ?? String(rawVal);
        let entry = groupMap.get(groupKey);
        if (!entry) {
          entry = {
            key: groupKey,
            value: rawVal,
            displayValue,
            count: 0,
            resultIndices: [],
          };
          groupMap.set(groupKey, entry);
        }
        entry.count++;
        entry.resultIndices.push(index);
      });
      groups = Array.from(groupMap.values());
    }

    return {
      count: totalCount,
      results: pageRows,
      recordSummaries,
      linkedRecordSummaries: allLinkedSummaries,
      groups,
    };
  }

  public listRecordSummaries(params: {
    databaseId: number;
    tableOid: number;
    search?: string;
    limit?: number;
  }): { count: number; results: { key: CellValue; label: string }[] } {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const q = (params.search ?? '').trim().toLowerCase();
    const mapped = table.rows
      .map((row) => ({
        key: row[String(pkCol.id)] ?? null,
        label: this.formatRecordSummary(table, row),
      }))
      .filter((item) => !q || item.label.toLowerCase().includes(q) || String(item.key).includes(q));
    return {
      count: mapped.length,
      results: mapped.slice(0, params.limit ?? 50),
    };
  }

  public getRecordDetail(params: {
    databaseId: number;
    tableOid: number;
    recordId: CellValue;
  }): RecordDetailResponse {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const record = table.rows.find((r) => String(r[String(pkCol.id)]) === String(params.recordId));
    if (!record) {
      throw new Error(`Record ${String(params.recordId)} not found in ${table.name}`);
    }

    const foreignKeys = this.listForeignKeys(params.databaseId, table.oid);
    const linkedRecordSummaries = this.buildLinkedSummaries(params.databaseId, table, [record]);
    const incomingFks = foreignKeys.filter((fk) => fk.targetTableOid === table.oid);

    const relatedRecords: RelatedRecordsSection[] = incomingFks
      .map((fk) => {
        const refTable = this.state.tables.find(
          (t) => t.databaseId === params.databaseId && t.oid === fk.sourceTableOid,
        );
        if (!refTable) return null;
        const refCol = refTable.columns.find((c) => c.id === fk.sourceColumnId);
        if (!refCol) return null;
        const matchingRows = refTable.rows
          .filter((r) => String(r[String(fk.sourceColumnId)]) === String(params.recordId))
          .map((r) => ({ ...r }));
        return {
          tableOid: refTable.oid,
          tableName: refTable.name,
          referencingColumnId: refCol.id,
          referencingColumnName: refCol.name,
          columns: refTable.columns.map((c) => ({ ...c })),
          records: matchingRows,
          linkedRecordSummaries: this.buildLinkedSummaries(
            params.databaseId,
            refTable,
            matchingRows,
          ),
          totalCount: matchingRows.length,
        };
      })
      .filter((x): x is RelatedRecordsSection => x !== null);

    return {
      record: { ...record },
      summary: this.formatRecordSummary(table, record),
      table: this.toTableInfo(table),
      foreignKeys,
      linkedRecordSummaries,
      relatedRecords,
    };
  }

  public addRecord(params: {
    databaseId: number;
    tableOid: number;
    recordDef: Record<string, unknown>;
  }): RecordRow {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const newRow: RecordRow = {};

    for (const col of table.columns) {
      if (col.primaryKey) {
        const supplied = params.recordDef[String(col.id)];
        if (supplied !== undefined && supplied !== null && supplied !== '') {
          const coerced = this.coerceValue(col.type, supplied);
          newRow[String(col.id)] = coerced;
          if (typeof coerced === 'number' && coerced >= table.nextPk) {
            table.nextPk = coerced + 1;
          }
        } else {
          newRow[String(col.id)] = table.nextPk++;
        }
        continue;
      }
      const raw = params.recordDef[String(col.id)] ?? params.recordDef[col.name];
      const coerced = this.coerceValue(col.type, raw);
      if (coerced === null && !col.nullable) {
        if (col.type === 'text' || col.type === 'email' || col.type === 'uri') {
          newRow[String(col.id)] = '';
        } else if (col.type === 'date') {
          newRow[String(col.id)] = new Date().toISOString().slice(0, 10);
        } else if (col.type === 'timestamp') {
          newRow[String(col.id)] = new Date().toISOString().slice(0, 16).replace('T', ' ');
        } else {
          newRow[String(col.id)] = null;
        }
      } else {
        newRow[String(col.id)] = coerced;
      }
    }

    if (newRow[String(pkCol.id)] === undefined) {
      newRow[String(pkCol.id)] = table.nextPk++;
    }
    table.rows.push(newRow);
    return { ...newRow };
  }

  public patchRecord(params: {
    databaseId: number;
    tableOid: number;
    recordId: CellValue;
    recordDef: Record<string, unknown>;
  }): RecordRow {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const row = table.rows.find((r) => String(r[String(pkCol.id)]) === String(params.recordId));
    if (!row) {
      throw new Error(`Record ${String(params.recordId)} not found`);
    }
    for (const [key, rawVal] of Object.entries(params.recordDef)) {
      const col = table.columns.find((c) => String(c.id) === key || c.name === key);
      if (!col || col.primaryKey) continue;
      row[String(col.id)] = this.coerceValue(col.type, rawVal);
    }
    return { ...row };
  }

  public deleteRecords(params: {
    databaseId: number;
    tableOid: number;
    recordIds: CellValue[];
  }): CellValue[] {
    const table = this.getTableOrThrow(params.databaseId, params.tableOid);
    const pkCol = this.getPkColumn(table);
    const toDelete = new Set(params.recordIds.map((id) => String(id)));
    const deleted: CellValue[] = [];
    table.rows = table.rows.filter((row) => {
      const id = row[String(pkCol.id)];
      if (toDelete.has(String(id))) {
        deleted.push(id ?? null);
        return false;
      }
      return true;
    });
    return deleted;
  }

  // ==================== EXPLORATIONS ====================

  public listExplorations(databaseId: number, schemaOid: number): ExplorationDef[] {
    return this.state.explorations
      .filter((e) => e.databaseId === databaseId && e.schemaOid === schemaOid)
      .map((e) => structuredClone(e));
  }

  public getExploration(databaseId: number, explorationId: number): ExplorationDef {
    const exp = this.state.explorations.find(
      (e) => e.databaseId === databaseId && e.id === explorationId,
    );
    if (!exp) throw new Error(`Exploration ${explorationId} not found`);
    return structuredClone(exp);
  }

  public saveExploration(
    def: Omit<ExplorationDef, 'id'> & { id?: number },
  ): ExplorationDef {
    if (def.id !== undefined) {
      const idx = this.state.explorations.findIndex((e) => e.id === def.id);
      if (idx !== -1) {
        const updated: ExplorationDef = { ...structuredClone(def), id: def.id };
        this.state.explorations[idx] = updated;
        return structuredClone(updated);
      }
    }
    const created: ExplorationDef = {
      ...structuredClone(def),
      id: this.state.nextIds.exploration++,
    };
    this.state.explorations.push(created);
    return structuredClone(created);
  }

  public deleteExploration(databaseId: number, explorationId: number): void {
    this.state.explorations = this.state.explorations.filter(
      (e) => !(e.databaseId === databaseId && e.id === explorationId),
    );
  }

  public runExploration(params: {
    databaseId: number;
    baseTableOid: number;
    columns: ExplorationColumn[];
    filters?: FilterRule[];
    sort?: { alias: string; direction: 'asc' | 'desc' }[];
    summarization?: ExplorationDef['summarization'];
  }): ExplorationRunResult {
    const baseTable = this.getTableOrThrow(params.databaseId, params.baseTableOid);
    const outCols: { alias: string; displayName: string; type: ColumnDataType | 'array' }[] = [];

    for (const colDef of params.columns) {
      const srcTable = this.state.tables.find(
        (t) => t.databaseId === params.databaseId && t.oid === colDef.sourceTableOid,
      );
      const srcCol = srcTable?.columns.find((c) => c.id === colDef.sourceColumnId);
      const fk = colDef.viaConstraintOid
        ? this.state.foreignKeys.find((f) => f.oid === colDef.viaConstraintOid)
        : undefined;
      const isIncomingMany = fk && fk.targetTableOid === baseTable.oid;
      outCols.push({
        alias: colDef.alias,
        displayName: colDef.displayName,
        type: isIncomingMany ? 'array' : srcCol?.type ?? 'text',
      });
    }

    let rows: Record<string, CellValue | string[]>[] = baseTable.rows.map((baseRow) => {
      const outRow: Record<string, CellValue | string[]> = {};
      for (const colDef of params.columns) {
        if (colDef.sourceTableOid === baseTable.oid && !colDef.viaConstraintOid) {
          outRow[colDef.alias] = baseRow[String(colDef.sourceColumnId)] ?? null;
          continue;
        }
        const fk = this.state.foreignKeys.find((f) => f.oid === colDef.viaConstraintOid);
        const relTable = this.state.tables.find(
          (t) => t.databaseId === params.databaseId && t.oid === colDef.sourceTableOid,
        );
        if (!fk || !relTable) {
          outRow[colDef.alias] = null;
          continue;
        }
        if (fk.sourceTableOid === baseTable.oid) {
          // Outgoing FK: many-to-one
          const fkVal = baseRow[String(fk.sourceColumnId)];
          const match = relTable.rows.find(
            (r) => String(r[String(fk.targetColumnId)]) === String(fkVal),
          );
          outRow[colDef.alias] = match ? match[String(colDef.sourceColumnId)] ?? null : null;
        } else {
          // Incoming FK: one-to-many -> aggregate into array of strings (matching Mathesar Data Explorer)
          const pkVal = baseRow[String(fk.targetColumnId)];
          const matches = relTable.rows
            .filter((r) => String(r[String(fk.sourceColumnId)]) === String(pkVal))
            .map((r) => r[String(colDef.sourceColumnId)])
            .filter((v): v is string | number | boolean => v !== null && v !== undefined)
            .map((v) => String(v));
          outRow[colDef.alias] = matches.length > 0 ? matches : null;
        }
      }
      return outRow;
    });

    // Apply filters (by matching columnId to index or alias)
    const activeFilters = (params.filters ?? []).filter(
      (f) => f.operator === 'null' || f.operator === 'not_null' || f.value.trim() !== '',
    );
    if (activeFilters.length > 0) {
      rows = rows.filter((row) =>
        activeFilters.every((rule) => {
          const targetCol = params.columns[rule.columnId] ?? params.columns[0];
          if (!targetCol) return true;
          const v = row[targetCol.alias];
          const text = Array.isArray(v) ? v.join(', ') : v === null || v === undefined ? '' : String(v);
          if (rule.operator === 'null') return v === null || v === undefined || text === '';
          if (rule.operator === 'not_null') return v !== null && v !== undefined && text !== '';
          if (rule.operator === 'contains_case_insensitive') {
            return text.toLowerCase().includes(rule.value.toLowerCase());
          }
          if (rule.operator === 'equal') {
            return text.toLowerCase() === rule.value.toLowerCase();
          }
          if (rule.operator === 'greater') return Number(text) > Number(rule.value);
          if (rule.operator === 'lesser') return Number(text) < Number(rule.value);
          return true;
        }),
      );
    }

    // Optional summarization (GROUP BY)
    if (params.summarization && params.summarization.groupByAlias) {
      const groupAlias = params.summarization.groupByAlias;
      const groupMeta = outCols.find((c) => c.alias === groupAlias);
      const buckets = new Map<string, Record<string, CellValue | string[]>[]>();
      for (const row of rows) {
        const raw = row[groupAlias];
        const key = Array.isArray(raw) ? raw.join(', ') : raw === null || raw === undefined ? 'NULL' : String(raw);
        const list = buckets.get(key) ?? [];
        list.push(row);
        buckets.set(key, list);
      }
      const summarizedCols: { alias: string; displayName: string; type: ColumnDataType | 'array' }[] = [
        {
          alias: groupAlias,
          displayName: groupMeta?.displayName ?? groupAlias,
          type: groupMeta?.type ?? 'text',
        },
        { alias: 'count', displayName: 'Record Count', type: 'integer' },
      ];
      for (const agg of params.summarization.aggregations) {
        summarizedCols.push({
          alias: agg.outputAlias,
          displayName: agg.outputAlias,
          type: agg.fn === 'list' ? 'array' : 'numeric',
        });
      }
      const summarizedRows: Record<string, CellValue | string[]>[] = [];
      for (const [key, bucket] of buckets.entries()) {
        const out: Record<string, CellValue | string[]> = {
          [groupAlias]: key === 'NULL' ? null : key,
          count: bucket.length,
        };
        for (const agg of params.summarization.aggregations) {
          const vals = bucket
            .map((r) => r[agg.inputAlias])
            .filter((v) => v !== null && v !== undefined);
          if (agg.fn === 'count') {
            out[agg.outputAlias] = vals.length;
          } else if (agg.fn === 'list') {
            out[agg.outputAlias] = vals.flatMap((v) => (Array.isArray(v) ? v : [String(v)]));
          } else {
            const nums = vals.map((v) => Number(v)).filter((n) => !Number.isNaN(n));
            if (nums.length === 0) {
              out[agg.outputAlias] = null;
            } else if (agg.fn === 'sum') {
              out[agg.outputAlias] = Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
            } else if (agg.fn === 'mean') {
              out[agg.outputAlias] =
                Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
            } else if (agg.fn === 'min') {
              out[agg.outputAlias] = Math.min(...nums);
            } else if (agg.fn === 'max') {
              out[agg.outputAlias] = Math.max(...nums);
            }
          }
        }
        summarizedRows.push(out);
      }
      return {
        columns: summarizedCols,
        rows: summarizedRows,
        totalCount: summarizedRows.length,
      };
    }

    // Apply sort
    if (params.sort && params.sort.length > 0) {
      rows.sort((a, b) => {
        for (const s of params.sort!) {
          const rawA = a[s.alias];
          const rawB = b[s.alias];
          const valA: CellValue = Array.isArray(rawA) ? rawA.join(', ') : (rawA ?? null);
          const valB: CellValue = Array.isArray(rawB) ? rawB.join(', ') : (rawB ?? null);
          const cmp = this.compareValues(valA, valB, s.direction);
          if (cmp !== 0) return cmp;
        }
        return 0;
      });
    }

    return {
      columns: outCols,
      rows,
      totalCount: rows.length,
    };
  }

  // ==================== FORMS ====================

  public listForms(databaseId: number, schemaOid: number): FormDef[] {
    return this.state.forms
      .filter((f) => f.databaseId === databaseId && f.schemaOid === schemaOid)
      .map((f) => structuredClone(f));
  }

  public getFormById(databaseId: number, formId: number): FormDef {
    const form = this.state.forms.find((f) => f.databaseId === databaseId && f.id === formId);
    if (!form) throw new Error(`Form ${formId} not found`);
    return structuredClone(form);
  }

  public getFormByToken(token: string): FormDef {
    const form = this.state.forms.find((f) => f.token === token);
    if (!form) throw new Error(`Form "${token}" not found`);
    return structuredClone(form);
  }

  public addForm(params: {
    databaseId: number;
    schemaOid: number;
    baseTableOid: number;
    name: string;
    description?: string | null;
  }): FormDef {
    const table = this.getTableOrThrow(params.databaseId, params.baseTableOid);
    const outgoingFks = this.state.foreignKeys.filter((fk) => fk.sourceTableOid === table.oid);
    const id = this.state.nextIds.form++;
    const slug = params.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const token = `${slug || 'form'}-${id}`;

    const fields = table.columns
      .filter((c) => !c.primaryKey)
      .map((c) => {
        const fk = outgoingFks.find((f) => f.sourceColumnId === c.id);
        return {
          key: c.name.toLowerCase().replace(/\s+/g, '_'),
          columnId: c.id,
          label: c.name
            .replace(/_id$/i, '')
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          help: '',
          isRequired: !c.nullable,
          kind: (fk ? 'foreign_key' : 'scalar_column') as 'foreign_key' | 'scalar_column',
          relatedTableOid: fk?.targetTableOid,
          fkInteractionRule: fk ? ('must_pick' as const) : undefined,
        };
      });

    const form: FormDef = {
      id,
      token,
      databaseId: params.databaseId,
      schemaOid: params.schemaOid,
      baseTableOid: params.baseTableOid,
      name: params.name.trim() || `${table.name} Form`,
      description: params.description?.trim() || null,
      publishPublic: true,
      submitButtonLabel: 'Submit',
      submitMessage: 'Thank you for submitting this form!',
      fields,
    };
    this.state.forms.push(form);
    return structuredClone(form);
  }

  public patchForm(form: FormDef): FormDef {
    const idx = this.state.forms.findIndex(
      (f) => f.databaseId === form.databaseId && f.id === form.id,
    );
    if (idx === -1) throw new Error(`Form ${form.id} not found`);
    this.state.forms[idx] = structuredClone(form);
    return structuredClone(form);
  }

  public deleteForm(databaseId: number, formId: number): void {
    this.state.forms = this.state.forms.filter(
      (f) => !(f.databaseId === databaseId && f.id === formId),
    );
  }

  public submitForm(params: {
    formToken: string;
    values: Record<string, unknown>;
  }): { record: RecordRow; message: string } {
    const form = this.state.forms.find((f) => f.token === params.formToken);
    if (!form) throw new Error('Form not found');
    const recordDef: Record<string, unknown> = {};
    for (const field of form.fields) {
      const val = params.values[field.key] ?? params.values[String(field.columnId)];
      if (field.isRequired && (val === null || val === undefined || String(val).trim() === '')) {
        throw new Error(`"${field.label}" is required`);
      }
      recordDef[String(field.columnId)] = val;
    }
    const record = this.addRecord({
      databaseId: form.databaseId,
      tableOid: form.baseTableOid,
      recordDef,
    });
    return { record, message: form.submitMessage };
  }
}
