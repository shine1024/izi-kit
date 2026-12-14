import {execFileSync} from 'node:child_process';
import type {SecretRef} from './types.ts';
export function secret(ref:SecretRef):string {
  if(!ref||!ref.name) throw new Error('인증정보 참조가 없습니다.');
  if(ref.kind==='env') {
    if(!/^[A-Z_][A-Z0-9_]*$/.test(ref.name))throw new Error('잘못된 환경변수 이름입니다.');
    const value=process.env[ref.name];if(value)return value;
  } else if(ref.kind==='keychain') {
    if(process.platform!=='darwin')throw new Error('Keychain 인증정보는 macOS에서만 사용 가능합니다.');
    try {return execFileSync('/usr/bin/security',['find-generic-password','-s','izi-kit','-a',ref.name,'-w'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
    catch {throw new Error('Keychain에서 인증정보를 찾을 수 없습니다: '+ref.name);}
  }
  throw new Error('인증정보가 설정되지 않았습니다: '+ref.name);
}
