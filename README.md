# izi-kit (이지)

**Easy Setup. Easy Workflow.**

개인 AI 개발환경 셋업 및 업무 연동 도구. Claude Code와 Codex CLI를 쓰는 로컬 Git 프로젝트에 Redmine, Slack, 커밋 일감 매핑을 선택적으로 설치합니다.

## 시작하기

1. [실제 설치 및 연동 가이드](docs/QUICKSTART.md) — 사무실에서 최초 사용 시 이 문서부터 확인.
2. [Claude Code·Codex 대화형 사용 가이드](docs/AI_GUIDE.md) — AI에게 설정, 점검, 개발 지원을 요청하는 예문과 운영 정책.
3. [프로젝트별 Redmine·Slack 설정](docs/CONFIGURATION.md) — 입력항목, 필수 변수, 본문 템플릿 예시.
4. [검증 및 제약사항](docs/VALIDATION.md) — 자동 테스트 결과와 실제 연동 체크리스트.
5. [제품 로드맵](ROADMAP.md) — 장기 목표, 향후 방향과 아이디어.
6. [개발·운영 백로그](BACKLOG.md) — 실제 검증 작업 및 향후 개선 후보.
7. [AI 공동 개발·운영 방식](docs/DEVELOPMENT_WORKFLOW.md) — izi-kit 자체를 Claude Code와 Codex로 계속 개발하는 절차.
8. [설계 결정 이력](docs/DECISIONS.md) 및 [변경 이력](CHANGELOG.md).

## 빠른 설치

macOS 또는 Linux, **Node.js 22.18.0 이상**과 Git 필요. ZIP을 해제한 후 개인 도구 보관 폴더로 옮기고 실행합니다.

```bash
cd ~/tools/izi-kit
node --version
npm test
npm link
izi --version
izi setup  # Redmine 프로필
izi setup  # Slack 프로필
cd ~/workspace/your-project
izi init
izi doctor
```

외부 npm 패키지가 없으며 TypeScript는 Node 내장 타입 제거 기능으로 실행합니다. 현재 버전은 로컬 소스 디렉터리를 npm link로 설치하는 방식입니다(NPM 레지스트리 배포용 빌드는 없음).

## 구조

```text
izi-kit/
  bin/izi                   # CLI 진입점
  src/
    cli.ts                  # 명령어, 대화형 설정
    api.ts                  # Redmine/Slack API 클라이언트
    credentials.ts          # 환경변수/Keychain 비밀 참조
    files.ts                # 설정, 로컬 Git 제외, 템플릿
    issues.ts               # 일감 생성·갱신 및 유효성 검사
    project.ts              # AI/Git hook 생성 및 이벤트 처리
    types.ts
  examples/                 # 모의 설정/초안
  docs/
  ROADMAP.md                # 제품 비전, 목표 및 방향
  BACKLOG.md                # 개발·운영 과제와 아이디어
  CHANGELOG.md              # 버전 및 변경 이력
  AGENTS.md                 # Codex 공동 개발 및 사용 지침
  CLAUDE.md                 # Claude Code 공동 개발 및 사용 지침
  test/
```

공통 기능은 설치한 izi-kit 경로에 존재합니다. 각 개발 프로젝트에는 다음 파일만 로컬로 생성하거나 기존 파일에 IZI hook 항목만 추가합니다.

```text
project/
  .izi/config.json
  .izi/state.json
  .izi/templates/
  .claude/settings.local.json       (Claude 선택 시)
  .codex/hooks.json                 (Codex 선택 시)
  .git/hooks/commit-msg             (Git 선택 시, 기존 hook 없을 때)
  .git/info/exclude                 (개인용 파일 제외)
```

공통 프로필은 ~/.izi/profiles.json에 위치하며 API key/token 값은 저장하지 않습니다. 비밀은 환경변수 또는 macOS Keychain에서 조회합니다. AI 정책은 SessionStart hook으로 제공하며 기존 AGENTS.md/CLAUDE.md를 수정하지 않습니다.

## 명령어

| 명령 | 역할 |
|---|---|
| izi setup | 공통 Redmine/Slack 프로필 등록·변경 |
| izi init | 프로젝트 연결 대상 및 기능 선택 |
| izi config | 프로젝트 연결 변경, 기존 필드 설정 보존 |
| izi update | 현재 버전의 hook 재적용, 기존 템플릿 유지 |
| izi status | 프로젝트 설정 및 활성 일감 확인 |
| izi doctor | 읽기 전용 API/템플릿 검사 |
| izi remove | izi 관리 hook만 해제, 설정·템플릿 보존 |
| izi issue fields | Redmine 프로젝트 입력항목 메타데이터 조회 |
| izi issue show/use/clear | 일감 확인/활성화/해제 |
| izi issue create/update | 일감 미리보기 및 명시적 --apply 실행 |
| izi test slack | 테스트 메시지 미리보기/명시적 --apply 발송 |

## MVP 범위

- 프로젝트별 연동 프로필과 데이터 입력 정책, 템플릿, Git 참조 설정
- Slack AI lifecycle 알림: 응답 종료(기본), 권한 요청, 요청 시작
- Git commit-msg hook: 명시적으로 활성화한 일감 참조 자동 추가
- Claude Code 및 Codex 로컬 훅 기반 지침 주입 및 Slack 자동 알림
- 기존 공유 Git 파일, 기존 Git hook, 인증정보 보호
- 비포함: MCP 서버, 실제 작업 성공 판정, Slack 양방향 명령, GUI, 클라우드 에이전트 연결, 자동 토큰 발급

설치된 코드 경로/Node 경로를 옮기거나 바꾸면 각 프로젝트에서 izi update가 필요합니다.
