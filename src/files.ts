import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Profiles, Settings, State, Context } from './types.ts';

export const home = () => process.env.IZI_HOME || path.join(os.homedir(), '.izi');
export const exists = (p: string) => fs.existsSync(p);
export function git(cwd: string, args: string[]): string {
  return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}
export function rootAt(cwd=process.cwd()): string {
  try {return git(cwd,['rev-parse','--show-toplevel']);}
  catch {throw new Error('Git 저장소에서 실행하세요. 먼저 git init 또는 git clone이 필요합니다.');}
}
export function readJson<T>(file:string, fallback?:T):T {
  if (!exists(file)) {
    if (fallback !== undefined) return fallback;
    throw new Error('파일이 없습니다: '+file);
  }
  try {return JSON.parse(fs.readFileSync(file,'utf8')) as T;}
  catch {throw new Error('JSON 형식 오류: '+file);}
}
export function assertNotSymlink(file:string) {
  let current=path.resolve(file);
  while (true) {
    try { if(fs.lstatSync(current).isSymbolicLink()) throw new Error('심볼릭 링크 경로는 수정하지 않습니다: '+current); }
    catch(e:any) {if(e.code!=='ENOENT') throw e;}
    const parent=path.dirname(current); if(parent===current) break; current=parent;
  }
}
export function writeText(file:string,content:string,mode=0o600) {
  // Refuse overwriting symlinks; use a same-directory atomic rename.
  assertNotSymlink(file);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp=path.join(path.dirname(file),'.izi-tmp-'+process.pid+'-'+Math.random().toString(36).slice(2));
  try {fs.writeFileSync(tmp,content,{mode,flag:'wx'});fs.renameSync(tmp,file);}
  finally {if(exists(tmp))fs.unlinkSync(tmp);}
}
export function writeJson(file:string,value:unknown) {writeText(file,JSON.stringify(value,null,2)+'\n');}
export const profileFile=()=>path.join(home(),'profiles.json');
export function profiles():Profiles {
  const p=readJson<Profiles>(profileFile(),{schema:1,redmine:{},slack:{}});
  if(p.schema!==1||!p.redmine||!p.slack)throw new Error('지원하지 않는 프로필 형식입니다.');
  return p;
}
export const local=(root:string,file:string)=>path.join(root,'.izi',file);
export const configPath=(root:string)=>local(root,'config.json');
export const statePath=(root:string)=>local(root,'state.json');
export const readState=(root:string)=>readJson<State>(statePath(root),{});
export const saveState=(root:string,s:State)=>writeJson(statePath(root),s);
export function context(cwd=process.cwd()):Context {
  const root=rootAt(cwd);const config=readJson<Settings>(configPath(root));validate(config);return {root,config};
}
export const events=['response_finished','approval_requested','prompt_submitted'];
export function validate(c:Settings) {
  if(c.schema!==1||!c.project?.trim()||!c.ai||!c.redmine||!c.slack||!c.git)throw new Error('잘못된 .izi/config.json 스키마입니다.');
  if(c.redmine.enabled&&(!c.redmine.profile||!c.redmine.project_id))throw new Error('Redmine 프로필과 프로젝트가 필요합니다.');
  if(c.slack.enabled&&(!c.slack.profile||!c.slack.channel_id))throw new Error('Slack 프로필과 채널이 필요합니다.');
  if(!Array.isArray(c.slack.events)||c.slack.events.some(e=>!events.includes(e)))throw new Error('지원하지 않는 Slack 이벤트입니다.');
  if(!Array.isArray(c.redmine.required_variables)||!c.redmine.create_fields||!c.redmine.update_fields)throw new Error('Redmine 필드 설정을 확인하세요.');
  if(c.git.enabled&&(!c.git.reference_format?.includes('{issue_id}')||/[\r\n]/.test(c.git.reference_format))) throw new Error('Git reference_format에는 {issue_id}가 필요합니다.');
}
export function tracked(root:string,relative:string):boolean {
  return Boolean(git(root,['ls-files','--',relative]));
}
export function ensureExcludes(root:string,entries:string[]) {
  const target=path.resolve(root,git(root,['rev-parse','--git-path','info/exclude']));
  const old=exists(target)?fs.readFileSync(target,'utf8'):'';
  const add=entries.filter(x=>!old.split(/\r?\n/).includes(x));
  if(add.length)writeText(target,old+(old&&!old.endsWith('\n')?'\n':'')+'# izi-kit local files\n'+add.join('\n')+'\n',0o644);
}
export function safeDataFile(root:string,file:string):string {
  const base=path.resolve(local(root,'templates'));
  const absolute=path.resolve(base,file);
  if(!absolute.startsWith(base+path.sep))throw new Error('템플릿은 .izi/templates/ 내부에 있어야 합니다.');
  assertNotSymlink(absolute); return absolute;
}
export function template(root:string,file:string) {return fs.readFileSync(safeDataFile(root,file),'utf8');}
export function render(source:string,vars:Record<string,unknown>):string {
  return source.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,(_m,key)=>{
    if(!Object.hasOwn(vars,key))throw new Error('템플릿 변수 누락: '+key);
    const v=vars[key];return typeof v==='string'?v:JSON.stringify(v)??'';
  });
}
