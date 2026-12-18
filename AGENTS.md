# 전자결재 공동 작업 규칙

두 작업자와 각자의 AI는 [justincho05/electronic-approval](https://github.com/justincho05/electronic-approval)의 최신 `origin/main`에 있는 이 문서를 공통 기준으로 사용한다. 전자결재 작업은 이 저장소 안에서만 진행하고 `annecy-messenger`는 수정하지 않는다.

## 새 채팅에서 시작할 때

1. `git remote get-url origin`으로 저장소를 확인한다. 로컬에 없다면 전자결재 저장소를 별도 폴더에 복제한다. 기존 작업이 있으면 `git status --short --branch`로 확인하고 미커밋 변경을 보존한다.
2. `git fetch origin main` 후 `git show origin/main:AGENTS.md`와 `git show origin/main:README.md`를 읽는다. 이전 대화의 기억에 의존하지 않는다.
3. 현재 인증된 GitHub 계정을 확인한다. GitHub CLI에서는 `gh api user --jq .login`을 쓴다. 저장소 소유자나 커밋 작성자만 보고 담당자를 추정하지 않는다. 계정이 불분명하면 어느 계정으로 작업할지 사용자에게 확인한다.
4. 열린 PR의 변경 파일과 진행 중인 작업을 확인한다. 수정 전에 사용자에게 담당 구역, 변경할 파일, 공통 영역에 미치는 영향을 짧게 알린다. 상대방 PC의 미공유 변경은 GitHub에서 보이지 않는다.

## 담당 구역

| GitHub 계정 | 담당 기능 | 주로 수정하는 파일 |
| --- | --- | --- |
| `justincho05` | 근태·연차·휴가, 출장·외근 신청, 근무시간변경, 근무일대체 | `js/forms/attendance.js`, `js/forms/workday.js`, `css/workday.css` |
| `justincho05` | 근태 캘린더, 근태 상신취소 | `js/attendance.js`, `js/calendar.js`, `js/attendance-cancel.js`, `css/attendance.css` |
| `go6613` | 지출결의서, 품의서, 지출·정산 및 증빙 | `js/forms/finance.js` |
| `go6613` | 출장·외근 결과보고서, 업무협조전, 시말서, 기타 보고서 | `js/forms/reports.js` |

담당은 기능 단위로 구분한다. 출장·외근 **신청서**는 `justincho05`, 출장·외근 **결과보고서**는 `go6613`이 맡는다. 근태 상신취소는 `justincho05`가 맡고, 모든 양식에 적용되는 상신·회수·승인·반려 절차는 함께 협의한다.

## 공통 영역과 충돌 예방

- 메인 화면, 결재선, 조직도, 공통 결재 로직, 저장 구조, 서버·DB 및 연동 설계는 두 사람이 협의한다. 상대 구역이나 담당이 정해지지 않은 기능은 임의로 수정하지 않는다.
- `index.html`, `js/forms/registry.js`, `js/forms/special.js`, `js/store.js`, `js/submission.js`, `js/workflow.js`, 공통 CSS 등은 여러 기능에 영향을 준다. [파일 안내](./README.md)를 참고해 수정 전에 영향 범위를 알린다. 두 작업이 겹치면 담당자, 수정할 함수·구간, 병합 순서를 먼저 정하고 합의한 부분만 바꾼다.
- 새 기능은 가능하면 기능별 JS·CSS로 분리한다. 기존 화면과 동작을 유지하고, 양식 ID가 바뀌지 않도록 새 양식을 배열 끝에 추가한다. 기존 브라우저 저장 키와 문서 형식의 호환성을 유지한다.
- 충돌이 생기면 사용자에게 파일과 충돌 내용을 알리고 양쪽 변경을 보존한다. 의도가 불분명한 부분은 합의 후 해결한다. 강제 푸시, 강제 초기화, 상대방 변경 삭제로 해결하지 않는다.

## 작업부터 병합까지

1. 최신 `origin/main`에서 작업별로 `feature/`, `fix/`, `chore/` 중 하나로 시작하는 브랜치를 만든다. `main`에 직접 푸시하지 않는다.
2. 요청한 범위만 수정한다. PR을 올리기 전 원격 변경을 다시 확인하고, 이미 공유한 브랜치에는 최신 `origin/main`을 병합해 반영한다.
3. 저장소 루트에서 `node --test tests/smoke.test.mjs`와 `git diff --check origin/main`을 실행한다. 화면이나 기능을 바꿨다면 브라우저에서 가상 문서로 변경한 흐름과 기존 동작을 확인한다.
4. 작업 브랜치를 푸시하고 PR에 담당 구역, 변경 사항, 공통 파일 영향, 검증 결과, 데이터·배포 영향, 충돌 해결 여부를 적는다. 최신 `main` 반영과 PR 최종 커밋의 GitHub `test` 성공을 확인한 뒤 squash 방식으로 병합한다. 검사 실패를 우회하지 않는다.
5. 병합 후 로컬 `main`을 `git pull --ff-only origin main`으로 동기화하고 `HEAD`와 `origin/main`이 같은지 확인한다. PR 링크와 확인 결과를 사용자에게 알린다.

이 저장소는 공개되어 있다. 실제 직원 정보, 회사 업무 문서·화면 캡처, 첨부파일, 비밀번호·인증 토큰·키, 로컬 저장 데이터는 커밋하거나 PR에 올리지 않는다. 배포와 사내 시스템 연동은 별도 요청으로 진행한다.
