# 프로젝트별 설정 및 템플릿

## 설정의 위치

- ~/.izi/profiles.json : 공통 서버/워크스페이스와 인증 참조
- <프로젝트>/.izi/config.json : 프로젝트의 연동 대상 및 정책
- <프로젝트>/.izi/templates/ : 프로젝트별 본문
- <프로젝트>/.izi/state.json : 명시적으로 활성화한 일감 및 설치 상태
- <프로젝트>/.git/info/exclude : 로컬 Git 제외 목록

프로젝트 파일은 Git에 올리지 않습니다. 팀 공통 설정이 필요한 경우 별도로 합의하여 관리합니다.

## Redmine 입력항목 설정

izi issue fields로 프로젝트, 적용 tracker, custom field, category, status, priority, membership 메타데이터를 조회할 수 있습니다. 서버/API 버전 및 권한에 따라 반환 항목이 일부 누락될 수 있고 필수 필드 규칙, 가능한 값/워크플로우 전체는 웹 등록 화면과 서버 관리자 정책도 확인해야 합니다.

.izi/config.json에서 redmine 객체를 편집합니다. 아래 숫자는 예시입니다. 실제 ID 확인 후 교체하세요.

```json
{
  "enabled": true,
  "profile": "company",
  "project_id": "unicare",
  "create_fields": {
    "tracker_id": 2,
    "status_id": 1,
    "priority_id": 4,
    "assigned_to_id": "{{assignee_id}}",
    "custom_fields": [
      {"id": 15, "value": "{{department}}"},
      {"id": 16, "value": "신규개발"}
    ]
  },
  "update_fields": {},
  "required_variables": [
    "subject", "background", "requirements", "acceptance_criteria",
    "assignee_id", "department"
  ],
  "subject_template": "[{{project}}] {{subject}}",
  "create_template": "issue-create.md",
  "update_template": "issue-update.md"
}
```

- create_fields / update_fields: Redmine API에 전달하는 필드 기본값 또는 변수 매핑. 프로젝트 ID와 제목/본문/노트는 IZI 설정을 우선합니다.
- required_variables: 생성 초안에 있어야 할 변수 이름. 템플릿 참조 변수도 빠지면 미리보기 단계에서 오류가 발생합니다.
- 템플릿: 단순 {{variable}} 치환. 배열·숫자·불리언 변수는 필드 값 전체가 단일 변수일 때 원래 JSON 타입 보존. 반복문/조건문/HTML 변환은 미지원.
- update_fields 기본값은 빈 객체. 상태/담당자 등을 변경하려면 사용자가 요구하는 경우 의도적으로 지정합니다.
- custom_fields의 값은 실제 서버가 요구하는 유형/가능한 값으로 지정. 공통 사용자 정의 필드 목록은 관리자 권한이 필요할 수 있습니다.
- project_id는 숫자 ID 또는 identifier, 쓰기 시 숫자 ID로 확인 후 등록합니다.

### 등록 본문 템플릿

.izi/templates/issue-create.md

```markdown
## 업무 배경
{{background}}

## 요구사항
{{requirements}}

## 완료 조건
{{acceptance_criteria}}

## 담당 그룹
{{department}}
```

AI가 만드는 JSON 초안 예시:

```json
{
  "subject": "사용자 관리 기능 개발",
  "background": "관리 업무 편의성 개선",
  "requirements": "사용자 검색 및 목록 조회",
  "acceptance_criteria": "목록 및 검색 테스트 통과",
  "assignee_id": 17,
  "department": "WEB"
}
```

초안은 .izi/ 내부에 저장하고 미리보기 후 승인 시 --apply를 실행합니다.

### 갱신 본문 템플릿

.izi/templates/issue-update.md

```markdown
## 작업 결과
{{summary}}

## 테스트
{{tests}}

## 커밋
{{commits}}
```

필수 변수를 바꾸고 싶다면 템플릿과 초안을 같이 수정합니다. 갱신 시 update_fields에 project_id를 넣을 수 없습니다.

### Slack 알림 정책

```json
{
  "enabled": true,
  "profile": "company",
  "channel_id": "실제_채널_ID",
  "events": ["response_finished", "approval_requested"],
  "template": "slack.md"
}
```

.izi/templates/slack.md에서 허용 변수: project, event, event_label, tool, issue_id, issue_label.

```text
[izi] {{project}} | {{event_label}} ({{tool}})
{{issue_label}}
```

프롬프트, 소스코드, 툴 입력, transcript 내용을 수집하거나 Slack에 발송하지 않습니다. 프로젝트 이름과 활성 일감 번호도 조직 정책에 맞는 채널인지 검토 후 사용합니다.

이벤트를 바꾼 뒤 izi update 및 AI 세션 재시작/훅 신뢰가 필요합니다. 자동 알림은 AI turn 단위로 발생하며 작업 완료 판단, 실패 판정 또는 결과 보고서 요약이 아닙니다. 반복 권한 요청은 여러 번 알림이 발생할 수 있습니다. 현재 MVP에서 비동기 큐/중복 제거/재시도는 미지원입니다.

### Git

```json
{
  "enabled": true,
  "append_issue_ref": true,
  "reference_format": "refs #{issue_id}"
}
```

기본 참조는 Redmine에서 통상 사용하는 refs #번호입니다. 서버의 실제 참조 키워드를 확인하세요. 일감은 izi issue use 또는 일감 신규 생성 후 명시적으로 활성화되며 작업 종료 시 izi issue clear.

## 설정 파일 수정

```bash
izi config                  # 대화형 연결 정책 변경 (기존 상세 필드 보존)
izi config --file /path/to/complete-config.json  # 전체 파일 교체
izi update
izi status
```

설정 수정 시 프로필이나 프로젝트 변경 후 기존 활성 일감은 자동으로 무효화됩니다(프로젝트/프로필/URL이 다르면 사용하지 않음). 작업을 마치면 별도로 clear를 실행하는 것을 권장합니다.

샘플은 examples/config.json 참고. 예시 값을 실서비스에 바로 적용하지 마세요.
