'use strict';

// Also loaded as a classic script so the tool runs from file:// without a server.
const Sheet = (() => {
  const MAX_BYTES = 8 * 1024 * 1024;
  const MAX_ROWS = 20000;
  const labels = {
    sku: '품목 코드',
    product: '상품 코드',
    name: '상품명',
    price: '판매가',
    stock: '재고 수량',
    sale: '판매 상태',
    display: '진열 상태',
    options: '옵션입력',
  };
  const names = {
    sku: ['품목코드', 'sku', 'variantsku', 'variantcode'],
    product: ['상품코드', '상품코드(쇼핑몰제공)', 'productcode', 'productid'],
    name: ['상품명', '제품명', '상품이름', 'productname', 'title', 'name'],
    price: ['판매가', '판매가격', '판매가(원)', '판매가[원]', 'price', 'saleprice', 'variantprice'],
    stock: ['재고수량', '재고', '재고량', 'stock', 'quantity', 'qty'],
    sale: ['판매상태', '판매여부', 'selling'],
    display: ['진열상태', '진열여부', 'display'],
    options: ['옵션입력', 'optioninput'],
  };
  function decode(bytes) {
    if (bytes.length > MAX_BYTES) throw Error('8MB 이하로 파일을 나눠 주세요.');
    if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
      throw Error('엑셀에서 표를 복사해 붙여넣거나 CSV로 저장해 주세요.');
    }
    const encodings =
      bytes[0] === 255 && bytes[1] === 254
        ? ['utf-16le']
        : bytes[0] === 254 && bytes[1] === 255
          ? ['utf-16be']
          : ['utf-8', 'euc-kr'];
    for (const encoding of encodings) {
      try {
        return new TextDecoder(encoding, { fatal: true }).decode(bytes);
      } catch {
        /* Try the next encoding. */
      }
    }
    throw Error('문자를 읽을 수 없습니다. CSV UTF-8로 다시 저장해 주세요.');
  }

  function parse(text) {
    if (typeof text !== 'string' || !text.trim()) throw Error('비어 있는 표입니다.');
    if (text.length > MAX_BYTES) {
      throw Error('표가 너무 큽니다. 8MB 이하로 나눠 주세요.');
    }
    if (text.includes('\0')) throw Error('텍스트 형식의 CSV 또는 TSV만 읽을 수 있습니다.');
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const first = text.split('\n', 1)[0];
    const sep = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
    const rows = [];
    let row = [],
      field = '',
      quoted = false,
      closed = false,
      index = 0;
    function push() {
      if (row.length >= 256) throw Error('열이 256개를 넘습니다. 필요한 열만 복사해 주세요.');
      row.push(field);
      field = '';
      closed = false;
    }
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === undefined) throw Error(index + 1 + '행의 닫는 큰따옴표가 없습니다.');
        if (c !== '"') field += c;
        else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === sep) push();
      else if (c === '\n' || c === undefined) {
        push();
        index++;
        if (row.length > 1 || row[0].trim()) {
          if (rows.length && row.length !== rows[0].values.length) {
            throw Error(index + '행의 열 개수가 제목 행과 다릅니다. 쉼표와 따옴표를 확인하세요.');
          }
          rows.push({ line: index, values: row });
          if (rows.length > MAX_ROWS + 1) throw Error('한 번에 2만 행까지만 검사할 수 있습니다.');
        }
        row = [];
      } else if (closed && c === ' ') continue;
      else if (!field && !closed && c === '"') quoted = true;
      else if (closed || c === '"') throw Error(index + 1 + '행의 큰따옴표 위치를 확인하세요.');
      else field += c;
    }
    if (rows.length < 2) throw Error('열 제목과 한 줄 이상의 데이터를 함께 넣어 주세요.');
    const header = rows.shift().values;
    const cols = {};
    header.forEach((value, i) => {
      const name = value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\s_-]/g, '');
      for (const [key, aliases] of Object.entries(names)) {
        if (!aliases.includes(name)) continue;
        if (key in cols)
          throw Error(labels[key] + '에 해당하는 열이 여러 개입니다. 하나만 남겨 주세요.');
        cols[key] = i;
      }
    });
    const key = 'sku' in cols ? 'sku' : 'product' in cols ? 'product' : null;
    if (!key)
      throw Error(
        '첫 줄에 상품코드, 품목코드 또는 SKU 열이 필요합니다. 자체 상품코드는 별도 항목입니다.',
      );
    const fields = Object.keys(cols).filter((k) => !['product', 'sku', 'name'].includes(k));
    const records = rows.map(({ line, values }) => {
      const r = { line };
      for (const [k, i] of Object.entries(cols)) {
        if (values[i].length > 8192) throw Error(line + '행의 ' + labels[k] + ' 값이 너무 깁니다.');
        r[k] = values[i].normalize('NFC');
      }
      r.id = r[key].trim();
      return r;
    });
    return { key, fields, records, header: header.map((h) => h.trim()), cols };
  }
  return { parse, decode, labels, MAX_BYTES };
})();
if (typeof module !== 'undefined') module.exports = Sheet;
