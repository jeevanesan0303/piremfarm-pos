// Test-only Supabase contract fixture. Never use this server with real data.
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export const owner={id:'11111111-1111-4111-8111-111111111111',email:'ppirem41@gmail.com',created_at:'2026-01-01T00:00:00Z'};
export const staff={id:'22222222-2222-4222-8222-222222222222',email:'fixture@example.test'};
export async function fixture({port=0}={}){
 const state={revision:0,ownerId:owner.id,collections:Object.fromEntries('products orders customers shops wholesale_orders shop_payments supplier_purchases supplier_payments suppliers stock_batches stock_movements stock_wastage employees expenses salaries notifications held_orders sale_corrections sales_sessions'.split(' ').map(k=>[k,[]]))};
 Object.assign(state.collections,{categories:[{id:'cat-eggs',name:'Eggs',description:'',image:'',productsCount:0,status:'Active'},{id:'cat-chicken',name:'Chicken',description:'',image:'',productsCount:0,status:'Active'}],store_settings:{},cashier_permissions:{},wholesale_orders_sequence:0,shop_payments_sequence:0,supplier_purchases_sequence:0,supplier_payments_sequence:0});
 state.collections.employees.push({id:'staff-1',authUserId:staff.id,userType:'POS Access',name:'Fixture cashier',email:staff.email,username:staff.email,role:'Cashier',status:'Active',permissions:['pos'],pin:''});
 const committed=new Map();
 const fake=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');let input;const body=[];for await(const c of req)body.push(c);try{input=JSON.parse(Buffer.concat(body).toString())}catch{}
  const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
  if(url.pathname==='/auth/v1/token'&&input?.password==='test-only-pass'&&[owner.email,staff.email].includes(input.email)){
   const user=input.email===owner.email?owner:staff;return reply(200,{user,access_token:user.id,refresh_token:'refresh-'+user.id});
  }
  if(url.pathname==='/auth/v1/user'){const user=[owner,staff].find(v=>req.headers.authorization==='Bearer '+v.id);return user?reply(200,user):reply(401,{message:'invalid token'});}
  if(url.pathname==='/auth/v1/logout')return reply(200,{});
  if(url.pathname.endsWith('/piremfarmpos_read'))return reply(200,state);
  if(url.pathname.endsWith('/piremfarmpos_commit')){
   if(committed.has(input.p_mutation_id))return reply(200,{revision:committed.get(input.p_mutation_id).revision,duplicate:true});
   if(input.p_expected!==state.revision)return reply(409,{message:'Workspace changed'});
   Object.assign(state.collections,input.p_changes);state.revision++;committed.set(input.p_mutation_id,{revision:state.revision,actor:input.p_actor});return reply(200,{revision:state.revision});
  }
  if(url.pathname.endsWith('/piremfarmpos_mutations')){const id=url.searchParams.get('mutation_id')?.slice(3);const saved=committed.get(id),actor=url.searchParams.get('actor_id')?.slice(3);return reply(200,saved&&(!actor||saved.actor===actor)?[{revision:saved.revision}]:[]);}
  return reply(400,{message:'Mock route not supported'});
 });
 fake.listen(0,'127.0.0.1');await once(fake,'listening');
 // Reserve a local port then release it for the backend child.
 const tmp=http.createServer();tmp.listen(port,'127.0.0.1');await once(tmp,'listening');const backendPort=tmp.address().port;await new Promise(r=>tmp.close(r));
 const origin='http://127.0.0.1:'+backendPort;
 const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env:{...process.env,PORT:String(backendPort),HOST:'127.0.0.1',SUPABASE_URL:'http://127.0.0.1:'+fake.address().port,SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',APP_ORIGIN:origin,COOKIE_SECURE:'false',R2_ACCOUNT_ID:''},stdio:['ignore','pipe','pipe']});
 const stop=async()=>{child.kill();await once(child,'exit').catch(()=>{});await new Promise(r=>fake.close(r));};
 try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Backend did not start')),5000);child.stdout.on('data',b=>{if(b.toString().includes('listening')){clearTimeout(timer);resolve();}});child.on('exit',()=>{clearTimeout(timer);reject(new Error('Backend exited'));});});}catch(e){await stop();throw e;}
 return {origin,state,stop};
}
