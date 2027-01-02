// A post-sign-in destination is only ever a same-site path: no absolute or
// protocol-relative URLs, no backslashes (browsers treat /\host as //host),
// and no bouncing back into the sign-in flow itself.
export function safeReturnTo(value:unknown):string|null{
 if(typeof value!=='string'||!value||value.length>512)return null;
 if(!value.startsWith('/')||value.startsWith('//')||value.includes('\\')||/[\s\u0000-\u001f\u007f]/.test(value))return null;
 let url:URL;try{url=new URL(value,'https://app.local');}catch{return null;}
 if(url.origin!=='https://app.local')return null;
 if(url.pathname==='/login'||url.pathname.startsWith('/api/auth/'))return null;
 return url.pathname+url.search+url.hash;
}
