'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls = '', text = '') => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const icon = (name) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  };
  const names = { before: '원본', after: '수정본' };
  const state = { before: null, after: null };
  const pending = { before: 0, after: 0 };
  const perPage = 40;
  let example = true,
    target,
    result,
    filter = 'all',
    page = 0;
  const label = (side, fileName, table) => ({ fileName, table, side });
  function setDemo(on) {
    example = on;
    for (const side of Object.keys(state)) {
      pending[side]++;
      state[side] = on ? label(side, '예시_' + names[side] + '.csv', Sheet.parse(demo[side])) : null;
    }
    $('error').hidden = true;
    $('threshold').value = '30';
    refresh();
  }
  function explainError(host, message) {
    // Keep the fixed survey link independent of the input, error and current URL.
    const link = $('surveyLink').cloneNode(false);
    link.removeAttribute('id');
    link.className = 'trouble-link';
    link.textContent = '여기서 막혔어요 ↗';
    const help = el('span', 'trouble');
    help.append(link, el('span', '', '선택형 설문 · 상품표와 오류 내용은 전송하지 않습니다.'));
    host.replaceChildren(document.createTextNode(message), help);
  }
  function problem(message) {
    explainError($('error'), message);
    $('error').hidden = false;
  }
  function commit(side, entry) {
    if (example) {
      state.after = state.before = null;
      example = false;
    }
    pending[side]++;
    state[side] = entry;
    refresh();
  }
  async function load(side, file) {
    if (!file) return;
    const run = ++pending[side];
    try {
      if (!/\.(csv|tsv|txt)$/i.test(file.name))
        throw Error('CSV·TSV 파일을 선택하거나 엑셀에서 표를 복사해 붙여넣어 주세요.');
      if (file.size > Sheet.MAX_BYTES) throw Error('8MB 이하로 파일을 나눠 주세요.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (pending[side] !== run) return;
      const table = Sheet.parse(Sheet.decode(bytes));
      commit(side, label(side, file.name, table));
    } catch (err) {
      if (pending[side] !== run) return;
      commit(side, null);
      problem(
        names[side] + '을 불러오지 못했습니다. ' + err.message + ' 아래에는 불러온 표만 반영됩니다.',
      );
    }
  }
  function input(side) {
    const entry = state[side];
    const box = el('section', 'drop' + (entry ? '' : ' unset'));
    box.setAttribute('aria-label', names[side]);
    const top = el('div', 'filetitle');
    const heading = el('strong', '', names[side]);
    heading.append(el('small', '', side === 'after' ? '필수' : '비교할 때 선택'));
    top.append(heading);
    if (entry && !example) {
      const clear = el('button', 'quiet', '제거');
      clear.setAttribute('aria-label', names[side] + ' 제거');
      clear.onclick = () => commit(side, null);
      top.append(clear);
    }
    const row = el('div', 'file');
    const tile = el('div', 'tile');
    tile.append(icon(entry ? 'sheet' : 'plus'));
    const info = el('div');
    const name = el('b', '', entry?.fileName || '여기에 파일을 놓으세요');
    name.title = name.textContent;
    const count = entry
      ? entry.table.records.length.toLocaleString('ko-KR') +
        '행 · ' +
        Sheet.labels[entry.table.key] +
        ' 기준'
      : 'CSV, TSV 또는 엑셀 표 복사';
    info.append(name, el('small', '', count));
    row.append(tile, info);
    if (!example) {
      const select = el('input');
      select.type = 'file';
      select.accept = '.csv,.tsv,.txt';
      select.hidden = true;
      select.id = side;
      select.onchange = () => load(side, select.files[0]);
      const button = el('button', '', entry ? '다른 파일' : '파일 선택');
      button.setAttribute('aria-label', names[side] + ' 파일 선택');
      button.onclick = () => select.click();
      const paste = el('button', '', '붙여넣기');
      paste.prepend(icon('copy'));
      paste.setAttribute('aria-label', names[side] + ' 붙여넣기');
      paste.onclick = () => {
        target = side;
        $('text').value = '';
        $('pasteTitle').textContent = names[side] + ' 붙여넣기';
        $('pasteError').textContent = '';
        $('paste').showModal();
        $('text').focus();
      };
      row.append(select, button, paste);
    }
    box.append(top, row);
    box.ondragover = (e) => {
      e.preventDefault();
      box.classList.add('over');
    };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = (e) => {
      e.preventDefault();
      box.classList.remove('over');
      if (e.dataTransfer.files.length !== 1)
        return problem('원본과 수정본을 한 파일씩 각각 넣어 주세요.');
      load(side, e.dataTransfer.files[0]);
    };
    return box;
  }
  function refresh() {
    $('headerNote').textContent = '';
    $('headerFallback').hidden = true;
    $('tag').hidden = !example;
    $('reset').hidden = example || !(state.after || state.before);
    $('toggle').textContent = example ? '내 상품표로 시작' : '예시 보기';
    if (example) $('toggle').append(icon('right'));
    $('hint').textContent = example
      ? '아래 예시에서 49,000원이 4,900원으로 바뀐 상품을 눌러 보세요. 가입 없이 무료로 검사합니다.'
      : '수정본은 필수입니다. 원본도 넣으면 같은 코드의 가격과 옵션 변화를 비교합니다.';
    $('inputs').replaceChildren(input('before'), input('after'));
    $('error').hidden = $('notes').hidden = true;
    $('results').hidden = true;
    $('empty').hidden = !!state.after;
    $('meta').textContent = '';
    $('list').replaceChildren();
    $('notes').textContent = '';
    $('error').textContent = '';
    $('scope').textContent = '';
    $('query').value = '';
    $('download').disabled = true;
    $('threshold').disabled = !(state.before && state.after);
    page = 0;
    filter = 'all';
    result = null;
    if (!state.after) return;
    try {
      result = Ollim.check(state.after.table, state.before?.table, Number($('threshold').value));
    } catch (err) {
      problem(err.message);
      return;
    }
    $('results').hidden = false;
    $('meta').textContent =
      '수정본 ' +
      result.rows.toLocaleString('ko-KR') +
      '행 검사  ·  ' +
      (state.before ? result.matched.toLocaleString('ko-KR') + '행 일대일 비교' : '원본 없이 단독 검사');
    $('total').textContent = result.findings.length.toLocaleString('ko-KR') + '건';
    $('scope').textContent =
      '검사한 열  ·  ' +
      [result.key, ...result.fields].join(', ') +
      '   /   상품명은 식별용입니다. 행 번호는 제목을 1행으로 계산합니다.';
    $('notes').hidden = !result.notes.length;
    $('notes').textContent = result.notes.join('  /  ');
    $('download').disabled = !result.findings.length;
    tabs();
    render();
  }
  function tabs() {
    const host = $('tabs');
    host.replaceChildren();
    for (const [k, text] of Object.entries({ all: '전체', ...Ollim.severity })) {
      const button = el('button', '', text);
      button.append(el('span', '', String(k === 'all' ? result.findings.length : result.counts[k])));
      button.setAttribute('aria-pressed', String(k === filter));
      button.onclick = () => {
        filter = k;
        for (const btn of host.children) btn.setAttribute('aria-pressed', String(btn === button));
        page = 0;
        render();
      };
      host.append(button);
    }
  }
  function finding(f) {
    const details = el('details');
    const row = el('summary', 'grid');
    const item = el('span', '', f.name || '상품명 없음');
    item.append(el('small', '', f.id || '코드 없음'));
    row.append(
      el('span', 'badge ' + f.level, Ollim.severity[f.level]),
      el('span', 'location', f.source + ' ' + f.line + '행'),
      item,
      el('strong', '', f.title),
      el('span', 'value', f.detail),
      icon('right'),
    );
    const fix = el('div', 'fix');
    fix.append(el('b', '', '확인 방법'), document.createTextNode(f.fix));
    details.append(row, fix);
    return details;
  }
  function render() {
    if (!result) return;
    const q = $('query').value.toLowerCase().trim();
    const items = result.findings.filter(
      (f) =>
        (filter === 'all' || filter === f.level) &&
        (!q || [f.id, f.name, f.title, f.detail, f.code].join(' ').toLowerCase().includes(q)),
    );
    const rows = items.slice(page * perPage, (page + 1) * perPage);
    $('list').replaceChildren(...rows.map(finding));
    if (!items.length)
      $('list').append(
        el(
          'div',
          'nothing',
          result.findings.length
            ? '조건에 맞는 결과가 없습니다.'
            : '인식한 열에서 점검 항목이 발견되지 않았습니다.',
        ),
      );
    $('pager').hidden = items.length <= perPage;
    $('page').textContent = page + 1 + ' / ' + Math.ceil(items.length / perPage);
    $('next').disabled = (page + 1) * perPage >= items.length;
    $('prev').disabled = !page;
  }
  $('prev').onclick = () => {
    page--;
    render();
    $('title').scrollIntoView();
  };
  $('next').onclick = () => {
    page++;
    render();
    $('title').scrollIntoView();
  };
  $('query').oninput = () => {
    page = 0;
    render();
  };
  $('threshold').onchange = refresh;
  $('toggle').onclick = () => {
    if (!example && (state.before || state.after) && !confirm('현재 표를 지우고 예시를 보시겠습니까?'))
      return;
    setDemo(!example);
  };
  $('reset').onclick = () => setDemo(false);
  $('copyHeader').onclick = async () => {
    const headers = '상품코드\t상품명\t판매가\t옵션입력\t판매상태\t진열상태';
    const fallback = $('headerFallback');
    try {
      await navigator.clipboard.writeText(headers);
      fallback.hidden = true;
      $('headerNote').textContent = '새 엑셀 시트의 A1에 붙여넣고, 두 번째 행부터 데이터를 채우세요.';
    } catch {
      fallback.value = headers;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      $('headerNote').textContent = '아래 제목 행을 직접 복사해 새 엑셀 시트의 A1에 붙여넣으세요.';
    }
  };
  $('apply').onclick = () => {
    try {
      if (new TextEncoder().encode($('text').value).length > Sheet.MAX_BYTES)
        throw Error('8MB 이하로 표를 나눠 주세요.');
      const table = Sheet.parse($('text').value);
      commit(target, label(target, '붙여넣은 ' + names[target], table));
      $('paste').close();
    } catch (err) {
      explainError($('pasteError'), err.message);
    }
  };
  $('text').addEventListener('input', () => $('pasteError').replaceChildren());
  $('paste').onclose = () => {
    $('text').value = '';
    $('pasteError').textContent = '';
  };
  $('cancel').onclick = () => $('paste').close();
  $('help').onclick = () => $('guide').showModal();
  $('close').onclick = () => $('guide').close();
  let resetShare;
  $('share').onclick = async () => {
    try {
      // Share only the fixed public URL, never the current location or table contents.
      await navigator.clipboard.writeText($('shareText').value);
      $('share').textContent = '링크 복사 완료';
      clearTimeout(resetShare);
      resetShare = setTimeout(() => $('share').replaceChildren(icon('copy'), '링크 복사'), 2400);
    } catch {
      $('shareFallback').showModal();
      $('shareText').select();
    }
  };
  $('shareClose').onclick = () => $('shareFallback').close();
  $('download').onclick = () => {
    if (!result?.findings.length) return;
    const url = URL.createObjectURL(
      new Blob([Ollim.report(result)], { type: 'text/csv;charset=utf-8' }),
    );
    const link = el('a');
    link.href = url;
    link.download = (example ? '예시_' : '') + '올림체크_검사결과.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  for (const event of ['dragover', 'drop']) window.addEventListener(event, (e) => e.preventDefault());
  setDemo(location.hash !== '#start');
})();
