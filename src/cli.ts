import fs from 'node:fs';
import path from 'node:path';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {exists,rootAt,profiles,profileFile,writeJson,readJson,context,configPath,readState,template,validate,local} from './files.ts';
import {defaultSettings,initFiles,apply,activeIssue,instructions,slackText,commitMessage} from './project.ts';
import {Redmine,Slack} from './api.ts';
import {redmine,issuePayload,verifyIssue,setActive,clearActive} from './issues.ts';
import type {SecretRef,Settings,Context,EventName} from './types.ts';

const args=process.argv.slice(2);
const log=console.log;
function flag(name:string){return args.includes(name);}
function opt(name:string){const i=args.indexOf(name);if(i<0)return undefined;const value=args[i+1];if(!value||value.startsWith('--'))throw new Error(name+' 값이 필요합니다.');return value;}
function idAt(i:number){const id=Number(args[i]);if(!Number.isSafeInteger(id)||id<1)throw new Error('유효한 일감 번호가 필요합니다.');return id;}
function show(data:unknown){log(JSON.stringify(data,null,2));}
function reportApply(result:string[]){result.forEach(log);if(result.some(x=>x.startsWith('오류:')))process.exitCode=1;}
function prompt() {
  if(!stdin.isTTY||!stdout.isTTY)throw new Error('대화형 터미널이 필요합니다. 자동화에서는 --file 옵션을 사용하세요.');
  const rl=createInterface({input:stdin,output:stdout});
  const ask=async(label:string,prev='')=>(await rl.question(label+(prev?' ['+prev+']':'')+': ')).trim()||prev;
  const yes=async(label:string,previous:boolean)=>(await ask(label+' (y/n)',previous?'y':'n')).toLowerCase()==='y';
  const select=async(label:string,options:{value:string,label:string}[],prev='')=>{
    if(!options.length)throw new Error(label+' 선택지가 없습니다.');
    log('\n'+label);
    options.forEach((item,i)=>log('  '+(i+1)+'. '+item.label));
    const defaultIndex=options.findIndex(x=>x.value===prev);
    while(true){const v=await ask('번호 선택',defaultIndex<0?'1':String(defaultIndex+1));const i=Number(v)-1;if(Number.isInteger(i)&&options[i])return options[i].value;log('올바른 번호를 입력하세요.');}
  };
  return {ask,yes,select,close:()=>rl.close()};
}
async function setup(){
  const p=profiles();const ui=prompt();
  try{
    const type=await ui.select('연동 서비스 선택',[{value:'redmine',label:'Redmine'},{value:'slack',label:'Slack'}]);
    const name=await ui.ask('프로필 이름','company');
    if(!/^[a-zA-Z0-9_-]+$/.test(name)||['__proto__','constructor','prototype'].includes(name))throw new Error('프로필 이름은 영문, 숫자, _, - 만 사용하세요.');
    const previous=p[type as 'redmine'|'slack'][name];
    const kind=await ui.select('인증정보 저장 방식',[{value:'env',label:'환경변수 참조 (모든 OS)'},...(process.platform==='darwin'?[{value:'keychain',label:'macOS Keychain 항목 참조'}]:[])],previous?.credential.kind);
    const envDefault='IZI_'+type.toUpperCase()+'_'+name.toUpperCase().replaceAll('-','_')+'_TOKEN';
    const ref:SecretRef={kind:kind as SecretRef['kind'],name:await ui.ask(kind==='env'?'환경변수 이름':'Keychain 계정명',previous?.credential.kind===kind?previous.credential.name:kind==='env'?envDefault:type+':'+name)};
    if(kind==='env'&&!/^[A-Z_][A-Z0-9_]*$/.test(ref.name))throw new Error('환경변수 이름이 잘못되었습니다.');
    if(!ref.name)throw new Error('인증정보 참조 이름이 필요합니다.');
    if(type==='redmine'){
      const url=await ui.ask('Redmine HTTPS 기본 주소',p.redmine[name]?.base_url??'');
      const parsed=new URL(url);
      if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash)throw new Error('유효한 HTTPS 기본 주소가 필요합니다.');
      p.redmine[name]={base_url:parsed.href.replace(/\/$/,''),credential:ref};
    }else p.slack[name]={credential:ref,workspace:await ui.ask('워크스페이스 표시 이름',p.slack[name]?.workspace??name)};
    writeJson(profileFile(),p);
    log('프로필 저장: '+name+' ('+type+')');
    if(kind==='env')log('현재 셸에서 '+ref.name+' 환경변수에 인증정보를 등록하세요. 토큰은 izi 파일에 저장되지 않습니다.');
    else log('Keychain Access에서 이름(서비스) izi-kit, 계정 '+ref.name+' 항목에 인증정보를 저장하세요.');
  }finally{ui.close();}
}
async function wizard(root:string,existing?:Settings):Promise<Settings> {
  const ui=prompt();const p=profiles();
  const c=existing?structuredClone(existing):defaultSettings(path.basename(root));
  try {
    c.project=await ui.ask('프로젝트 이름',c.project);
    c.ai.claude=await ui.yes('Claude Code 셋업',c.ai.claude);
    c.ai.codex=await ui.yes('Codex 셋업',c.ai.codex);
    c.redmine.enabled=await ui.yes('Redmine 연동',c.redmine.enabled||(!existing&&Object.keys(p.redmine).length>0));
    if(c.redmine.enabled) {
      if(!Object.keys(p.redmine).length)throw new Error('먼저 izi setup에서 Redmine 프로필을 등록하세요.');
      c.redmine.profile=await ui.select('Redmine 프로필',Object.keys(p.redmine).map(n=>({value:n,label:n+' · '+p.redmine[n].base_url})),c.redmine.profile);
      let items:any[]=[];try{items=await new Redmine(p.redmine[c.redmine.profile]).projects();}catch(e:any){log('프로젝트 목록 조회 실패: '+e.message+' (직접 입력 가능)');}
      c.redmine.project_id=items.length?await ui.select('Redmine 프로젝트',[...items.map(i=>({value:String(i.id),label:i.name+' ('+i.identifier+')'})),{value:'manual',label:'직접 입력'}],String(c.redmine.project_id)):'manual';
      if(c.redmine.project_id==='manual')c.redmine.project_id=await ui.ask('프로젝트 ID 또는 identifier',String(existing?.redmine.project_id??''));
      if(/^\d+$/.test(String(c.redmine.project_id)))c.redmine.project_id=Number(c.redmine.project_id);
      try{
        const detail=await new Redmine(p.redmine[c.redmine.profile]).project(c.redmine.project_id);
        if(detail?.trackers?.length){
          const choice=await ui.select('기본 일감 유형',[{value:'default',label:'서버 기본값'},...detail.trackers.map((t:any)=>({value:String(t.id),label:t.name+' (#'+t.id+')'}))],String(c.redmine.create_fields.tracker_id??'default'));
          if(choice==='default')delete c.redmine.create_fields.tracker_id;else c.redmine.create_fields.tracker_id=Number(choice);
        }
        if(detail?.issue_custom_fields?.length)log('프로젝트 사용자 정의 필드: '+detail.issue_custom_fields.map((f:any)=>f.name+' (#'+f.id+')').join(', '));
      }catch(e:any){log('프로젝트 메타데이터 확인 실패: '+e.message);}
    }
    c.git.enabled=await ui.yes('Git 일감 커밋 매핑',c.git.enabled||(!existing&&c.redmine.enabled));
    c.slack.enabled=await ui.yes('Slack 자동 알림',c.slack.enabled||(!existing&&Object.keys(p.slack).length>0));
    if(c.slack.enabled){
      if(!Object.keys(p.slack).length)throw new Error('먼저 izi setup에서 Slack 프로필을 등록하세요.');
      c.slack.profile=await ui.select('Slack 프로필',Object.keys(p.slack).map(n=>({value:n,label:n+' · '+(p.slack[n].workspace??n)})),c.slack.profile);
      let rows:any[]=[];try{rows=await new Slack(p.slack[c.slack.profile]).channels();}catch(e:any){log('채널 목록 조회 실패: '+e.message+' (직접 입력 가능)');}
      const choice=rows.length?await ui.select('Slack 채널',[...rows.map(ch=>({value:ch.id,label:'#'+ch.name+' ('+ch.id+')'})),{value:'manual',label:'채널 ID 직접 입력'}],c.slack.channel_id):'manual';
      c.slack.channel_id=choice==='manual'?await ui.ask('Slack 채널 ID (DM도 ID 직접 입력)',c.slack.channel_id):choice;
      c.slack.events=[];
      for(const [event,label] of [['response_finished','AI 응답 종료'],['approval_requested','권한 승인 요청'],['prompt_submitted','AI 요청 시작']] as const)
        if(await ui.yes('알림: '+label,existing?existing.slack.events.includes(event):event==='response_finished'))c.slack.events.push(event);
    }
    return c;
  }finally{ui.close();}
}
async function init(change:boolean){
  const root=rootAt();const file=configPath(root);
  if(!change&&exists(file))throw new Error('이미 셋업되었습니다. izi config 또는 izi update를 사용하세요.');
  const old=exists(file)?readJson<Settings>(file):undefined;
  if(change&&!old)throw new Error('먼저 izi init을 실행하세요.');
  const input=opt('--file');
  const c=input?readJson<Settings>(path.resolve(input)):await wizard(root,old);
  initFiles(root,c);
  reportApply(apply(root,c));log('설정: '+file);log('템플릿: '+local(root,'templates'));log('AI 세션을 다시 시작하고 Codex hooks를 검토/신뢰하세요.');
}
async function doctor(ctx:Context){
  const c=ctx.config;const errors:string[]=[];const inspect=async(name:string,check:()=>Promise<unknown>|unknown)=>{
    try{const data=await check();log('OK  '+name+(data?' · '+String(data):''));}catch(e:any){errors.push(name);log('FAIL '+name+' · '+e.message);}
  };
  await inspect('로컬 템플릿',()=>{if(c.redmine.enabled){template(ctx.root,c.redmine.create_template);template(ctx.root,c.redmine.update_template);}if(c.slack.enabled)template(ctx.root,c.slack.template);return '';});
  if(c.redmine.enabled)await inspect('Redmine 프로젝트',async()=>{const p=await redmine(ctx).project(c.redmine.project_id);if(!p?.id)throw new Error('프로젝트 정보를 확인할 수 없습니다.');return p.name+' (#'+p.id+')';});
  if(c.slack.enabled)await inspect('Slack 인증',async()=>{const api=slack(ctx);const r=await api.auth();return r.team??r.user??'';});
  if(c.slack.enabled)await inspect('Slack 채널 조회 (조회 권한 필요)',async()=>{const r=await slack(ctx).channel(c.slack.channel_id);return r.channel?.name??c.slack.channel_id;});
  log('참고: doctor는 외부 기록을 생성하지 않으며 실제 쓰기 권한/Hook 실행은 보장하지 않습니다.');
  if(errors.length)process.exitCode=1;
}
function slack(ctx:Context){
  const c=ctx.config.slack;if(!c.enabled)throw new Error('Slack 비활성화 상태입니다.');
  const p=profiles().slack[c.profile];if(!p)throw new Error('Slack 프로필이 없습니다: '+c.profile);
  return new Slack(p);
}
async function issueCommand(ctx:Context){
  const sub=args[1];
  if(sub==='clear'){clearActive(ctx);log('활성 일감 연결 해제');return;}
  if(sub==='active'){log(activeIssue(ctx)?'#'+activeIssue(ctx):'없음');return;}
  if(sub==='show'||sub==='use'){
    const id=idAt(2);const api=redmine(ctx);const row=await verifyIssue(ctx,api,id);
    if(sub==='use'){setActive(ctx,id,api.profile.base_url);log('활성 일감 #'+id+' '+row.subject);}else show(row);return;
  }
  if(sub==='fields'){
    const api=redmine(ctx);
    const project=await api.project(ctx.config.redmine.project_id);
    const resources:Record<string,unknown>={project};
    for(const endpoint of ['issue_statuses.json','enumerations/issue_priorities.json','projects/'+encodeURIComponent(String(ctx.config.redmine.project_id))+'/memberships.json','custom_fields.json']){
      try{resources[endpoint]=await api.request(endpoint);}catch(e:any){resources[endpoint]={unavailable:e.message};}
    }
    show(resources);return;
  }
  if(sub==='draft'){
    if(args[2]==='create')show({subject:'',background:'',requirements:'',acceptance_criteria:''});
    else if(args[2]==='update')show({summary:'',tests:'',commits:''});
    else throw new Error('izi issue draft create|update');return;
  }
  if(sub!=='create'&&sub!=='update')throw new Error('izi issue 명령어를 확인하세요.');
  const f=opt('--file');if(!f)throw new Error('--file <JSON 초안>이 필요합니다.');
  const data=issuePayload(ctx,sub,readJson<Record<string,unknown>>(path.resolve(f)));
  const id=sub==='update'?idAt(2):undefined;
  if(!flag('--apply')){show({dry_run:true,...(id?{issue_id:id}:{}),issue:data});log('외부 변경 없음. 승인 후 --apply를 추가하세요.');return;}
  const api=redmine(ctx);
  if(sub==='create'){
    const project=await api.project(ctx.config.redmine.project_id);
    if(!Number.isSafeInteger(project?.id))throw new Error('Redmine 숫자 프로젝트 ID 확인 실패');
    const created=await api.create({...data,project_id:project.id});
    if(!Number.isSafeInteger(created?.id))throw new Error('Redmine 응답에서 일감 번호를 확인할 수 없습니다. 중복 생성 전 서버를 확인하세요.');
    log('생성: #'+created.id);setActive(ctx,created.id,api.profile.base_url);
  } else if(id){await verifyIssue(ctx,api,id);await api.update(id,data);log('갱신: #'+id);}
}
async function runHook(){
  try{
    // Drain hook JSON without forwarding prompts, code, tool input or transcript to Slack.
    if(!stdin.isTTY){for await(const _chunk of stdin){}}
    const ctx=context();
    if(readState(ctx.root).installed===false)return;
    const tool=args[1];const event=args[2];
    if(tool!=='claude'&&tool!=='codex')return;
    if(!ctx.config.ai[tool])return;
    if(event==='context'){show({hookSpecificOutput:{hookEventName:'SessionStart',additionalContext:instructions(ctx)}});return;}
    const c=ctx.config.slack;
    if(c.enabled&&c.events.includes(event as EventName))await slack(ctx).send(c.channel_id,slackText(ctx,event as EventName,tool));
  }catch(e:any){console.error('[izi hook] '+e.message);}
}
const help=`izi-kit 0.1.0 | Easy Setup. Easy Workflow.

  izi setup                       연동 프로필 등록 (Redmine 또는 Slack, 최초 1회)
  izi init [--file config.json]   현재 Git 프로젝트 셋업
  izi config [--file config.json] 프로젝트 설정 변경
  izi update                      로컬 hook 재적용, 템플릿 보존
  izi status                      현재 프로젝트 설정 및 활성 일감 확인
  izi doctor                      읽기 전용 연동 검사
  izi remove                      izi 소유 hook 해제 (프로젝트 설정 보존)
  izi issue fields                Redmine 입력 필드 메타데이터 조회
  izi issue show <id>             일감 조회
  izi issue use <id>              일감 활성화 (커밋 참조)
  izi issue active                활성 일감 확인
  izi issue clear                 활성 일감 연결 해제
  izi issue draft create|update   기본 JSON 초안 출력
  izi issue create --file <json> [--apply]
  izi issue update <id> --file <json> [--apply]
  izi test slack [--apply]        채널 테스트 메시지 (기본 미리보기)
  izi --help
`;
async function main(){
  switch(args[0]){
    case undefined:case '--help':case '-h':log(help);return;
    case '--version':log('0.1.0');return;
    case 'setup':await setup();return;
    case 'init':await init(false);return;
    case 'config':await init(true);return;
    case '_hook':await runHook();return;
    case '_commit-msg':commitMessage(context(),args[1]);return;
  }
  const ctx=context();
  switch(args[0]){
    case 'status':show({root:ctx.root,config:ctx.config,state:readState(ctx.root),active_issue:activeIssue(ctx)??null});return;
    case 'update':reportApply(apply(ctx.root,ctx.config));return;
    case 'remove':reportApply(apply(ctx.root,ctx.config,false));clearActive(ctx);log('개인 설정과 템플릿은 보존되었습니다. 재적용: izi update');return;
    case 'doctor':await doctor(ctx);return;
    case 'issue':await issueCommand(ctx);return;
    case 'test':
      if(args[1]!=='slack')throw new Error('izi test slack [--apply]');
      if(!ctx.config.slack.enabled)throw new Error('Slack 비활성화 상태입니다.');
      const message='[izi] '+ctx.config.project+' | 알림 연결 테스트';
      if(flag('--apply')){await slack(ctx).send(ctx.config.slack.channel_id,message);log('Slack 테스트 발송 성공');}
      else show({dry_run:true,channel:ctx.config.slack.channel_id,message});return;
    default:throw new Error('알 수 없는 명령입니다. izi --help');
  }
}
main().catch((e:any)=>{console.error('izi: '+e.message);process.exitCode=1;});
