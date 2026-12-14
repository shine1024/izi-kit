# Changelog

사용자에게 영향을 주는 변경과 검증 내용을 간결하게 기록한다. 아직 구현하지 않은 기능은 로드맵/백로그에 둔다.

## Unreleased — 공동 개발·운영 문서 보강

- 제품 비전 및 목표, 단계별 로드맵 추가.
- 실제 환경 검증 백로그와 향후 기능 후보 분리.
- 초기 설계 결정 이력과 AI 공동 개발·운영 지침 마련.
- macOS의 /var 심볼릭 링크 때문에 npm test 6건이 실패하던 문제를 테스트 코드에서 수정(IZI-009). macOS 26.6.1, Node 25.9.0에서 9건 통과.
- 런타임 기능 변경 없음. 버전은 0.1.0 유지.

## 0.1.0 — 초기 MVP

- izi setup/init/config/update/status/doctor/remove.
- Redmine 및 Slack 공통 프로필, 프로젝트별 설정, 일감 등록·갱신·템플릿.
- Claude Code/Codex hook 기반 프로젝트 지침과 Slack lifecycle 알림.
- Git 커밋 일감 매핑 및 로컬 파일 제외.
- 설치, 실제 연동, AI 사용, 검증 가이드.
- 초기 검증: 자동 테스트 9건 통과, npm link 및 CLI 실행 확인. 실제 사내 연동과 AI 제품 lifecycle 검증은 미완료.
