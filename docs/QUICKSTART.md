# 사무실에서 실제 설치 및 연동하기

## 0. AI에게 설치 가이드를 받으면서 진행하고 싶다면

ZIP을 해제한 izi-kit 폴더에서 Claude Code 또는 Codex를 시작합니다.

```bash
cd ~/tools/izi-kit
claude
# 또는 별도 세션에서
codex
```

다음처럼 요청하면 됩니다. 이 저장소의 AGENTS.md와 CLAUDE.md는 AI가 관련 문서를 읽고 단계별로 안내하도록 구성되어 있습니다.

> izi-kit를 처음 사용하는 중이야. docs/QUICKSTART.md와 docs/AI_GUIDE.md를 읽고 내 맥북에서 사내 Redmine과 Slack을 실제 연결할 수 있도록 단계별로 안내해줘. 가능한 환경 검사는 직접 실행해줘. 비밀 입력과 실제 일감 생성, Slack 테스트 발송, Git 커밋은 내 승인 후 진행해줘.

처음에는 로컬 AI CLI를 사용해야 합니다. 원격 클라우드 에이전트는 내 맥북 Keychain 및 사내 VPN을 자동 공유하지 않습니다.

## 1. 로컬 설치 (최초 한 번)

1. 받은 izi-kit ZIP을 개인 개발 도구로 계속 보관할 위치에 압축 해제합니다. 예: ~/tools/izi-kit
2. 터미널에서 다음을 실행합니다.

```bash
cd ~/tools/izi-kit
node -v
git --version
npm test
npm link
izi --version
command -v izi
```

- Node 22.18.0 이상 필요. Node 24 LTS도 사용 가능.
- 런타임 외부 npm 패키지가 없어 npm install이 필요하지 않습니다.
- npm link는 현재 Node/npm의 전역 명령 경로에 izi를 연결합니다. EACCES가 발생하면 sudo로 무조건 재시도하지 말고 nvm/Volta 등 사용자 소유 Node 환경을 확인합니다.
- 설치 후 소스 디렉터리를 삭제/이동하지 마세요. 이동 및 Node 변경 후에는 다시 npm link 및 프로젝트별 izi update가 필요합니다.
- 회사 정책상 npm link를 허용하지 않는 경우 테스트는 node ~/tools/izi-kit/bin/izi --help 로 가능하나 AI 업무 지침은 izi 명령이 PATH에 있어야 편하게 사용됩니다.

## 2. Redmine 실제 연결 (서버별 최초 한 번)

### 2-1. 사내 Redmine 확인

