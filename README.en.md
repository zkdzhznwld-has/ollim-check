# OllimCheck

An offline catalog diff for sellers updating Korean online stores. Find a missing zero in a price, a duplicate identifier or a changed option group before importing a catalog. The interface and explanations are in Korean. The CLI emits stable rule IDs for automation.

[Try in your browser](https://zkdzhznwld-has.github.io/ollim-check/) · [Download the offline HTML](https://github.com/zkdzhznwld-has/ollim-check/releases/latest/download/ollim-check.html) · [한국어 설명](README.md) · [Contributing](CONTRIBUTING.md)

## Try it

Open `index.html` from the extracted repository in a modern browser. The sample contains nine edited rows and five findings. Click **내 상품표로 시작** to clear the sample. Put your proposed catalog in **수정본** and an optional baseline in **원본**. Use **파일 선택** for a CSV/TSV or **붙여넣기** for an Excel selection including headers. Expand a row for guidance. **전체 결과 CSV 저장** exports all findings, including filtered-out ones.

- Use one unique `SKU` or `product_code` per row. If both exist, SKU takes priority. Keep the same key type across the two tables.
- Recognized fields include `name` (display only), `price` (integer KRW), `stock` (integer count), `selling` and `display` (Y/N) and `option_input` (e.g. `Color{Red|Blue}//Size{S|M}`).
- UTF-8, Korean CP949 and BOM-marked UTF-16 text files up to 8 MiB, 20,000 data rows and 256 columns are supported. Excel workbooks must first be copied or exported.
- Prices changing by at least 30% are flagged by default. Zero prices are always flagged. Duplicate keys are never matched by position. An unmatched row does not imply a deletion.
- Use this tool for updates to existing catalogs. It cannot predict marketplace import behavior. It does not upload or persist your data. Exported reports contain selected catalog data.

## Automate

Node.js 20+ with full ICU. No runtime packages, API keys or package installation required.

```sh
node --test
node build.js
node cli.js examples/after.csv --before examples/before.csv --threshold 30
```

The build creates the standalone `dist/ollim-check.html`. The CLI prints JSON by default. Pass `--csv` for a review report. Exit 0 means no blocking errors, 1 means a blocking finding, and 2 means invalid input or usage. Warnings and coverage notes block only with `--strict`. The sample intentionally exits 1.

```js
const { parse, check } = require('./index.js');
const before = parse('SKU,price\nA,49000');
const after = parse('SKU,price\nA,4900');
const result = check(after, before, 30);
console.log(result.findings[0].code); // PRICE_JUMP
```

The validator checks recognized columns only. Inspect `result.fields`, `result.compared` and `result.notes` before using a report in an import pipeline. For custom rules, see [lib/check.js](lib/check.js) and [the test cases](test/ollim.test.js).

[MIT](LICENSE)
