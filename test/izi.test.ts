import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {Redmine,Slack} from '../src/api.ts';
import {defaultSettings,initFiles,apply,slackText,commitMessage} from '../src/project.ts';
import {issuePayload,setActive} from '../src/issues.ts';
import {context,readJson,writeJson,readState,git,profileFile,configPath} from '../src/files.ts';
import type {Settings} from '../src/types.ts';
const bin=fileURLToPath(new URL('../bin/izi',import.meta.url));
function fixture(t:any){
  const base=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'izi-test-'));
  const root=path.join(base,'project with spaces');fs.mkdirSync(root);
  const old=process.env.IZI_HOME;process.env.IZI_HOME=path.join(base,'home');
  t.after(()=>{if(old===undefined)delete process.env.IZI_HOME;else process.env.IZI_HOME=old;fs.rmSync(base,{recursive:true,force:true});});
  git(root,['init','-q']);
  git(root,['config','user.email','test@example.com']);git(root,['config','user.name','IZI Test']);
  writeJson(profileFile(),{schema:1,redmine:{company:{base_url:'https://redmine.example.test',credential:{kind:'env',name:'TEST_KEY'}}},slack:{company:{credential:{kind:'env',name:'TEST_TOKEN'}}}});
  const config=defaultSettings('Demo');config.redmine.enabled=true;config.redmine.profile='company';config.redmine.project_id=12;
  config.slack.enabled=true;config.slack.profile='company';config.slack.channel_id='C123';
  config.git.enabled=true;
  return {root,config,base};
}
test('init / update / remove preserve settings, create ignored project files, and do not duplicate hooks',t=>{
  const {root,config}=fixture(t);
  fs.mkdirSync(path.join(root,'.claude'));writeJson(path.join(root,'.claude/settings.local.json'),{permissions:{allow:['Bash(ls)']},hooks:{Stop:[{hooks:[{type:'command',command:'echo existing'}]}]}});
  initFiles(root,config);const first=apply(root,config);
  assert.ok(first.every(x=>!x.startsWith('오류:')),first.join('\n'));
  const claude=path.join(root,'.claude/settings.local.json');
  const codex=path.join(root,'.codex/hooks.json');
  const custom=path.join(root,'.izi/templates/issue-create.md');fs.writeFileSync(custom,'CUSTOM {{subject}}');
  initFiles(root,config);apply(root,config);
  const out:any=readJson(claude);
  assert.deepEqual(out.permissions,{allow:['Bash(ls)']});
  assert.equal(out.hooks.Stop.length,2);assert.equal(out.hooks.SessionStart.length,1);
  assert.equal(fs.readFileSync(custom,'utf8'),'CUSTOM {{subject}}');
  assert.ok(fs.existsSync(codex));assert.equal(git(root,['status','--porcelain']),'');
  const session=out.hooks.SessionStart[0].hooks[0].command;
  const hook=execFileSync('/bin/sh',['-c',session],{cwd:root,input:'{}',encoding:'utf8'});
  assert.match(JSON.parse(hook).hookSpecificOutput.additionalContext,/개인 AI 개발 업무 정책/);
  apply(root,config,false);
  const removed:any=readJson(claude);
  assert.equal(removed.hooks.Stop.length,1);assert.equal(removed.hooks.SessionStart,undefined);
  assert.ok(fs.existsSync(custom));assert.equal(readState(root).installed,false);
});
test('tracked hook files and existing Git hook are not overwritten',t=>{
  const {root,config}=fixture(t);
  const conf=path.join(root,'.codex/hooks.json');writeJson(conf,{hooks:{}});git(root,['add','.codex/hooks.json']);
  const g=path.join(root,'.git/hooks/commit-msg');fs.writeFileSync(g,'#!/bin/sh\necho existing\n',{mode:0o755});
  initFiles(root,config);const result=apply(root,config);
  assert.match(result.join('\n'),/Git 추적 중/);assert.match(result.join('\n'),/기존 commit-msg/);
  assert.deepEqual(readJson(conf),{hooks:{}});assert.match(fs.readFileSync(g,'utf8'),/echo existing/);
});
test('custom fields and project templates are rendered; update cannot move issue',t=>{
  const {root,config}=fixture(t);
  config.redmine.create_fields={tracker_id:2,custom_fields:[{id:15,value:'{{department}}'},{id:16,value:'{{tags}}'}]};
  config.redmine.subject_template='[{{project}}] {{subject}}';
  initFiles(root,config);const ctx=context(root);
  const draft={subject:'Feature',background:'Background',requirements:'Requirement',acceptance_criteria:'Test',department:'WEB',tags:['A','B']};
  const result=issuePayload(ctx,'create',draft);
  assert.equal(result.subject,'[Demo] Feature');assert.equal(result.project_id,12);
  assert.deepEqual(result.custom_fields,[{id:15,value:'WEB'},{id:16,value:['A','B']}]);
  assert.match(String(result.description),/Requirement/);
  assert.throws(()=>issuePayload(ctx,'create',{subject:'Only'}),/필수 변수/);
  ctx.config.redmine.update_fields={project_id:99};
  assert.throws(()=>issuePayload(ctx,'update',{summary:'a',tests:'ok',commits:'x'}),/project_id/);
});
test('local commit hook maps explicitly selected issue, avoids duplicate and rejects wrong ref',t=>{
  const {root,config}=fixture(t);initFiles(root,config);apply(root,config);const ctx=context(root);
  setActive(ctx,3841,'https://redmine.example.test');
  const file=path.join(root,'a.txt');fs.writeFileSync(file,'test');git(root,['add','a.txt']);git(root,['commit','-m','feat: demo']);
  assert.match(git(root,['log','-1','--format=%B']),/refs #3841/);
  const msg=path.join(root,'message');fs.writeFileSync(msg,'feat: ok refs #3841\n');commitMessage(ctx,msg);assert.equal(fs.readFileSync(msg,'utf8'),'feat: ok refs #3841\n');
  fs.writeFileSync(msg,'feat: bad refs #555\n');assert.throws(()=>commitMessage(ctx,msg),/참조 번호/);
  ctx.config.redmine.project_id=99;fs.writeFileSync(msg,'feat: unrelated\n');commitMessage(ctx,msg);assert.equal(fs.readFileSync(msg,'utf8'),'feat: unrelated\n');
});
test('Slack text reports lifecycle, not development success',t=>{
  const {root,config}=fixture(t);initFiles(root,config);const msg=slackText(context(root),'response_finished','codex');
  assert.match(msg,/응답 종료/);assert.match(msg,/미확정/);assert.ok(!msg.includes('undefined'));
});
test('Redmine API shapes and pagination (mock HTTP client)',async()=>{
  const requests:any[]=[];
  const mock=async(url:any,init:any)=>{
    requests.push({url,init});
    if(url.includes('projects.json'))return Response.json(url.includes('offset=0')?{projects:[{id:1}],total_count:2}:{projects:[{id:2}],total_count:2});
    if(init.method==='PUT')return new Response(null,{status:204});
    return Response.json({issue:{id:3}},{status:201});
  };
  const api=new Redmine({base_url:'https://redmine.example.test/redmine',credential:{kind:'env',name:'FAKE'}},mock as typeof fetch,'fake');
  assert.equal((await api.projects()).length,2);
  assert.equal((await api.create({project_id:2,subject:'x'})).id,3);
  await api.update(3,{notes:'test'});
  assert.equal(requests[2].url,'https://redmine.example.test/redmine/issues.json');
  assert.deepEqual(JSON.parse(requests[2].init.body),{issue:{project_id:2,subject:'x'}});
  assert.equal(requests[2].init.headers['X-Redmine-API-Key'],'fake');assert.equal(requests[2].init.redirect,'error');
});
test('Slack message format and logical API errors (mock HTTP client)',async()=>{
  let sent:any;
  const mock=async(url:any,init:any)=>{sent={url,init};return Response.json({ok:true,ts:'123'});};
  const api=new Slack({credential:{kind:'env',name:'FAKE'}},mock as typeof fetch,'fake');
  await api.send('C123','Done');
  assert.equal(sent.url,'https://slack.com/api/chat.postMessage');
  assert.deepEqual(JSON.parse(sent.init.body),{channel:'C123',text:'Done',mrkdwn:false,unfurl_links:false,unfurl_media:false});
  const bad=new Slack({credential:{kind:'env',name:'FAKE'}},(async()=>Response.json({ok:false,error:'not_in_channel'})) as typeof fetch,'fake');
  await assert.rejects(bad.send('C','x'),/not_in_channel/);
});
test('CLI noninteractive init, dry-run, exclude, update, remove',t=>{
  const {root,config,base}=fixture(t);
  const settings=path.join(base,'settings.json');writeJson(settings,config);
  const run=(args:string[])=>execFileSync(process.execPath,[bin,...args],{cwd:root,encoding:'utf8'});
  assert.match(run(['init','--file',settings]),/적용/);
  const draft=path.join(base,'draft.json');writeJson(draft,{subject:'Demo',background:'a',requirements:'b',acceptance_criteria:'c'});
  assert.match(run(['issue','create','--file',draft]),/dry_run/);
  assert.match(run(['test','slack']),/dry_run/);
  assert.equal(git(root,['status','--porcelain']),'');
  assert.match(run(['update']),/적용/);assert.match(run(['remove']),/보존/);
  assert.ok(fs.existsSync(configPath(root)));
});

test('Slack channel listing uses GET and follows pagination cursors',async()=>{
  const calls:any[]=[];
  const api=new Slack({credential:{kind:'env',name:'FAKE'}},(async(url:any,init:any)=>{
    calls.push({url,init});return Response.json({ok:true,channels:[{id:calls.length}],response_metadata:{next_cursor:calls.length===1?'next':''}});
  }) as typeof fetch,'fake');
  assert.equal((await api.channels()).length,2);
  assert.equal(calls[0].init.method,'GET');
  assert.match(calls[1].url,/cursor=next/);
  assert.equal(calls[1].init.body,undefined);
});
