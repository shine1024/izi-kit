import type {Context,IssueFields} from './types.ts';
import {render,template,profiles,saveState,readState} from './files.ts';
import {Redmine} from './api.ts';
function resolveFields(value:unknown,vars:Record<string,unknown>):unknown {
  if(typeof value==='string'){
    const exact=value.match(/^\{\{\s*([A-Za-z0-9_]+)\s*\}\}$/);
    if(exact){if(!Object.hasOwn(vars,exact[1]))throw new Error('필드 변수 누락: '+exact[1]);return vars[exact[1]];}
    return render(value,vars);
  }
  if(Array.isArray(value))return value.map(v=>resolveFields(v,vars));
  if(value!==null&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolveFields(v,vars)]));
  return value;
}
export function issuePayload(ctx:Context,kind:'create'|'update',input:Record<string,unknown>):IssueFields {
  const c=ctx.config.redmine;if(!c.enabled)throw new Error('Redmine 비활성화 상태입니다.');
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('일감 초안은 JSON 객체여야 합니다.');
  const vars={...input,project:ctx.config.project};
  if(kind==='create')for(const key of c.required_variables)if(!Object.hasOwn(vars,key)||vars[key]===null||vars[key]===undefined||vars[key]?.toString().trim()==='')throw new Error('필수 변수 누락: '+key);
  const fields=resolveFields(kind==='create'?c.create_fields:c.update_fields,vars) as IssueFields;
  if(kind==='create') {
    const subject=render(c.subject_template,vars).trim();if(!subject)throw new Error('일감 제목은 필수입니다.');
    return {...fields,project_id:c.project_id,subject,description:render(template(ctx.root,c.create_template),vars)};
  }
  // Do not allow moving the issue to another project as part of a note update.
  if(Object.hasOwn(fields,'project_id'))throw new Error('update_fields에는 project_id를 지정할 수 없습니다.');
  return {...fields,notes:render(template(ctx.root,c.update_template),vars)};
}
export function redmine(ctx:Context) {
  const c=ctx.config.redmine;if(!c.enabled)throw new Error('Redmine 비활성화 상태입니다.');
  const p=profiles().redmine[c.profile];if(!p)throw new Error('Redmine 프로필이 없습니다: '+c.profile);
  return new Redmine(p);
}
export async function verifyIssue(ctx:Context,api:Redmine,id:number) {
  const project=await api.project(ctx.config.redmine.project_id);
  const issue=await api.issue(id);
  if(!project?.id||issue?.project?.id!==project.id)throw new Error('현재 Redmine 프로젝트의 일감이 아닙니다: #'+id);
  return issue;
}
export function setActive(ctx:Context,id:number,baseUrl:string) {
  saveState(ctx.root,{...readState(ctx.root),active_issue:id,active_project:String(ctx.config.redmine.project_id),active_profile:ctx.config.redmine.profile,active_server:baseUrl});
}
export function clearActive(ctx:Context) {
  const state=readState(ctx.root);delete state.active_issue;delete state.active_project;delete state.active_profile;delete state.active_server;saveState(ctx.root,state);
}
