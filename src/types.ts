export type SecretRef = { kind: 'env' | 'keychain'; name: string };
export type RedmineProfile = { base_url: string; credential: SecretRef };
export type SlackProfile = { credential: SecretRef; workspace?: string };
export type Profiles = { schema: 1; redmine: Record<string, RedmineProfile>; slack: Record<string, SlackProfile> };
export type EventName = 'response_finished' | 'approval_requested' | 'prompt_submitted';
export type IssueFields = Record<string, unknown>;
export type Settings = {
  schema: 1; project: string; ai: { claude: boolean; codex: boolean };
  redmine: { enabled: boolean; profile: string; project_id: string | number; create_fields: IssueFields; update_fields: IssueFields; required_variables: string[]; subject_template: string; create_template: string; update_template: string };
  slack: { enabled: boolean; profile: string; channel_id: string; events: EventName[]; template: string };
  git: { enabled: boolean; append_issue_ref: boolean; reference_format: string };
};
export type Context = { root: string; config: Settings };
export type State = { active_issue?: number; active_project?: string; active_profile?: string; active_server?: string; installed?: boolean };
