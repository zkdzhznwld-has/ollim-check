# 올림체크에 참여하기

실제 파일 없이도 오류를 재현할 수 있습니다. 새 이슈에 **가상의 열 제목과 데이터 두세 줄**을 적어 주세요. 고객 정보, 실제 매출·가격표, 계정 정보, 회사 내부 자료, 파일 원본은 올리지 마세요.

1. 사용한 브라우저 또는 Node.js 버전, CSV·TSV·붙여넣기 중 사용한 방식을 알려 주세요.
2. 기대한 동작과 실제 결과를 구분해 주세요. 원본과 수정본을 비교했다면 두 표를 모두 가상 데이터로 바꿔 주세요.
3. 코드를 수정했다면 재현 테스트를 추가하고 `node --test`를 실행해 주세요. 화면 변경은 `node build.js` 후 단일 파일에서도 확인하세요.
4. 예시가 바뀌면 `build.js`가 만든 `web/demo.js`도 포함하세요. `dist`와 실제 판매 자료는 제외하세요.

**English** — Issues and pull requests are welcome in Korean or English. Please include minimal synthetic inputs, steps to reproduce, and expected versus actual behavior. Never attach confidential catalogs or personal data. Add a regression test, run `node --test`, then run `node build.js` and check the standalone HTML file. Avoid network access and telemetry in browser code.
