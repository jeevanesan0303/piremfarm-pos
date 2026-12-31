import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,owner,staff} from './mock-supabase.mjs';
import {imageType,signRequest} from '../r2.mjs';
test('R2 validates image types and signs requests deterministically',()=>{
 assert.deepEqual(imageType(Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])),['image/png','png']);
 assert.throws(()=>imageType(Buffer.from('<svg>unsafe</svg>')),/Only PNG/);
 const options={account:'account',access:'key',secret:'secret',bucket:'piremfarmpos',key:'images/sample.png',method:'PUT',body:Buffer.from('image'),type:'image/png',now:new Date('2026-01-01T00:00:00Z')};
 const signed=signRequest(options);assert.equal(signed.url,'https://account.r2.cloudflarestorage.com/piremfarmpos/images/sample.png');
 assert.match(signed.headers.Authorization,/SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
 assert.deepEqual(signed,signRequest(options));
});
test('backend: Auth, cloud write/reload, conflicts, permissions and invalid image',async()=>{
 const f=await fixture();
 try{
 const call=async(path,method='GET',data,token)=>fetch(f.origin+'/api'+path,{method,headers:{...(token?{Cookie:token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 assert.equal((await call('/session')).status,401);
 assert.equal((await call('/auth/login','POST',{email:owner.email,password:'wrong'})).status,400);
 const login=await call('/auth/login','POST',{email:owner.email,password:'test-only-pass'});assert.equal(login.status,200);
 const token=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');let initial=await login.json();assert.equal(initial.user.role,'Admin');assert.equal(initial.revision,0);
 const product={id:'egg-1',name:'White Egg',stock:30,reservedStock:0,price:45};
 const request={revision:0,mutationId:randomUUID(),action:'saveFarmProduct',changes:{products:[product]}};
 let saved=await call('/state','PUT',request,token);assert.equal(saved.status,200);assert.equal((await saved.json()).revision,1);
 assert.deepEqual((await (await call('/session','GET',undefined,token)).json()).collections.products,[product]);
 const retry=await call('/state','PUT',request,token);assert.equal(retry.status,200);assert.equal((await retry.json()).duplicate,true);
 assert.equal((await call('/state','PUT',{...request,mutationId:randomUUID()},token)).status,409);
 const staffLogin=await call('/auth/login','POST',{email:staff.email,password:'test-only-pass'});
 const staffToken=staffLogin.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const staffData=await staffLogin.json();assert.equal(staffData.user.role,'Cashier');assert.deepEqual(staffData.collections.employees,[]);
 assert.equal((await call('/state','PUT',{revision:1,mutationId:randomUUID(),action:'updateSettings',changes:{store_settings:{storeName:'Not allowed'}}},staffToken)).status,403);
 assert.equal((await call('/state','PUT',{revision:1,mutationId:randomUUID(),action:'holdCurrentCart',changes:{orders:[]}},staffToken)).status,403);
 assert.equal((await fetch(f.origin+'/api/images',{method:'POST',headers:{Cookie:token},body:'not an image'})).status,400);
 assert.equal((await call('/auth/logout','POST',{},token)).status,200);
 }finally{await f.stop();}
});
