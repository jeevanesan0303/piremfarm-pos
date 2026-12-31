import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative} from 'node:path';
const root=resolve('dist');
async function walk(dir){const entries=await readdir(dir,{withFileTypes:true});const result=[];for(const entry of entries){const path=resolve(dir,entry.name);if(entry.isDirectory())result.push(...await walk(path));else if(entry.name!=='sw.js'&&!entry.name.endsWith('.map'))result.push(path);}return result;}
const files=await walk(root);
const hash=createHash('sha256');for(const f of files.sort()){hash.update(relative(root,f));hash.update(await readFile(f));}
const urls=files.map(f=>'/'+relative(root,f).replaceAll('\\','/'));
const cache='piremfarm-app-'+hash.digest('hex').slice(0,16);
await writeFile(resolve(root,'sw.js'),`
const CACHE=${JSON.stringify(cache)}, ASSETS=${JSON.stringify(urls)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('piremfarm-app-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname==='/sw.js')return;
 if(e.request.mode==='navigate'){
  e.respondWith((async()=>{try{const response=await fetch(e.request,{signal:AbortSignal.timeout(4000)});if(response.ok)return response;}catch{}return (await caches.match('/index.html'))||Response.error();})());
 }else if(ASSETS.includes(url.pathname)){
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(url.pathname))||fetch(e.request)));
 }
});
`);
console.log('Offline application shell generated:',urls.length,'files.');
