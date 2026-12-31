import {createHmac,createHash,randomUUID} from 'node:crypto';
const sha = data=>createHash('sha256').update(data).digest('hex');
const hmac=(key,msg)=>createHmac('sha256',key).update(msg).digest();
const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function imageType(body){
 if(body.length>=12&&body.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return ['image/png','png'];
 if(body.length>=4&&body[0]===255&&body[1]===216&&body[2]===255)return ['image/jpeg','jpg'];
 if(body.length>=12&&body.toString('ascii',0,4)==='RIFF'&&body.toString('ascii',8,12)==='WEBP')return ['image/webp','webp'];
 throw Object.assign(new Error('Only PNG, JPEG and WebP images are supported.'),{status:400});
}
export function signRequest({account,access,secret,bucket,method,key,body=Buffer.alloc(0),type,now=new Date()}){
 const host=account+'.r2.cloudflarestorage.com';
 const path='/'+encode(bucket)+'/'+key.split('/').map(encode).join('/');
 const stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,'');
 const date=stamp.slice(0,8),payloadHash=sha(body);
 const headers={host,'x-amz-content-sha256':payloadHash,'x-amz-date':stamp,...(type?{'content-type':type}:{})};
 const signed=Object.keys(headers).sort();
 const canonical=[method,path,'',signed.map(k=>k+':'+headers[k]+'\n').join(''),signed.join(';'),payloadHash].join('\n');
 const scope=date+'/auto/s3/aws4_request';
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+secret,date),'auto'),'s3'),'aws4_request');
 const signature=hmac(signingKey,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex');
 return {url:'https://'+host+path,headers:{...headers,Authorization:'AWS4-HMAC-SHA256 Credential='+access+'/'+scope+', SignedHeaders='+signed.join(';')+', Signature='+signature}};
}
async function call(method,key,body,type){
 const {R2_ACCOUNT_ID:account,R2_ACCESS_KEY_ID:access,R2_SECRET_ACCESS_KEY:secret,R2_BUCKET:bucket}=process.env;
 if(!account||!access||!secret||!bucket)throw Object.assign(new Error('Cloudflare R2 is not configured on the backend.'),{status:503});
 const signed=signRequest({account,access,secret,bucket,method,key,body,type});
 const response=await fetch(signed.url,{method,headers:signed.headers,...(method==='PUT'?{body}:{}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Object.assign(new Error(response.status===404?'Image not found.':'R2 storage request failed.'),{status:response.status===404?404:502});
 return response;
}
export async function uploadImage(body){
 const [mime,ext]=imageType(body);const key='images/'+randomUUID()+'.'+ext;
 await call('PUT',key,body,mime);return '/api/images/'+key.split('/').at(-1);
}
export async function readImage(name){
 if(!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(name))throw Object.assign(new Error('Image not found.'),{status:404});
 return call('GET','images/'+name);
}
