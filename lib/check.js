'use strict';

const Ollim = (() => {
  const { labels } = typeof module === 'undefined' ? Sheet : require('./sheet.js');
  const severity = { error: '오류', warn: '주의', info: '변경' };
  const show = (v) => v || '빈칸';
  function number(v) {
    v = v.trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v)) return null;
    const n = Number(v.replace(/,/g, ''));
    return Number.isSafeInteger(n) ? n : null;
  }
  function groups(input) {
    if (!input.trim()) return [];
    const out = [];
    const names = new Set();
    for (const part of input.split('//')) {
      const match = /^([^{}|]+)\{([^{}]+)\}$/.exec(part.trim());
      if (!match) return null;
      const name = match[1].trim();
      const values = match[2].split('|').map((s) => s.trim());
      if (!name || names.has(name) || values.includes('') || values.length !== new Set(values).size)
        return null;
      names.add(name);
      out.push({ name, values });
    }
    return out;
  }
  function index(sheet) {
    const map = new Map();
    if (sheet)
      for (const r of sheet.records) {
        if (!r.id) continue;
        if (!map.has(r.id)) map.set(r.id, []);
        map.get(r.id).push(r);
      }
    return map;
  }

  // Only one-to-one matches are safe to compare. Never infer identity by row order.
  function check(after, before = null, threshold = 30) {
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100)
      throw Error('가격 변동 기준은 1~100 사이의 정수로 설정하세요.');
    if (before && before.key !== after.key)
      throw Error('두 표의 기준 코드가 다릅니다. 품목 코드 또는 상품 코드 열을 일치시켜 주세요.');
    const a = index(after),
      b = index(before);
    const findings = [],
      notes = [];
    const add = (r, level, code, title, detail, fix, source = '수정본') => {
      findings.push({
        source,
        line: r.line,
        id: r.id,
        name: r.name || '',
        level,
        code,
        title,
        detail,
        fix,
      });
    };
    const fields = after.fields;
    const shared = fields.filter((k) => before?.fields.includes(k));
    if (!fields.length)
      notes.push(
        '코드만 검사했습니다. 판매가, 재고수량, 판매 상태, 진열 상태, 옵션입력 열을 인식하지 못했습니다.',
      );
    if (before) {
      const diff = [...new Set([...fields, ...before.fields])].filter((k) => !shared.includes(k));
      if (diff.length)
        notes.push('한쪽에만 있어 비교하지 못한 열 · ' + diff.map((k) => labels[k]).join(', '));
      for (const r of before.records) {
        if (!r.id)
          add(
            r,
            'warn',
            'BASE_EMPTY',
            '원본 코드 누락',
            '수정본과 연결할 수 없는 행입니다.',
            '원본 코드를 확인하세요.',
            '원본',
          );
        else if (b.get(r.id).length > 1 && b.get(r.id)[0] === r) {
          add(
            r,
            'warn',
            'BASE_DUP',
            '원본 코드 중복',
            b.get(r.id).length + '건이 있어 비교를 건너뛰었습니다.',
            '원본의 동일한 코드를 확인하세요.',
            '원본',
          );
        } else if (!a.has(r.id) && b.get(r.id).length === 1) {
          add(
            r,
            'info',
            'BASE_ONLY',
            '원본에만 있음',
            '수정본에 같은 코드가 없습니다.',
            '일부 상품만 수정했다면 정상일 수 있습니다.',
            '원본',
          );
        }
      }
    }
    let matched = 0;
    for (const r of after.records) {
      const duplicates = a.get(r.id);
      if (!r.id)
        add(
          r,
          'error',
          'MISSING_ID',
          '코드 누락',
          '기존 상품과 연결할 수 없습니다.',
          '기존 상품 수정 시 원래 코드를 채우세요. 신규 등록용 빈칸은 별도로 검토하세요.',
        );
      if (r[after.key] !== r.id)
        add(
          r,
          'warn',
          'SPACE',
          '코드 앞뒤 공백',
          '앞뒤 공백을 뺀 코드로 검사했습니다.',
          '원본을 대조한 뒤 불필요한 공백을 지우세요.',
        );
      if (/^\d+(?:\.\d+)?e[+-]?\d+$/i.test(r.id))
        add(
          r,
          'warn',
          'EXPONENT',
          '코드가 지수 표기 형식입니다.',
          r.id,
          '엑셀에서 코드를 텍스트로 불러온 뒤 원본과 비교하세요.',
        );
      if (duplicates?.length > 1 && duplicates[0] === r) {
        const lines = duplicates
          .slice(0, 8)
          .map((s) => s.line + '행')
          .join(', ');
        add(
          r,
          'error',
          'DUPLICATE',
          '코드 중복',
          lines +
            (duplicates.length > 8 ? ' 외 ' + (duplicates.length - 8) + '곳' : '') +
            '에 같은 코드가 있습니다.',
          '각 행의 코드를 확인하세요. 이 코드의 변경 비교는 생략했습니다.',
        );
      }
      const old = duplicates?.length === 1 && b.get(r.id)?.length === 1 ? b.get(r.id)[0] : null;
      if (old) matched++;
      if (before && r.id && !b.has(r.id) && duplicates.length === 1) {
        add(
          r,
          'info',
          'AFTER_ONLY',
          '수정본에만 있음',
          '원본에 같은 코드가 없습니다.',
          '신규 항목인지, 코드의 앞자리 0이 사라졌는지 확인하세요.',
        );
      }
      if (old && r.product && old.product && r.product.trim() !== old.product.trim()) {
        add(
          r,
          'warn',
          'PARENT',
          '품목의 상품 코드 변경',
          old.product + ' → ' + r.product,
          '품목이 올바른 상품에 연결되어 있는지 확인하세요.',
        );
      }
      for (const k of fields) {
        const label = labels[k];
        const current = r[k].trim();
        const prev = old && shared.includes(k) ? old[k].trim() : undefined;
        const changed = prev !== undefined && current !== prev;
        if (k === 'price' || k === 'stock') {
          const value = number(current);
          const prior = prev === undefined ? null : number(prev);
          const unit = k === 'price' ? '원' : '개';
          const fmt = (x) => x.toLocaleString('ko-KR') + unit;
          if (value === null) {
            add(
              r,
              'error',
              k === 'price' ? 'PRICE_INVALID' : 'STOCK_INVALID',
              label + ' 형식 확인',
              show(current),
              '국내 원화·수량 기준으로 0 이상의 정수를 입력하세요.',
            );
            continue;
          }
          if (prev !== undefined && prior === null) {
            add(
              r,
              'warn',
              'BASE_INVALID',
              '원본 ' + label + ' 확인',
              show(prev) + ' → ' + fmt(value),
              '원본이 숫자가 아니어서 변동 폭을 계산하지 못했습니다.',
            );
          }
          const detail = prior === null ? fmt(value) : fmt(prior) + ' → ' + fmt(value);
          if (k === 'price' && value === 0) {
            add(r, 'warn', 'ZERO_PRICE', '판매가 0원', detail, '증정품 등 의도한 가격인지 확인하세요.');
          } else if (value !== prior && prior !== null) {
            if (k === 'price') {
              const pct = prior > 0 ? (Math.abs(value - prior) * 100) / prior : null;
              const big = pct !== null && pct >= threshold;
              const dir = value < prior ? '인하' : '인상';
              const title = big ? '판매가 ' + Number(pct.toFixed(1)) + '% ' + dir : '판매가 변경';
              add(
                r,
                big ? 'warn' : 'info',
                big ? 'PRICE_JUMP' : 'PRICE_CHANGE',
                title,
                detail,
                big ? '가격의 자릿수와 할인율을 확인하세요.' : '예정한 판매가와 대조하세요.',
              );
            } else {
              add(
                r,
                value === 0 ? 'warn' : 'info',
                'STOCK_CHANGE',
                value === 0 ? '재고가 0개로 변경됨' : '재고 수량 변경',
                detail,
                '실제 판매 가능한 수량과 대조하세요.',
              );
            }
          }
        } else if (k === 'options') {
          const next = groups(current);
          if (next === null) {
            add(
              r,
              'warn',
              'OPTION_FORMAT',
              '옵션 형식 확인',
              show(current),
              '색상{검정|흰색}//크기{S|M} 형식과 중복값을 확인하세요.',
            );
          } else if (changed) {
            const previous = groups(prev);
            const counts = (xs) => xs.map((x) => x.values.length).join(' × ') || '없음';
            if (previous && counts(previous) !== counts(next)) {
              add(
                r,
                'warn',
                'OPTION_SIZE',
                '옵션 개수 변경',
                '옵션별 값 개수 ' + counts(previous) + ' → ' + counts(next),
                show(prev) +
                  ' → ' +
                  show(current) +
                  ' · 카페24 옵션 수정 시 품목 코드와 재고가 초기화될 수 있습니다. 수정 전 원본을 보관하세요.',
              );
            } else {
              add(
                r,
                'warn',
                'OPTION_EDIT',
                '옵션 내용 또는 순서 변경',
                show(prev) + ' → ' + show(current),
                '품목별 재고와 옵션 순서가 맞는지 확인하세요.',
              );
            }
          }
        } else if (['sale', 'display'].includes(k)) {
          if (!['Y', 'N'].includes(current))
            add(
              r,
              'warn',
              'FLAG_FORMAT',
              label + ' 확인',
              show(current),
              'Y 또는 N으로 설정하는 양식인지 확인하세요.',
            );
          else if (changed)
            add(
              r,
              'warn',
              'FLAG_CHANGE',
              label + ' 변경',
              show(prev) + ' → ' + current,
              '판매 및 노출 설정을 확인하세요.',
            );
        }
      }
    }
    if (before && !matched) notes.push('일대일로 연결된 코드가 없어 변경 전후 비교를 하지 못했습니다.');
    const counts = { error: 0, warn: 0, info: 0 };
    findings.forEach((f) => counts[f.level]++);
    const order = Object.keys(counts);
    findings.sort((x, y) => order.indexOf(x.level) - order.indexOf(y.level) || x.line - y.line);
    return {
      rows: after.records.length,
      matched,
      key: labels[after.key],
      fields: fields.map((k) => labels[k]),
      compared: shared.map((k) => labels[k]),
      counts,
      notes,
      findings,
    };
  }
  function report(result) {
    const header = ['구분', '파일', '행', '코드', '상품명', '점검 항목', '내용', '확인 방법', '규칙'];
    const rows = result.findings.map((f) => [
      severity[f.level],
      f.source,
      f.line,
      f.id,
      f.name,
      f.title,
      f.detail,
      f.fix,
      f.code,
    ]);
    const cell = (value) => {
      let s = String(value).replace(/[\u0000-\u001f]/g, ' ');
      if (/^[\s\uFEFF]*[=+\-@＝＋－＠]/.test(s) || /^0\d+$/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return '\uFEFF' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  return { check, report, severity, groups };
})();
if (typeof module !== 'undefined') module.exports = Ollim;
