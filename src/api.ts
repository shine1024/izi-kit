import type {RedmineProfile, SlackProfile, IssueFields} from './types.ts';
import {secret} from './credentials.ts';

export type Fetcher=typeof fetch;
function endpoint(base:string,endpoint:string) {
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('Redmine URL은 인증정보가 없는 HTTPS 주소여야 합니다.');
  return url.href.replace(/\/$/,'')+'/'+endpoint;
}
async function jsonRequest(url:string,init:RequestInit,fetcher:Fetcher) {
  const res=await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw new Error('API 요청 실패: HTTP '+res.status);
  if(res.status===204||res.status===200&&init.method==='PUT')return {};
  return res.json();
}
export class Redmine {
  profile:RedmineProfile; fetcher:Fetcher; key:string;
  constructor(profile:RedmineProfile,fetcher:Fetcher=fetch,key?:string) {this.profile=profile;this.fetcher=fetcher;this.key=key??secret(profile.credential);}
  async request(ep:string,method='GET',payload?:unknown):Promise<any> {
    return jsonRequest(endpoint(this.profile.base_url,ep),{method,headers:{'X-Redmine-API-Key':this.key,'Content-Type':'application/json','Accept':'application/json'},...(payload!==undefined?{body:JSON.stringify(payload)}:{})},this.fetcher);
  }
  async projects() {
    const all:any[]=[];let offset=0;
    for(let i=0;i<100;i++){const page=await this.request('projects.json?limit=100&offset='+offset);const rows=page.projects??[];all.push(...rows);offset+=rows.length;if(!rows.length||offset>=Number(page.total_count??offset))break;}
    return all;
  }
  async project(id:string|number) {return (await this.request('projects/'+encodeURIComponent(String(id))+'.json?include=trackers,issue_custom_fields,issue_categories')).project;}
  async issue(id:number) {return (await this.request('issues/'+id+'.json')).issue;}
  async create(fields:IssueFields) {return (await this.request('issues.json','POST',{issue:fields})).issue;}
  async update(id:number,fields:IssueFields) {await this.request('issues/'+id+'.json','PUT',{issue:fields});}
}
export class Slack {
  profile:SlackProfile; fetcher:Fetcher; token:string;
  constructor(profile:SlackProfile,fetcher:Fetcher=fetch,token?:string) {this.profile=profile;this.fetcher=fetcher;this.token=token??secret(profile.credential);}
  async call(method:string,data:Record<string,unknown>={}):Promise<any> {
    const read=method==='conversations.list'||method==='conversations.info';
    const url=new URL('https://slack.com/api/'+method);
    if(read)for(const [key,value] of Object.entries(data))url.searchParams.set(key,String(value));
    const out=await jsonRequest(url.href,{method:read?'GET':'POST',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json;charset=utf-8'},...(read?{}:{body:JSON.stringify(data)})},this.fetcher);
    if(out.ok!==true)throw new Error('Slack API 오류: '+String(out.error??'unknown'));return out;
  }
  async auth(){return this.call('auth.test');}
  async channels() {
    const rows:any[]=[];let cursor='';
    for(let i=0;i<100;i++){const out=await this.call('conversations.list',{limit:200,types:'public_channel,private_channel',exclude_archived:true,...(cursor?{cursor}:{})});rows.push(...(out.channels??[]));cursor=out.response_metadata?.next_cursor??'';if(!cursor)break;}
    return rows;
  }
  async channel(id:string){return this.call('conversations.info',{channel:id});}
  async send(channel:string,text:string){return this.call('chat.postMessage',{channel,text,mrkdwn:false,unfurl_links:false,unfurl_media:false});}
}
