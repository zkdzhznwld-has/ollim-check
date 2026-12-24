'use strict';
const byId = id => document.getElementById(id);
const amount = text => /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text) &&
  Number(text.replaceAll(',', '')) <= 99999999999 ? Number(text.replaceAll(',', '')) : null;
const money = n => n.toLocaleString('ko-KR') + '원';
function calculate() {
  const price = amount(byId('base').value.trim());
  const pct = byId('rate').value.trim();
  const final = byId('entered').value.trim();
  const entered = amount(final);
  const show = (target, saved, delta, tip, warn=false) => {
    byId('answer').classList.toggle('warn', warn);
    for (const [id,value] of Object.entries({expected:target,saved,delta,tip})) byId(id).textContent = value;
  };
  if (!price || !/^\d{1,3}(?:\.\d{1,2})?$/.test(pct) || Number(pct)>100)
    return show('입력 대기', '', '정상가와 할인율을 확인해 주세요.', '정상가는 1원 이상 11자리까지, 할인율은 0~100% 사이 소수 둘째 자리까지 입력하세요.');
  const basis = Math.round(Number(pct)*100);
  const expected = Math.round(price*(10000-basis)/10000);
  const target = money(expected), saved = '할인액 ' + money(price-expected);
  if (!final) return show(target,saved,'판매가를 입력하면 차이를 보여 드립니다.','');
  if (entered===null) return show(target,saved,'입력한 판매가를 확인하세요.','0원 이상 11자리까지 원 단위로 입력하세요.',true);
  if (entered===expected) return show(target,saved,'입력한 판매가와 일치합니다.','');
  const delta = '예상보다 ' + money(Math.abs(entered-expected)) + (entered < expected ? ' 낮습니다.' : ' 높습니다.');
  const change = (Math.abs(price-entered)/price*100).toLocaleString('ko-KR',{maximumFractionDigits:2});
  const actual = price===entered ? '정상가와 같습니다.' : '실제로는 ' + change + (price>entered?'% 할인입니다.':'% 인상입니다.');
  const hint = price-expected===entered ? ' 할인액을 판매가 칸에 적었는지 확인하세요.' : ' 금액과 자릿수를 다시 확인하세요.';
  show(target,saved,delta,actual+hint,true);
}
for (const id of ['base','rate','entered']) byId(id).addEventListener('input', () => {
  byId('heading').textContent='내 가격';
  byId('clear').textContent='모두 지우기';
  calculate();
});
byId('clear').onclick=()=>{
  for (const id of ['base','rate','entered']) byId(id).value='';
  byId('base').dispatchEvent(new Event('input'));
  byId('base').focus();
};
calculate();
