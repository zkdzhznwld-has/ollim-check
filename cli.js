#!/usr/bin/env node
'use strict';
const { readFileSync, statSync } = require('node:fs');
const { parseArgs } = require('node:util');
const { check, parse, decode, report, MAX_BYTES } = require('./index.js');
function load(path) {
  const info = statSync(path);
  if (!info.isFile() || info.size > MAX_BYTES) throw Error('Expected a regular file of up to 8 MiB.');
  return parse(decode(readFileSync(path)));
}
function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      before: { type: 'string', short: 'b' },
      threshold: { type: 'string', short: 't', default: '30' },
      csv: { type: 'boolean' },
      strict: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const usage = 'node cli.js after.csv [--before before.csv] [--threshold 30] [--strict] [--csv]';
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length !== 1 || values.before === '') throw Error(usage);
  const out = check(
    load(positionals[0]),
    values.before ? load(values.before) : null,
    Number(values.threshold),
  );
  if (values.csv) {
    process.stdout.write(report(out));
    for (const note of out.notes) console.error(note);
  } else console.log(JSON.stringify(out, null, 2));
  if (out.counts.error || (values.strict && (out.counts.warn || out.notes.length))) process.exitCode = 1;
}
try {
  main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
