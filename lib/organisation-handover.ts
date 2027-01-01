export type HandoverKind='organisation-claim'|'organisation-invite';
export const handoverStorageKey='quizmint-organisation-handover';
export function handoverKind(value:unknown):value is HandoverKind{return value==='organisation-claim'||value==='organisation-invite';}
export function handoverPath(kind:unknown,token:unknown):string|null{
 if(!handoverKind(kind)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
 return (kind==='organisation-claim'?'/organisations/claim#':'/organisations/invite#')+token;
}
