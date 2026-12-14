# 검증 결과 및 MVP 제한

## 자동 검증

Node 24.x 및 Git 환경에서 npm test 실행. 자동 테스트 9건 통과. 2026-12-14 macOS 26.6.1, Node 25.9.0에서도 테스트 임시 경로 수정(IZI-009) 후 9건 통과.

- 로컬 설치/update/remove, 중복 hook 제거, 기존 설정 및 템플릿 보존
- Git 추적 AI 설정 및 기존 commit-msg hook 보호
- Redmine 사용자 정의 필드 및 템플릿 렌더링/검증
- 실제 임시 Git 저장소 커밋과 일감 번호 매핑, 중복/충돌 검사
- Slack 알림 메시지 의미 검증
- Redmine API 요청/페이지네이션 모의 클라이언트
- Slack API 요청/논리 오류 모의 클라이언트
- CLI 비대화형 셋업, dry-run, Git 제외 처리, 제거
- Slack 채널 목록 GET 및 cursor pagination 모의 클라이언트

SessionStart hook은 임시 Git 저장소에서 실제 shell 명령으로 실행해 JSON 응답이 생성되는 것도 확인했다. Claude Code/Codex 제품 내 hook lifecycle 실행 및 실제 사내 서비스 호출 검증은 수행하지 않았다.

## 사무실에서 검증할 항목

- [ ] macOS Node 22.18 이상 및 npm link
- [ ] Keychain 접근 또는 환경변수
- [ ] 사내 VPN/Redmine API 활성화 및 프로젝트 조회
- [ ] 실제 서버의 일감 필수 항목 및 커스텀 필드 확인
- [ ] Redmine 테스트 일감 생성/갱신 (미리보기 & 승인)
- [ ] Slack 앱 권한 및 대상 채널 초대
- [ ] Slack 테스트 메시지 실제 수신 (승인)
- [ ] Claude Code hook 이벤트 수신
- [ ] Codex /hooks 신뢰 및 자동 이벤트 수신
- [ ] 사용자 승인받은 커밋의 refs #번호
- [ ] Redmine 측 저장소 연동과 변경 이력 표시
- [ ] git status, Git 제외 및 기존 파일 보존 확인

## 알려진 제한 및 설계 결정

1. Node 22.18+ native TypeScript, 외부 의존성 없음. 프로젝트 설정은 YAML 대신 JSON. 템플릿 엔진은 단순 변수 치환.
2. macOS/Linux 로컬 CLI 기준. Windows, 원격 클라우드 에이전트, GUI, MCP는 이 버전 미포함.
3. Keychain 등록은 사용자가 직접 수행. Linux는 환경변수 참조. 실제 인증값은 파일에 저장하지 않는다.
4. Hook은 단말의 Node와 설치 디렉터리 절대경로를 참조하므로 경로 변경 시 izi update 필요.
5. Claude Code/Codex hook은 실행 제품 버전과 정책에 따라 다름. Codex 신뢰 승인 필요. 기존 tracked hook 구성은 건너뛰므로 자동 알림/정책 주입이 일부 프로젝트에서 적용되지 않을 수 있다.
6. Slack Stop은 응답 종료 이벤트이며 실제 작업 성패는 판단하지 않는다. API 실패는 hook stderr로 기록하고 AI 흐름을 강제로 종료하지 않는다. 네트워크 타임아웃 최대 12초, hook 제한 20초. 자동 발송 재시도 및 중복 제거 없음.
7. Git 활성 일감 정책: 명시적으로 연결한 일감 하나만 참조. 작업 종료 후 clear 필요. 셋업 시 기존 Git hook 또는 core.hooksPath나 linked worktree를 발견하면 보존한다.
8. Redmine 필드 API는 권한과 서버 버전에 따름. 실제 서버의 required field/role/workflow 제약은 완전히 자동 탐지하지 않는다. 오류 시 응답 코드 확인 후 Redmine UI에서 원인을 확인한다.
9. API 쓰기 명령은 기본 dry-run. --apply에 별도 토큰 기반 승인 검증은 없으므로 AI 지침과 사용자 승인 절차에 의존한다. 실제 등록 요청 후 네트워크 응답 유실 시 중복 생성 방지를 위해 서버에서 생성 여부 확인.
10. izi remove는 소유 hook만 제거하고 설정 및 템플릿을 보존한다. 대상 프로젝트의 .git/info/exclude 역시 안전을 위해 보존한다.
