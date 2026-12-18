'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n').trim();
const sample = { before: read('examples/before.csv'), after: read('examples/after.csv') };
const demo = 'const demo = ' + JSON.stringify(sample).replace(/</g, '\\u003c') + ';\n';
fs.writeFileSync(path.join(__dirname, 'web/demo.js'), demo);
const html = read('index.html')
  .replace('<html lang="ko">', () => '<!--\n' + read('LICENSE') + '\n-->\n<html lang="ko">')
  .replace(
    '<link rel="stylesheet" href="web/style.css">',
    () => '<style>\n' + read('web/style.css') + '\n</style>',
  )
  .replace(
    /<script src="([\w./-]+)"><\/script>/g,
    (_, file) => '<script>\n' + read(file) + '\n</script>',
  );
const dist = path.join(__dirname, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'ollim-check.html'), html + '\n');
