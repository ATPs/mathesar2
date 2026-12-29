export type ColumnDataType =
  | 'integer'
  | 'numeric'
  | 'text'
  | 'boolean'
  | 'date'
  | 'timestamp'
  | 'email'
  | 'uri'
  | 'money';

export type CellValue = string | number | boolean | null;

export interface DatabaseInfo {
  id: number;
  name: string;
  nickname: string | null;
  host: string;
  port: number;
  schemaCount?: number;
}

export interface SchemaInfo {
  oid: number;
  databaseId: number;
  name: string;
  description: string | null;
  tableCount: number;
}

export interface ColumnInfo {
  id: number; // attnum
  name: string;
  type: ColumnDataType;
  nullable: boolean;
  primaryKey: boolean;
  description: string | null;
  defaultValue: string | null;
}

export interface ForeignKeyConstraint {
  oid: number;
  name: string;
  sourceTableOid: number;
  sourceColumnId: number;
  targetTableOid: number;
  targetColumnId: number;
}

export interface TableInfo {
  oid: number;
  schemaOid: number;
  databaseId: number;
  name: string;
  description: string | null;
  type: 'table' | 'view';
  columns: ColumnInfo[];
  recordSummaryTemplate: (string | number)[];
  rowCount: number;
}

export type RecordRow = Record<string, CellValue>;

export type FilterOperator =
  | 'contains_case_insensitive'
  | 'equal'
  | 'not_equal'
  | 'greater'
  | 'lesser'
  | 'starts_with_case_insensitive'
  | 'null'
  | 'not_null';

export interface FilterRule {
  id: string;
  columnId: number;
  operator: FilterOperator;
  value: string;
}

export interface SortEntry {
  attnum: number;
  direction: 'asc' | 'desc';
}

export interface RecordGroup {
  key: string;
  value: CellValue;
  displayValue: string;
  count: number;
  resultIndices: number[];
}

export interface RecordsListResponse {
  count: number;
  results: RecordRow[];
  recordSummaries: Record<string, string>;
  linkedRecordSummaries: Record<string, Record<string, string>>;
  groups: RecordGroup[] | null;
}

export interface JoinableLink {
  constraintOid: number;
  direction: 'outgoing' | 'incoming';
  sourceColumnId: number;
  sourceColumnName: string;
  targetTableOid: number;
  targetTableName: string;
  targetColumnId: number;
  targetColumnName: string;
}

export interface RelatedRecordsSection {
  tableOid: number;
  tableName: string;
  referencingColumnId: number;
  referencingColumnName: string;
  columns: ColumnInfo[];
  records: RecordRow[];
  linkedRecordSummaries: Record<string, Record<string, string>>;
  totalCount: number;
}

export interface RecordDetailResponse {
  record: RecordRow;
  summary: string;
  table: TableInfo;
  foreignKeys: ForeignKeyConstraint[];
  linkedRecordSummaries: Record<string, Record<string, string>>;
  relatedRecords: RelatedRecordsSection[];
}

export interface ExplorationColumn {
  alias: string;
  displayName: string;
  sourceTableOid: number;
  sourceColumnId: number;
  viaConstraintOid?: number;
  isAggregated?: boolean;
}

export interface ExplorationSummarization {
  groupByAlias: string;
  aggregations: {
    inputAlias: string;
    outputAlias: string;
    fn: 'count' | 'sum' | 'mean' | 'min' | 'max' | 'list';
  }[];
}

export interface ExplorationDef {
  id: number;
  databaseId: number;
  schemaOid: number;
  name: string;
  description: string | null;
  baseTableOid: number;
  columns: ExplorationColumn[];
  filters: FilterRule[];
  sort: { alias: string; direction: 'asc' | 'desc' }[];
  summarization: ExplorationSummarization | null;
}

export interface ExplorationRunResult {
  columns: { alias: string; displayName: string; type: ColumnDataType | 'array' }[];
  rows: Record<string, CellValue | string[]>[];
  totalCount: number;
}

export type FkInteractionRule = 'must_pick' | 'can_pick_or_create' | 'must_create';

export interface FormFieldDef {
  key: string;
  columnId: number;
  label: string;
  help: string;
  isRequired: boolean;
  kind: 'scalar_column' | 'foreign_key';
  relatedTableOid?: number;
  fkInteractionRule?: FkInteractionRule;
}

export interface FormDef {
  id: number;
  token: string;
  databaseId: number;
  schemaOid: number;
  baseTableOid: number;
  name: string;
  description: string | null;
  publishPublic: boolean;
  submitButtonLabel: string;
  submitMessage: string;
  fields: FormFieldDef[];
}

export interface RpcRequest {
  jsonrpc: '2.0';
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
}

export interface RpcResponse<T = unknown> {
  jsonrpc: '2.0';
  id: number | string;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}
