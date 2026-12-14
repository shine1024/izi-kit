import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {git, exists, readJson, writeText, writeJson, tracked, ensureExcludes, local, configPath, readState, saveState, validate, template, render, profiles} from './files.ts';
import type {Settings,Context,EventName} from './types.ts';

export const defaultSettings=(name:string):Settings=>({
  schema:1,project:name,ai:{claude:true,codex:true},
  redmine:{enabled:false,profile:'',project_id:'',create_fields:{},update_fields:{},required_variables:['background','requirements','acceptance_criteria'],subject_template:'{{subject}}',create_template:'issue-create.md',update_template:'issue-update.md'},
  slack:{enabled:false,profile:'',channel_id:'',events:['response_finished'],template:'slack.md'},
  git:{enabled:false,append_issue_ref:true,reference_format:'refs #{issue_id}'}
});
const initialTemplates:Record<string,string>={
  'issue-create.md':'## 업무 배경\n{{background}}\n\n## 요구사항\n{{requirements}}\n\n## 완료 조건\n{{acceptance_criteria}}\n',
  'issue-update.md':'## 작업 결과\n{{summary}}\n\n## 테스트\n{{tests}}\n\n## 커밋\n{{commits}}\n',
  'slack.md':'[izi] {{project}} | {{event_label}} ({{tool}})\n{{issue_label}}\n'
};
export function initFiles(root:string,conf:Settings) {
  validate(conf);
  if(tracked(root,'.izi'))throw new Error('이미 Git에서 추적하는 .izi 파일이 있습니다. 안전을 위해 중단합니다.');
  ensureExcludes(root,['/.izi/']);
  for(const [name,body] of Object.entries(initialTemplates)){
    const f=local(root,'templates/'+name);if(!exists(f))writeText(f,body);
  }
  writeJson(configPath(root),conf);
}
const cli=fileURLToPath(new URL('../bin/izi',import.meta.url));
const quote=(s:string)=>"'"+s.replace(/'/g,"'\\''")+"'";
export const command=(...args:string[])=>[process.execPath,cli,...args].map(quote).join(' ');
const managedMarker='IZI-KIT MANAGED';
const markerCommand=(cmd:string)=>cmd+' # '+managedMarker;
const owned=(h:any)=>h?.type==='command'&&typeof h.command==='string'&&h.command.endsWith('# '+managedMarker);
const eventMap:Record<EventName,string>={response_finished:'Stop',approval_requested:'PermissionRequest',prompt_submitted:'UserPromptSubmit'};
type HookRule={matcher?:string;hooks:any[];[k:string]:any};
type HookFile={hooks?:Record<string,HookRule[]>;[k:string]:any};

function modifyAdapter(root:string,rel:string,tool:'claude'|'codex',settings:Settings,enabled:boolean):string {
  const file=path.join(root,rel);
  if(tracked(root,rel))return '건너뜀: '+rel+' (Git 추적 중)';
  if(!enabled&&!exists(file))return '미설치: '+rel;
  // Exclude only the specific file. Preserve preexisting settings.
  ensureExcludes(root,['/'+rel]);
  const old=readJson<HookFile>(file,{});
  if(!old||typeof old!=='object'||Array.isArray(old))throw new Error(rel+' 설정이 객체가 아닙니다.');
  if(old.hooks!==undefined&&(typeof old.hooks!=='object'||old.hooks===null||Array.isArray(old.hooks)))throw new Error(rel+' hooks 형식 오류');
  const hooks:Record<string,HookRule[]>={...(old.hooks??{})};
  for(const [event,rules] of Object.entries(hooks)){
    if(!Array.isArray(rules))throw new Error(rel+' 기존 hook 배열 형식 오류: '+event);
    hooks[event]=rules.map(rule=>{
      if(!Array.isArray(rule.hooks))throw new Error(rel+' 기존 hook 형식 오류');
      return {...rule,hooks:rule.hooks.filter(h=>!owned(h))};
    }).filter(rule=>rule.hooks.length>0);
    if(!hooks[event].length)delete hooks[event];
  }
  if(enabled) {
    const add=(event:string,action:string)=>{
      (hooks[event]??=[]).push({hooks:[{type:'command',command:markerCommand(command('_hook',tool,action)),timeout:20}]});
    };
    add('SessionStart','context');
    if(settings.slack.enabled)for(const event of new Set(settings.slack.events))add(eventMap[event],event);
  }
  const out={...old,hooks};writeJson(file,out);
  return (enabled?'적용: ':'해제: ')+rel;
}
function gitHook(root:string,enabled:boolean):string {
  try {if(git(root,['config','--get','core.hooksPath']))return '건너뜀: 기존 core.hooksPath 설정 유지';}catch{}
  // Linked worktrees may share .git/hooks. Avoid altering other worktrees.
  const gitDir=git(root,['rev-parse','--absolute-git-dir']);
  const common=path.resolve(root,git(root,['rev-parse','--git-common-dir']));
  if(path.resolve(gitDir)!==common)return '건너뜀: linked worktree의 공유 Git hook';
  const target=path.resolve(root,git(root,['rev-parse','--git-path','hooks/commit-msg']));
  if(exists(target)&&!fs.readFileSync(target,'utf8').startsWith('#!/bin/sh\n# '+managedMarker+'\n'))return '건너뜀: 기존 commit-msg hook 유지';
  if(enabled){
    writeText(target,'#!/bin/sh\n# '+managedMarker+'\nexec '+command('_commit-msg')+' "$1"\n',0o755);
    return '적용: 로컬 Git commit-msg hook';
  }
  if(exists(target))fs.unlinkSync(target);
  return '해제: 로컬 Git commit-msg hook';
}
export function apply(root:string,c:Settings,enabled=true):string[] {
  validate(c);
  // Refuse to overwrite tracked IZI files; shared AI files are not modified.
  if(tracked(root,'.izi'))throw new Error('Git에서 추적 중인 .izi 파일이 있습니다.');
  const result:string[]=[];
  for(const [rel,tool] of [['.claude/settings.local.json','claude'],['.codex/hooks.json','codex']] as const) {
    try{result.push(modifyAdapter(root,rel,tool,c,enabled&&c.ai[tool]));}
    catch(e:any){result.push('오류: '+rel+' - '+e.message);}
  }
  try {result.push(gitHook(root,enabled&&c.git.enabled&&c.git.append_issue_ref));}
  catch(e:any){result.push('오류: Git hook - '+e.message);}
  saveState(root,{...readState(root),installed:enabled});
  return result;
}
export function activeIssue(ctx:Context):number|undefined {
  const {root,config:c}=ctx;const state=readState(root);
  if(!c.redmine.enabled||state.active_project!==String(c.redmine.project_id)||state.active_profile!==c.redmine.profile)return;
  try {if(state.active_server!==profiles().redmine[c.redmine.profile]?.base_url)return;}catch{return;}
  if(Number.isSafeInteger(state.active_issue)&&Number(state.active_issue)>0)return state.active_issue;
}
export function commitMessage(ctx:Context,file:string) {
  if(!ctx.config.git.enabled||!ctx.config.git.append_issue_ref||readState(ctx.root).installed===false)return;
  const id=activeIssue(ctx);if(!id)return;
  const content=fs.readFileSync(file,'utf8');
  const msg=content.split(/\r?\n/).filter(x=>!x.startsWith('#')).join('\n').trim();
  if(!msg||/^(Merge |Revert |fixup! |squash! )/.test(msg))return;
  const ref=ctx.config.git.reference_format.replaceAll('{issue_id}',String(id));
  const regex=/(?:refs?|fixes?|closes?)\s+#(\d+)/ig;
  const existing=[...msg.matchAll(regex)].map(match=>Number(match[1]));
  if(existing.some(n=>n!==id))throw new Error('활성 일감 #'+id+'와 커밋 메시지의 참조 번호가 다릅니다.');
  if(existing.includes(id)||msg.includes(ref))return;
  fs.appendFileSync(file,(content.endsWith('\n')?'':'\n')+'\n'+ref+'\n');
}
export function instructions(ctx:Context):string {
  const {config:c}=ctx;
  return [
    '# IZI — 개인 AI 개발 업무 정책',
    '현재 프로젝트: '+c.project,
    '사용자가 명시적으로 요청하거나 승인한 경우에만 외부 업무 기록을 작성/수정하거나 Git 커밋을 실행한다. 기존 프로젝트 지침 및 승인 정책을 준수한다.',
    c.redmine.enabled?'Redmine: 작업 전에 필요 시 일감 조회(izi issue show <id>) 및 명시적 활성화(izi issue use <id>). 신규 일감은 .izi/config.json의 create_fields, required_variables 및 templates를 확인하고 JSON drafts를 작성한다. izi issue create --file <draft.json>으로 미리보기, 사용자 승인 후 --apply로 실행한다. 갱신 역시 izi issue update <id> --file <draft.json> 후 승인받아 --apply. 작업 종료 시 izi issue clear. AI가 임의로 일감 상태를 완료로 바꾸지 않는다.':'Redmine 비활성화.',
    c.git.enabled?'Git: 사용자에게 커밋 승인받고 명시적으로 활성화한 일감을 커밋에 '+c.git.reference_format+' 형식으로 매핑한다. 기존 커밋 hook이 있으면 이 규칙을 직접 적용한다.':'Git 일감 매핑 비활성화.',
    c.slack.enabled?'Slack 이벤트 발송은 설정된 자동 hook으로 처리한다. 사용자 요청 없이 별도 발송 명령을 반복 실행하지 않는다.':'Slack 비활성화.',
    '활성 일감: '+(activeIssue(ctx)?'#'+activeIssue(ctx):'없음')
  ].join('\n');
}
export function slackText(ctx:Context,event:EventName,tool:string):string {
  const label:Record<EventName,string>={response_finished:'AI 응답 종료 (작업 성공 여부 미확정)',approval_requested:'권한 승인 절차 발생',prompt_submitted:'AI 요청 시작'};
  const id=activeIssue(ctx);
  return render(template(ctx.root,ctx.config.slack.template),{project:ctx.config.project,event,event_label:label[event],tool,issue_id:id??'',issue_label:id?'활성 일감 #'+id:''}).trim();
}
