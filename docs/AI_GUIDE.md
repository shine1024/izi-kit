# Claude Code 및 Codex 사용 가이드

## 1. 초기 설치 및 연결 지원 받기

izi-kit 자체 디렉터리를 AI에서 열고 다음 프롬프트를 사용합니다.

> README.md, docs/QUICKSTART.md, docs/CONFIGURATION.md를 읽고 현재 PC의 Node/Git/izi 설치 여부를 점검한 다음 사내 Redmine과 Slack을 연결하도록 안내해줘. 비밀은 내게 터미널 또는 Keychain에서 직접 입력하라고 안내하고 절대 채팅으로 요청하지 마. 회사 API는 읽기 검사를 먼저 하고, 실제 기록 작성과 Slack 테스트 발송은 내 승인 이후에만 진행해.

AI가 실행할 수 있는 비대화형 검사는 먼저 실행하고, izi setup/init/config 같은 대화형 선택은 사람이 로컬 터미널에서 진행할 수 있도록 단계별로 안내합니다.

## 2. 프로젝트 초기화 가이드

목표 프로젝트 루트에서 AI를 시작하거나 셋업 가이드 세션에 해당 경로를 알려줍니다.

> 이 프로젝트에 izi-kit를 적용하려고 해. izi status와 git status부터 확인하고, 기존 AI 설정과 Git 파일을 보호하면서 Redmine 프로젝트와 Slack 채널을 선택하도록 안내해줘. 기존 hook이 있다면 변경하지 말고 충돌 상황을 설명해줘. 초기화 후 명시적인 읽기 전용 점검을 수행해.

설정 후 AI 프로세스를 재시작합니다. Codex에서는 /hooks로 신뢰해야 합니다. 자동 SessionStart hook은 프로젝트의 IZI 업무 정책을 AI에 불러옵니다. 훅이 없다면 다음 프롬프트로 직접 알려줍니다.

> .izi/config.json과 .izi/templates/ 아래의 프로젝트 정책을 읽고 작업에 적용해줘. repo에 있는 기존 AGENTS.md/CLAUDE.md도 그대로 준수해. izi --help를 참고해.

## 3. Redmine 입력항목 및 업무 템플릿 커스터마이징

> izi issue fields 명령으로 현재 프로젝트에서 사용 가능한 tracker, 상태, 우선순위, 사용자 정의 필드를 읽기 전용으로 확인해줘. 기존 .izi/config.json과 템플릿을 검토하고, 내가 업무 기록에 사용하는 입력항목과 템플릿을 질문해줘. 변경안은 먼저 보여주고 내가 승인하면 로컬 파일만 수정해줘. 실제 일감은 등록하지 마.

AI에게 실제 Redmine 등록 UI의 필수 항목을 알려주거나 스크린샷을 제공할 수 있습니다. API로 조회한 필드 메타데이터만으로 모든 서버 검증 규칙을 확정하지 않습니다.

## 4. 기존 일감 기반 작업 예시

> Redmine #1234를 기준으로 작업할게. 현재 프로젝트 일감인지 확인하고 활성화해줘. 요구사항을 분석하고 작업 계획을 먼저 보여줘. 내가 승인하면 개발과 테스트를 진행하고, 커밋 메시지에 일감 번호를 연결해줘. 실제 커밋은 내 승인 후 실행하고, 작업 결과에 대한 Redmine 갱신 초안을 보여준 뒤 승인하면 갱신해줘. 끝나면 활성 일감을 해제해.

AI 흐름:
1. izi issue show 1234 / izi issue use 1234 (조회·로컬 상태)
2. 요구사항 분석 / 코드 수정 / 테스트
3. 사용자가 커밋을 승인하면 실제 git commit (로컬 훅 또는 직접 refs #1234)
4. .izi/issue-update-draft.json 작성 및 izi issue update 1234 --file ... 미리보기
5. 사용자가 명시적으로 승인하면 --apply로 Redmine 갱신
6. izi issue clear (활성 일감 해제)
7. Slack은 설정한 AI lifecycle hook이 자동 처리. 별도 notify 명령을 매번 실행하지 않음.

## 5. 새 일감 등록 후 작업하는 예시

> 사용자 관리 화면에 검색 기능을 추가할 거야. 현재 프로젝트의 Redmine 입력항목과 등록 본문 템플릿으로 신규 일감 초안을 작성하고 미리보기를 보여줘. 내가 승인하면 일감을 생성하고 활성화해줘. 이후 계획 확인, 개발, 테스트, 커밋 및 일감 결과 정리 순으로 진행하되 실제 커밋·Redmine 갱신도 각각 승인받아 진행해.

일감 등록 명령의 예시:
```bash
izi issue create --file .izi/issue-create-draft.json
# 승인 이후에만
izi issue create --file .izi/issue-create-draft.json --apply
```

변경이 실패하거나 응답이 유실되면 신규 일감 번호/Redmine UI를 확인하기 전 --apply를 반복하지 않습니다.

## 6. 실제 알림 확인

> 현재 프로젝트에서 Slack 자동 알림이 어떤 이벤트로 구성되어 있는지 확인해줘. izi doctor로 읽기 검사를 하고, 실제 테스트 메시지를 전송할 채널 ID와 메시지의 미리보기만 우선 보여줘. 내가 승인하면 izi test slack --apply로 한 번만 전송해줘.

실제 lifecycle 훅 테스트는 별개입니다. 설정 후 AI 도구를 재시작하고 일반 질문을 한 번 전송한 뒤 Slack을 확인합니다.
자동 Stop 메시지는 AI가 답변을 끝냈다는 사실만 전달합니다. 코드 테스트의 성공, 커밋/push, 실제 일감 완료를 증명하지 않습니다.

## 7. 연결 문제 해결 요청

> Slack 알림이 오지 않아. 현재 izi status, izi doctor, .claude/settings.local.json 또는 .codex/hooks.json을 검사해줘. 내 비밀은 출력하지 말고, 자동 훅이 등록되었는지, 채널 접근 권한과 신뢰 설정을 확인할 수 있는 방법을 안내해줘. 실제 테스트 발송은 승인받고 한 번만 해.

## 8. AI 이용 시 주의 사항

- 키나 토큰을 출력/기록하지 않는다. Keychain 암호/환경변수는 사용자가 안전한 로컬 UI를 통해 입력.
- 개발 프로젝트에 .izi, 로컬 AI 설정, 비밀을 Git 커밋하지 않는다.
- 공유 설정 및 기존 hook을 무단 수정하지 않는다.
- 명시적 사용자 승인 없는 커밋, push, Redmine 쓰기, 테스트 Slack 발송은 금지.
- 설정된 이벤트 Slack 알림은 사용자가 셋업에서 활성화한 자동 동작으로 보고, 같은 이벤트를 AI가 다시 보내지 않는다.
- 실제 개발 실패/성공이나 Redmine 완료 상태를 임의로 판단하지 않는다.
- izi-kit 자체의 AGENTS.md와 CLAUDE.md는 도구 가이드 역할이며, 대상 프로젝트의 공유 지침은 변경하지 않는다.
