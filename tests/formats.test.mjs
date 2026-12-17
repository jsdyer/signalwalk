import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {csvRows, parseLog, prepare, report} from '../web/model.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const registry = JSON.parse(read('../web/data/formats.json'));
const published = JSON.parse(read('../web/data/verified-formats.json'));
const fixtures = [
  {name: 'LTE', file: 'lte', columns: 30, type: 'LTE'},
  {name: 'NR', file: 'nr', columns: 30, type: 'NR'},
  {name: 'Phone state', file: 'phonestate', columns: 15, type: 'Phone'}
];

// Re-encode the same records with reversed headers and rows, a BOM, CRLF,
// and an extra all-empty row. Keep quoted commas and phone JSON intact.
function rearrange(header, rows) {
  const encode = row => [...row].reverse().map(v => '"' + v.replaceAll('"', '""') + '"').join(',');
  return '\uFEFF' + [header, Array(header.length).fill(''), ...[...rows].reverse()].map(encode).join('\r\n');
}

function assertObservations(type, log) {
  assert.equal(log.type, type);
  assert.equal(log.rejected, 1);
  const events = prepare([log]);
  assert.deepEqual(events.map(e => e.timestamp), [
    '2026-12-01T11:50:00.125Z', '2026-12-01T11:50:01.125Z', '2026-12-01T11:50:02.125Z'
  ]);
  const exported = report([events, []], [{label: 'synthetic-landmark',times: [0,0]}], 0);
  assert.deepEqual(exported.walks[0].map(row => row.seconds), [0, 1, 2]);
  assert.ok(exported.walks[0].every(row => row.record === type));
  if (type === 'Phone') {
    assert.deepEqual(exported.walks[0].map(row => row.observation), [
      'PS · LTE · HOME / SIM READY',
      'PS · LTE · reject cause 8 / Registration state unreported / SIM READY',
      'Registration state unreported / SIM READY'
    ]);
  } else {
    const lte = type === 'LTE';
    assert.deepEqual(events.map(e => e.cell), [0, 1, 2].map(i => '001-01/' + ((lte ? 12345678 : 45678901234) + i)));
    assert.ok(events.every(e => e.role === (lte ? 'PRIMARY_SERVING' : 'SECONDARY_SERVING')));
    assert.deepEqual(exported.walks[0].map(row => row.rsrpDbm), lte ? [-104,-103,null] : [-105,-102,null]);
    assert.deepEqual(exported.walks[0].map(row => row.csiRsrpDbm), lte ? [null,null,null] : [-110,-109,-112]);
    assert.deepEqual(exported.walks[0].map(row => row.servingCellChange), [false,true,true]);
  }
  assert.doesNotMatch(JSON.stringify(exported), /synthetic-|2026-12-01|001-01|00101|1234567|4567890123|12,34567|98\.12345|slot/);
  return events.length;
}

test('published format evidence matches actual synthetic imports and sanitized reports', () => {
  const formats = fixtures.map(({name, file, columns, type}) => {
    const text = read('./fixtures/' + file + '.csv');
    const version = text.match(/^# CSV Version=(\d+\.\d+\.\d+)\r?$/m)?.[1];
    assert.ok(version, name);
    const [header, ...rows] = csvRows(text);
    assert.equal(header.length, columns, name);
    assert.equal(new Set(header).size, columns);
    assert.ok(rows.every(row => row.length === columns));
    // These fixtures use exactly one physical line per record. Count input
    // independently so a CSV tokenizer regression cannot silently lose rows.
    const input = text.split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#')).length - 1;
    assert.equal(input, 4);
    assert.equal(rows.length, input);
    const log = parseLog(text);
    const recognized = assertObservations(type, log);
    assert.equal(recognized + log.rejected, input);
    assertObservations(type, parseLog(rearrange(header, rows)));
    return {name, version, rows: input, recognized, rejected: log.rejected};
  });
  assert.deepEqual(registry.formats, Object.fromEntries(formats.map(f => [f.name, f.version])));
  assert.deepEqual(published, {reviewed: registry.reviewed, formats});
});
