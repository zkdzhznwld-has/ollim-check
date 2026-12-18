'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parse, decode, check, report, groups, MAX_BYTES } = require('..');
const example = (file) =>
  parse(readFileSync(path.join(__dirname, '../examples/', file + '.csv'), 'utf8'));
const run = (a, b, t) => check(parse(a), b ? parse(b) : null, t);
const codes = (...args) => run(...args).findings.map((f) => f.code);
const price = (n) => '상품 코드,판매가\nA,' + n;
const opt = (s) => '상품코드,옵션입력\nA,' + s;
test('sample reports the five expected differences', () => {
  const result = check(example('after'), example('before'));
  assert.deepEqual(result.counts, { error: 1, warn: 3, info: 1 });
  assert.equal(result.matched, 7);
  assert.equal(result.rows, 9);
  assert.deepEqual(
    result.findings.map((r) => r.code),
    ['DUPLICATE', 'PRICE_JUMP', 'OPTION_SIZE', 'FLAG_CHANGE', 'PRICE_CHANGE'],
  );
});
test('BOM, embedded commas, escaped quotes and line breaks', () => {
  const s = parse(
    '\uFEFF상품 코드,상품명,판매가\r\n001,"큰 ""가방"",\r\n검정","19,000"\r\n\r\n003,양말,100',
  );
  assert.equal(s.records[0].name, '큰 "가방",\n검정');
  assert.equal(s.records[1].line, 4);
  assert.equal(s.records[0].id, '001');
  assert.equal(check(s).findings.length, 0);
});
test('CP949 and UTF-16LE with BOM decode', () => {
  const bytes = Buffer.from('bbf3c7b0c4dab5e52cc6c7b8c5b0a10a303030372c313030', 'hex');
  assert.equal(parse(decode(bytes)).records[0].id, '0007');
  assert.equal(decode(Buffer.from('\uFEFF' + price(10), 'utf16le')), price(10));
});
test('binary workbooks and oversized files fail explicitly', () => {
  assert.throws(() => decode(Uint8Array.of(0x50, 0x4b, 3, 4)), /엑셀/);
  assert.throws(() => decode(new Uint8Array(MAX_BYTES + 1)), /8MB/);
  assert.throws(() => parse('SKU\n1\u0000'), /텍스트/);
});
test('rejects malformed or ambiguous tables', () => {
  for (const str of [
    '',
    'a,b\n1,2',
    '상품코드,판매가\nA,"123',
    'sku,price\nX,2,3',
    'sku,price,판매가\nA,1,2',
    'SKU\n"X"Y',
    'SKU\n',
  ]) {
    assert.throws(() => parse(str));
  }
});
test('handles a pasted TSV, quotes and grouped won', () => {
  assert.deepEqual(codes('상품 코드\t판매가\nA\t12,000', price(12000)), []);
  assert.deepEqual(codes('SKU;Price\nA;1000'), []);
});
test('arbitrary-precision IDs are kept as text and rows can move', () => {
  const h = 'sku,price\n',
    id = '0001234567890123456789';
  assert.deepEqual(codes(h + id + ',200\nA,300', h + 'A,300\n' + id + ',200'), []);
  assert.deepEqual(codes(h + '01,100', h + '1,100'), ['BASE_ONLY', 'AFTER_ONLY']);
});
test('dedicated variant ID outranks product and custom codes', () => {
  const sheet = parse('상품코드,자체 상품 코드,품목 코드,판매가\nA,C,V1,100\nA,C,V2,200');
  assert.equal(sheet.key, 'sku');
  assert.equal(check(sheet).findings.length, 0);
  assert.throws(() => parse('자체상품코드,판매가\nA,500'), /별도/);
  assert.throws(() => run('sku,price\na,100', price(100)), /다릅니다/);
});
test('ambiguous matches never create invented price changes', () => {
  const double = '상품코드,판매가\nA,300\nA,400';
  assert.deepEqual(codes(double, price(100)), ['DUPLICATE']);
  assert.deepEqual(codes(price(100), double), ['BASE_DUP']);
  assert.equal(run(double, price(100)).matched, 0);
});
test('blank, padded, and exponential codes are visible', () => {
  assert.deepEqual(codes('SKU,stock\n,1\n A ,2\n1.23E+10,0'), ['MISSING_ID', 'SPACE', 'EXPONENT']);
});
test('threshold is inclusive and adjustable', () => {
  assert.deepEqual(codes(price(70), price(100)), ['PRICE_JUMP']);
  assert.deepEqual(codes(price(130), price(100)), ['PRICE_JUMP']);
  assert.deepEqual(codes(price(130), price(100), 31), ['PRICE_CHANGE']);
  assert.throws(() => run(price(100), price(10), 0), /기준/);
  assert.throws(() => run(price(100), price(10), NaN), /기준/);
});
test('no division by zero or silent coercion of blank values', () => {
  assert.deepEqual(codes(price(100), price(0)), ['PRICE_CHANGE']);
  assert.deepEqual(codes(price(0), price(200)), ['ZERO_PRICE']);
  for (const n of ['', '-1', '100.2', '1e4', '"1,10"', '9007199254740992'])
    assert.deepEqual(codes(price(n)), ['PRICE_INVALID']);
  assert.deepEqual(codes(price(20), price('')), ['BASE_INVALID']);
});
test('quantity and Y/N flags', () => {
  const h = 'SKU,재고 수량,판매 상태,진열 여부\nA,';
  assert.deepEqual(codes(h + '0,N,Y', h + '5,Y,Y'), ['STOCK_CHANGE', 'FLAG_CHANGE']);
  assert.deepEqual(codes(h + '-1,?,N'), ['STOCK_INVALID', 'FLAG_FORMAT']);
});
test('distinguishes option cardinality, ordering and malformed input', () => {
  const base = opt('색상{흰색|검정}//크기{S|M}');
  assert.deepEqual(codes(opt('색상{흰색}//크기{S|M}'), base), ['OPTION_SIZE']);
  assert.deepEqual(codes(opt('색상{검정|흰색}//크기{S|M}'), base), ['OPTION_EDIT']);
  assert.deepEqual(codes(opt(''), base), ['OPTION_SIZE']);
  for (const bad of ['색상{흰색|흰색}', '색상{}', '색상{A}//색상{B}', '색상{A|}', '색상'])
    assert.equal(groups(bad), null);
  assert.deepEqual(codes(opt('색상{검정||흰색}')), ['OPTION_FORMAT']);
});
test('missing fields and unmatched rows are disclosed', () => {
  assert.ok(run('sku\nB', 'sku,price\nA,90').notes.length >= 2);
  assert.equal(run('sku,price\nB,100', 'sku,price\nA,100').matched, 0);
});
test('report neutralizes leading formula characters, tabs and quote boundaries', () => {
  const csv = report(run('sku,name,price\n"=1+1","  @SUM(0)",0\n"001","a""b",0'));
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=1+1"'));
  assert.ok(csv.includes('"\'  @SUM(0)"'));
  assert.ok(csv.includes('"\'001"'));
  assert.ok(csv.includes('"a""b"'));
});
test('limit is 20,000 data records', () => {
  const rows = 'SKU,price\n' + Array.from({ length: 20000 }, (_, i) => i + ',1').join('\n');
  assert.equal(run(rows).rows, 20000);
  assert.throws(() => parse(rows + '\nZ,2'), /2만/);
});
test('CLI produces JSON, CSV and distinct exit codes', () => {
  const cli = (...args) =>
    spawnSync(process.execPath, ['cli.js', ...args], {
      encoding: 'utf8',
      cwd: path.join(__dirname, '..'),
    });
  const before = 'examples/before.csv',
    after = 'examples/after.csv';
  assert.equal(cli(before).status, 0);
  const result = cli(after, '-b', before);
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).counts.warn, 3);
  assert.ok(cli(after, '--csv').stdout.includes('DUPLICATE'));
  assert.equal(cli('--help').status, 0);
  assert.equal(cli().status, 2);
  assert.equal(cli(before, '-t', '150').status, 2);
});
