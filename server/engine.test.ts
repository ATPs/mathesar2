import test from 'node:test';
import assert from 'node:assert/strict';
import { MathesarEngine } from './engine';

test('seeded showcase database contains 3 schemas and linked records', () => {
  const engine = new MathesarEngine();
  const dbs = engine.listDatabases();
  assert.equal(dbs.length, 1);
  assert.equal(dbs[0].nickname, 'Mathesar Showcase');

  const schemas = engine.listSchemas(1);
  assert.deepEqual(
    schemas.map((s) => s.name),
    ['Library Management', 'Ice Cream Employee Management', 'Bike Shop'],
  );

  const timesheets = engine.listRecords({ databaseId: 1, tableOid: 2003, limit: 50 });
  assert.equal(timesheets.count, 17);
  assert.equal(timesheets.linkedRecordSummaries['2']['19'], 'Kelli Turner');
});

test('filtering, sorting, and grouping records work accurately', () => {
  const engine = new MathesarEngine();

  // Filter Timesheets by linked employee summary name
  const filtered = engine.listRecords({
    databaseId: 1,
    tableOid: 2003,
    filters: [
      { id: 'f1', columnId: 2, operator: 'contains_case_insensitive', value: 'Kelli' },
    ],
  });
  assert.equal(filtered.count, 3);

  // Filter Books by Page Count > 400 and sort descending
  const longBooks = engine.listRecords({
    databaseId: 1,
    tableOid: 1004,
    filters: [{ id: 'f2', columnId: 5, operator: 'greater', value: '400' }],
    order: [{ attnum: 5, direction: 'desc' }],
  });
  assert.equal(longBooks.count, 3);
  assert.equal(longBooks.results[0]['2'], 'The Fifth Season');

  // Group Timesheets by employee_id
  const grouped = engine.listRecords({
    databaseId: 1,
    tableOid: 2003,
    groupByColumnId: 2,
  });
  assert.ok(grouped.groups && grouped.groups.length > 0);
  const kelliGroup = grouped.groups?.find((g) => g.displayValue === 'Kelli Turner');
  assert.equal(kelliGroup?.count, 3);
});

test('record CRUD, column creation, and foreign key linking mutate state properly', () => {
  const engine = new MathesarEngine();

  const added = engine.addRecord({
    databaseId: 1,
    tableOid: 2001,
    recordDef: { '2': 'Jordan Lee', '3': 'Lead Scooper', '4': 'jordan@example.com' },
  });
  assert.equal(added['1'], 21);
  assert.equal(added['2'], 'Jordan Lee');

  const patched = engine.patchRecord({
    databaseId: 1,
    tableOid: 2001,
    recordId: 21,
    recordDef: { '3': 'Store Supervisor' },
  });
  assert.equal(patched['3'], 'Store Supervisor');

  const col = engine.addColumn({
    databaseId: 1,
    tableOid: 2001,
    name: 'hourly_rate',
    type: 'money',
  });
  assert.equal(col.name, 'hourly_rate');

  const { constraint } = engine.addForeignKeyLink({
    databaseId: 1,
    sourceTableOid: 1004,
    targetTableOid: 1003,
    columnName: 'media_format_id',
  });
  assert.equal(constraint.targetTableOid, 1003);

  const deleted = engine.deleteRecords({
    databaseId: 1,
    tableOid: 2001,
    recordIds: [21],
  });
  assert.deepEqual(deleted, [21]);
});

test('record detail returns incoming related records', () => {
  const engine = new MathesarEngine();
  const detail = engine.getRecordDetail({
    databaseId: 1,
    tableOid: 1005, // Items
    recordId: 1, // 2989-356B-A9F0-91F6
  });
  assert.equal(detail.summary, '2989-356B-A9F0-91F6');
  assert.equal(detail.linkedRecordSummaries['5']['1'], 'Black Powder War');
  assert.equal(detail.relatedRecords.length, 1);
  assert.equal(detail.relatedRecords[0].tableName, 'Checkouts');
  assert.equal(detail.relatedRecords[0].totalCount, 7);
});

test('data explorer executes joins and summarization', () => {
  const engine = new MathesarEngine();
  const exp = engine.getExploration(1, 1); // Customer requests
  const result = engine.runExploration({
    databaseId: 1,
    baseTableOid: exp.baseTableOid,
    columns: exp.columns,
    sort: exp.sort,
  });
  assert.equal(result.totalCount, 12);
  const alexis = result.rows.find((r) => r.first_name === 'Alexis');
  assert.ok(alexis);
  assert.ok(Array.isArray(alexis?.requests));
  assert.equal((alexis?.requests as string[])[0], 'Bike makes a clicking noise while pedaling uphill.');

  // Summarization test on Books by Media
  const summaryRes = engine.runExploration({
    databaseId: 1,
    baseTableOid: 1004,
    columns: [
      { alias: 'media', displayName: 'Media', sourceTableOid: 1004, sourceColumnId: 4 },
      { alias: 'pages', displayName: 'Page Count', sourceTableOid: 1004, sourceColumnId: 5 },
    ],
    summarization: {
      groupByAlias: 'media',
      aggregations: [{ inputAlias: 'pages', outputAlias: 'Total Pages', fn: 'sum' }],
    },
  });
  assert.equal(summaryRes.totalCount, 2);
  const hardcover = summaryRes.rows.find((r) => r.media === 'Hardcover');
  assert.equal(hardcover?.count, 5);
});

test('form submission validates required fields and inserts into base table', () => {
  const engine = new MathesarEngine();
  const before = engine.listRecords({ databaseId: 1, tableOid: 3005 }).count;

  assert.throws(() => {
    engine.submitForm({
      formToken: 'bike-service-requests-form',
      values: { customer_id: 1 },
    });
  }, /is required/);

  const submitted = engine.submitForm({
    formToken: 'bike-service-requests-form',
    values: {
      customer_id: 1,
      equipment_id: 2,
      mechanic_id: 1,
      request_description: 'Replace rear derailleur cable.',
      cost: 48.5,
    },
  });
  assert.equal(submitted.record['5'], 'Replace rear derailleur cable.');
  const after = engine.listRecords({ databaseId: 1, tableOid: 3005 }).count;
  assert.equal(after, before + 1);
});