- 필요 시 사내 VPN 및 방화벽 접근 확보.
- 브라우저로 Redmine 로그인.
- 관리자 설정에서 REST API가 활성화되어 있어야 합니다 (Administration > Settings > API).
- 개인 계정 페이지 (예: https://redmine.company.example/my/account)에서 API access key 확인.
- 접속 URL에는 /issues/번호 또는 /projects/프로젝트명을 포함하지 않습니다. Redmine이 /redmine 하위 경로에 설치되었다면 기본 URL에 /redmine까지 포함합니다.
- 대상 프로젝트에 일감 조회, 등록, 갱신 권한이 필요합니다. 회사 정책에 맞는 최소 권한 계정을 사용합니다.

### 2-2. 인증정보 준비

**권장 (macOS): Keychain**

macOS Keychain Access(키체인 접근)에서 로그인 키체인에 새 일반 암호 항목을 생성합니다.

| 항목 | 예시 |
|---|---|
| 이름/서비스 | izi-kit |
| 계정 | redmine:company |
| 암호 | 실제 Redmine API key |

기존 계정명과 충돌하지 않게 사용하세요. 키체인 앱 UI 또는 조직 정책이 다를 경우 아래 환경변수 방식을 사용합니다. Keychain 항목은 izi가 조회만 하므로 사용자가 직접 생성해야 합니다. 최초 조회 시 macOS 접근 허용 팝업이 나타날 수 있습니다.

**대안: 환경변수**

macOS 기본 zsh에서 비밀을 명령어 인수나 셸 기록에 남기지 않고 대화형 입력합니다.

```zsh
read -rs "IZI_REDMINE_COMPANY_TOKEN?Redmine API key: "
echo
export IZI_REDMINE_COMPANY_TOKEN
```

bash에서는 `read -rs -p "Redmine API key: " IZI_REDMINE_COMPANY_TOKEN; echo; export IZI_REDMINE_COMPANY_TOKEN`을 사용합니다.
환경변수는 현재 터미널과 자식 프로세스에만 전달됩니다. 새로운 터미널에서 다시 주입해야 합니다. API key를 AI 대화, 소스, .env, git 메시지 등에 붙여넣지 마세요.

### 2-3. 프로필 등록

```bash
izi setup
```

선택 예시:

- 서비스: Redmine
- 프로필 이름: company
- 인증정보: Keychain 또는 환경변수
- 참조: redmine:company 또는 IZI_REDMINE_COMPANY_TOKEN
- 주소: 실제 사내 Redmine HTTPS 기본 주소

izi는 ~/.izi/profiles.json에 URL과 참조만 저장합니다. Redmine 서버가 다른 경우 별도 이름으로 setup을 반복합니다.

## 3. Slack 실제 연결 (워크스페이스별 최초 한 번)

1. 사내 Slack 앱 설치 및 Bot 사용 정책을 확인합니다. 기존 승인된 봇이 있으면 권한 범위 내 재사용 가능.
2. https://api.slack.com/apps 에서 Create New App > From scratch, 앱 이름 예: IZI, 대상 Workspace 선택.
3. OAuth & Permissions > Bot Token Scopes에서 최소 chat:write 추가. 채널 목록 선택을 사용하려면 channels:read (공개), groups:read (비공개)도 필요한 범위만 추가. DM 정보 조회에는 im:read가 필요할 수 있습니다.
4. Install to Workspace / Reinstall to Workspace 후 권한 승인 및 Bot User OAuth Token(xoxb-...) 확인.
5. 테스트 채널을 선택하고 Slack에서 /invite @IZI 또는 앱 추가 메뉴로 봇을 초대합니다. 비공개 채널은 해당 채널 접근 권한이 필수입니다.
6. Keychain에 Redmine과 같은 방식으로 서비스 izi-kit, 계정 slack:company, 암호 Bot token을 등록하거나 환경변수 IZI_SLACK_COMPANY_TOKEN을 비밀 입력 후 export 합니다.
7. `izi setup` 실행 후 Slack, 프로필 company, 인증정보 참조, 표시 이름을 등록합니다.

Slack 채널 목록 조회가 정책상 불가능하면 채널 ID를 직접 입력하면 됩니다. 채널 상세의 ID 복사 기능을 이용하세요. DM은 봇이 메시지 발송 가능한 conversation ID를 직접 입력해야 하며 Bot과의 DM/앱 접근 설정에 따라 동작이 달라집니다. MVP는 직접 채널 목록과 ID 입력 방식이며 DM 자동 생성은 지원하지 않습니다.

서로 다른 Workspace라면 별도 Slack Bot Token과 프로필을 등록합니다. 앱 권한이 없으면 사내 관리자와 협의하고 해당 연동은 비활성화할 수 있습니다.

## 4. 개별 개발 프로젝트 (매 프로젝트)

```bash
cd ~/workspace/UniCARE
# 아직 Git repo가 아니라면, 필요한 경우 직접 git init
izi init
```

다음 항목을 선택합니다.

1. 프로젝트 이름
2. Claude Code, Codex 사용 여부
3. Redmine 프로필/프로젝트/기본 일감 유형 (목록 실패 시 수동)
4. Git 일감 매핑
5. Slack 프로필/채널/이벤트

이후 다음을 확인합니다.

```bash
izi status
izi doctor
git status --short
git check-ignore .izi/config.json
git check-ignore .claude/settings.local.json
git check-ignore .codex/hooks.json
```

이미 Git이 추적하는 파일은 제외되지 않습니다. izi는 추적 중인 AI hook 설정을 건너뛰고, 기존 commit-msg 또는 core.hooksPath를 덮어쓰지 않습니다. 이 경우 출력의 건너뜀 안내를 확인합니다. Git worktree의 공유 hook도 보존합니다.

Redmine 설정을 프로젝트 업무 방식에 맞추려면 `izi issue fields`와 [CONFIGURATION.md](CONFIGURATION.md)를 확인합니다. 실제 값이 아닌 단순 예시 ID를 그대로 적용하면 안 됩니다.

## 5. 실제 연결 검증

### Slack 테스트

```bash
izi test slack          # 미리보기 (발송 없음)
izi test slack --apply  # 실제 테스트 메시지 1건 발송, 사용자 승인 후
```

Slack에 “[izi] 프로젝트명 | 알림 연결 테스트”가 수신되는지 확인합니다.
의도한 채널인지 반드시 확인합니다.

### Redmine 조회

```bash
izi issue fields
izi issue show 1234     # 실제 접근 가능한 테스트용 일감 번호로 교체
```

### Redmine 생성/갱신

승인된 테스트 프로젝트에서만 진행하세요.

```bash
izi issue draft create > .izi/test-issue.json
# 에디터로 .izi/test-issue.json의 내용을 실제 테스트 내용과 필수 변수로 채웁니다.
izi issue create --file .izi/test-issue.json
# 미리보기 검사 후 실제 생성
izi issue create --file .izi/test-issue.json --apply
```

응답으로 실제 #일감 번호가 출력되며 활성 일감으로 기록됩니다. Redmine UI에서 제목, 본문, 유형, 사용자 정의 필드를 확인합니다.

```bash
izi issue draft update > .izi/test-update.json
# 파일의 summary, tests, commits 작성
izi issue update 1234 --file .izi/test-update.json
# 실제 번호로 변경한 후 승인
izi issue update 1234 --file .izi/test-update.json --apply
izi issue clear
```

테스트용 일감을 삭제하거나 상태 변경할지는 Redmine 정책에 따라 사람이 판단합니다. izi는 자동 삭제하지 않습니다.

## 6. Claude Code / Codex 자동 알림 검증

- 설정 후 이미 실행 중인 AI 세션을 닫고 프로젝트 루트에서 다시 실행.
- Claude Code: `claude` 시작 후 `/hooks`에서 설정 확인. 신뢰/승인 안내가 나타나면 내용 검토 후 사람의 승인.
- Codex CLI: `codex` 시작 후 프로젝트 신뢰 설정 확인, `/hooks`에서 새 IZI hook을 검토하고 신뢰 승인. 새 hook/변경된 hook은 재검토가 필요할 수 있음.
- 테스트 질문: “현재 프로젝트의 IZI 설정을 읽고 연결 상태를 알려줘. 외부 기록은 변경하지 마.”
- 응답이 끝난 후 Slack에서 응답 종료 알림을 확인합니다. 이 이벤트는 성공/실패 또는 작업 완료를 의미하지 않습니다.
- 권한 요청 이벤트는 실제 승인 요청이 발생해야 알림이 옵니다. izi는 승인/거부를 대신 실행하지 않습니다.
- 실제 AI 제품 버전·조직 정책에 따라 지원 이벤트가 다를 수 있습니다. /hooks에서 사용자 로컬 이벤트를 확인하고 사용할 수 없는 이벤트는 설정에서 제외합니다.

## 7. Git 일감 매핑 검증

```bash
izi issue use 1234     # 실제 대상 프로젝트의 일감 번호
izi issue active
# 사용자가 허락한 실제 변경사항을 커밋한 뒤
git log -1 --format=%B
izi issue clear
```

활성 일감이 있는 동안 일반 커밋 메시지 마지막에 refs #1234가 자동 추가됩니다. 기존 참조 중 다른 번호가 있으면 차단하며 merge/revert/fixup/squash 메시지는 건너뜁니다. 활성 일감이 없으면 참조 자동 추가 없음.

Redmine UI에서 변경 이력이 실제로 연결되려면 Redmine 측 Repository 연동 및 커밋 수집, 참조 키워드 설정이 필요합니다. izi는 Git commit message까지만 책임집니다. 커밋 push는 하지 않습니다.

## 8. 이후 작업

- 다음 프로젝트: `cd 프로젝트 && izi init`
- 연결 변경: `izi config`
- 템플릿 수정: .izi/templates/ 편집
- 입력항목 수정: .izi/config.json 편집
- 공통 코드 갱신: izi-kit 저장소 갱신 후 필요 시 `izi update`
- 제거/중단: `izi remove` (hook만 제거, 설정/템플릿 보존), 재적용은 `izi update`

## 9. 문제가 생겼을 때

| 현상 | 확인 |
|---|---|
| izi command not found | command -v izi, 현재 npm prefix/PATH, npm link 재실행 |
| Redmine 401/403 | API key 참조·VPN·REST API 활성화 및 계정 권한 |
| Redmine 422 | 서버 필수 필드·값·일감 유형·권한, izi issue fields와 웹 등록 화면 대조 |
| TLS 오류 | 회사 신뢰 CA를 적법하게 설치/Node에서 사용; TLS 검증 비활성화 금지 |
| Slack not_in_channel | 앱/봇을 채널에 초대 |
| Slack missing_scope | 앱 실제 권한 및 재설치 여부 확인 |
| Slack doctor 채널 검사만 실패 | 조회 권한이 없을 수 있음; 승인받아 테스트 발송 별도 확인 |
| AI 훅 미동작 | 재시작, 실제 지원 버전 및 /hooks 신뢰, 로컬 환경인지 확인 |
| Slack 응답 종료 알림 지연/실패 | Hook 실행 경로, Keychain 접근, VPN/네트워크, 프로세스 환경변수, izi test slack 확인 |
| Git 참조가 추가되지 않음 | 활성 일감, 기존 hook/core.hooksPath, worktree 여부 확인 |

네트워크 오류 후 일감 생성 결과가 불명확하면 무조건 재실행하지 말고 Redmine UI에서 먼저 생성 여부를 확인합니다. 동일 초안 --apply를 재실행하면 중복 생성될 수 있습니다.

공식 근거:
- Redmine REST API: https://www.redmine.org/projects/redmine/wiki/REST_Api
- Redmine 일감 API: https://www.redmine.org/projects/redmine/wiki/Rest_Issues
- Redmine 참조 키워드: https://www.redmine.org/projects/redmine/wiki/RedmineSettings
- Slack 앱 생성: https://docs.slack.dev/quickstart/
- Slack 발송: https://docs.slack.dev/reference/methods/chat.postMessage/
- Slack 채널 조회: https://docs.slack.dev/reference/methods/conversations.list/
- Claude Code settings: https://code.claude.com/docs/en/settings
- Claude Code hooks: https://code.claude.com/docs/en/hooks
- Codex hooks: https://learn.chatgpt.com/docs/hooks
- Git 로컬 제외: https://git-scm.com/docs/gitignore
