import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,extname,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {uploadImage,readImage} from './r2.mjs';
import {validatedLineAmount} from './sale-pricing.mjs';
import {buildRetailReplayChanges} from './offline-sales.mjs';
const {SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY}=process.env;
const base=SUPABASE_URL?.replace(/\/$/,'');
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
const secure=process.env.COOKIE_SECURE==='true';
const dist=resolve(dirname(fileURLToPath(import.meta.url)),'../frontend/dist');
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
function assert(test,status,message){if(!test)throw new ApiError(status,message);}
function configured(){assert(base&&SUPABASE_ANON_KEY&&SUPABASE_SERVICE_ROLE_KEY,503,'Configure backend/.env with Supabase project URL and keys.');}
async function remote(path,{method='GET',body,token,key=SUPABASE_SERVICE_ROLE_KEY}={}){
 configured();
 const response=await fetch(base+path,{method,headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 const raw=await response.text();let data;try{data=JSON.parse(raw)}catch{data=null}
 if(!response.ok){
  const status=response.status===409?409:response.status===429?429:response.status===401?401:response.status===403?403:response.status>=500?502:400;
  const message=status===409?'Workspace changed on another device. Reload before retrying.':status===401?'Session expired or invalid credentials.':status===429?'Too many requests. Try again later.':status===502?'Supabase is unavailable.':(data?.msg||data?.message||data?.error_description||'Supabase request failed.');
  throw new ApiError(status,String(message).slice(0,250));
 }
 return data;
}
const auth=(path,options={})=>remote('/auth/v1/'+path,{key:SUPABASE_ANON_KEY,...options});
const rpc=(name,body={})=>remote('/rest/v1/rpc/piremfarmpos_'+name,{method:'POST',body});
const snapshot=()=>rpc('read');
function cookie(name,value,maxAge){return name+'='+encodeURIComponent(value)+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x.length===2).map(([k,v])=>[k,decodeURIComponent(v)]));}
const clearCookies=res=>res.setHeader('Set-Cookie',[cookie('pf_access','',0),cookie('pf_refresh','',0)]);
function setCookies(res,data){res.setHeader('Set-Cookie',[cookie('pf_access',data.access_token,7*86400),cookie('pf_refresh',data.refresh_token,30*86400)]);}
async function session(req,res){
 const c=cookies(req);assert(c.pf_access||c.pf_refresh,401,'Sign in to continue.');
 try{if(c.pf_access)return {user:await auth('user',{token:c.pf_access}),token:c.pf_access};}catch(e){if(e.status!==401&&e.status!==403)throw e;}
 assert(c.pf_refresh,401,'Session expired. Sign in again.');
 try{const data=await auth('token?grant_type=refresh_token',{method:'POST',body:{refresh_token:c.pf_refresh}});setCookies(res,data);return {user:data.user,token:data.access_token};}catch(e){if(e.status===400||e.status===401){clearCookies(res);throw new ApiError(401,'Session expired. Sign in again.');}throw e;}
}
function profile(user,snap){
 const list=snap.collections.employees||[];
 if(user.id===snap.ownerId){
  const p=list.find(e=>e.id==='emp-admin')||{};
  return {...p,id:'emp-admin',authUserId:user.id,userType:'POS Access',name:p.name||'Pirem Pirem',email:user.email,username:user.email,phone:p.phone||'',role:'Admin',pin:'',photo:p.photo||'',salary:p.salary||0,attendance:p.attendance||'Present',status:'Active',permissions:[],createdAt:p.createdAt||user.created_at||new Date().toISOString()};
 }
 const p=list.find(e=>e.authUserId===user.id&&e.userType==='POS Access'&&e.status==='Active');
 assert(p,403,'This account does not have active Pirem Farm POS access.');
 const {passwordVerifier,pin,...safe}=p;
 return {...safe,email:user.email,username:user.email,pin:''};
}
async function authContext(req,res){
 const s=await session(req,res);const snap=await snapshot();return {...s,snap,profile:profile(s.user,snap)};
}
function visible(snap,p){
 const collections=structuredClone(snap.collections);
 if(p.role==='Admin'){
  if(!collections.employees.some(e=>e.id==='emp-admin')&&p.id==='emp-admin')collections.employees.unshift(p);
  else if(p.id==='emp-admin')collections.employees=collections.employees.map(e=>e.id==='emp-admin'?p:e);
 }else{
  collections.employees=[];
  collections.salaries=[];
  if(!p.permissions?.includes('expenses'))collections.expenses=[];
 }
 return {revision:snap.revision,collections,user:p};
}
const groups={
 pos:['processPayment','holdCurrentCart','resumeHeldOrder','deleteHeldOrder'],
 products:['saveFarmProduct','addProduct','updateProduct'],
 categories:['addCategory','updateCategory'],
 customers:['addCustomer','updateCustomer'],
 shops:['addShop','updateShop'],
 wholesaleOrders:['createWholesaleOrder','updateWholesaleOrder','confirmWholesaleOrder','deliverWholesaleOrder','updateWholesaleDeliveryStatus'],
 shopPayments:['recordShopPayment'],
 suppliers:['addSupplier','updateSupplier'],
 purchases:['createPurchase','updatePurchase','receivePurchaseStock'],
 supplierPayments:['recordSupplierPayment'],
 inventory:['recordStockAdjustment'],
 wastage:['recordWastage'],
 expenses:['addExpense','updateExpense'],
};
const keysets={
 pos:['orders','products','stock_batches','stock_movements','customers','shops','wholesale_orders','wholesale_orders_sequence','shop_payments','shop_payments_sequence','held_orders'],
 products:['products'],categories:['categories','products'],customers:['customers'],shops:['shops'],
 wholesaleOrders:['wholesale_orders','wholesale_orders_sequence','products','stock_batches','stock_movements','shops'],
 shopPayments:['shop_payments','shop_payments_sequence','wholesale_orders','shops'],
 suppliers:['suppliers'],purchases:['supplier_purchases','supplier_purchases_sequence','products','stock_batches','stock_movements','suppliers','supplier_payments','supplier_payments_sequence'],
 supplierPayments:['supplier_payments','supplier_payments_sequence','supplier_purchases','suppliers'],
 inventory:['products','stock_batches','stock_movements'],wastage:['stock_wastage','products','stock_batches','stock_movements'],expenses:['expenses']
};
const allowedActions=new Set([...Object.values(groups).flat(),'deleteProduct','deleteCategory','deleteCustomer','deleteSupplier','removeFarmShop','correctFarmBill','editEggSale','deleteEggSale','cancelWholesaleOrder','editShopPayment','deleteShopPayment','editPurchase','deletePurchase','cancelPurchase','editSupplierPayment','deleteSupplierPayment','updateOrder','updateOrderStatus','updateOrderPaymentStatus','deactivateOrder','restoreOrder','permanentlyDeleteOrder','addEmployee','updateEmployee','deleteEmployee','setEmployeeStatus','updateEmployeePermissions','addSalary','updateSalary','deleteSalary','deleteExpense','updateSettings','updateCashierPermissions','markNotificationAsRead','markAllNotificationsAsRead','clearNotifications','correctWastage']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateChanges(input,p,snap){
 assert(input&&Number.isSafeInteger(input.revision)&&input.revision>=0&&UUID.test(input.mutationId||'')&&allowedActions.has(input.action),400,'Invalid save request.');
 assert(input.changes&&typeof input.changes==='object'&&!Array.isArray(input.changes),400,'Invalid collections.');
 const c=input.changes;
 if(input.action==='correctWastage')assert(p.role==='Admin'&&Object.keys(c).every(k=>['stock_wastage','products','stock_batches','stock_movements'].includes(k)),403,'Administrator stock correction required.');
 for(const [key,val] of Object.entries(c)){
  assert(Object.hasOwn(snap.collections,key),400,'Unknown collection.');
  assert(Array.isArray(snap.collections[key])?Array.isArray(val):typeof val===typeof snap.collections[key],400,'Invalid collection format.');
  if(Array.isArray(val)){
   assert(val.every(v=>v&&typeof v==='object'&&!Array.isArray(v)),400,'Invalid records.');
   const ids=val.map(v=>v.id).filter(v=>typeof v==='string');assert(new Set(ids).size===ids.length,400,'Duplicate record ID.');
  }
  if(JSON.stringify(val).includes('data:image/'))throw new ApiError(400,'Upload images to R2 before saving records.');
 }
 if(p.role!=='Admin'){
  const module=Object.keys(groups).find(k=>groups[k].includes(input.action));
  assert(module&&p.permissions?.includes(module),403,'You do not have permission for this action.');
  assert(Object.keys(c).every(k=>keysets[module].includes(k)),403,'A collection is outside your assigned permissions.');
  if(module==='pos'&&input.action!=='processPayment')assert(Object.keys(c).every(k=>k==='held_orders'),403,'Held bill actions may only update held bills.');
  if(module==='pos'&&('wholesale_orders'in c||'shop_payments'in c||'shops'in c))assert(p.permissions.includes('wholesaleOrders'),403,'Wholesale access required.');
 }
 if(input.action==='processPayment'){
  const previous=snap.collections.orders;
  assert(c.orders&&previous.every(row=>c.orders.some(r=>r.id===row.id&&isDeepStrictEqual(r,row))),403,'Existing sales cannot be altered by checkout.');
  const rows=c.orders.filter(row=>!previous.some(r=>r.id===row.id));
  assert(rows.length===1&&rows[0].status==='Completed'&&rows[0].items?.length>0,400,'Checkout must create one valid completed sale.');
  const order=rows[0],wholesale=order.saleType==='Wholesale';
  assert(wholesale||order.saleType==='Retail',400,'Invalid sale type.');
  const money=n=>Math.round(n*100)/100, near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<0.001;
  let subtotal=0;const stockDelta=new Map();
  for(const line of order.items){
   const product=snap.collections.products.find(v=>v.id===(line.productId||line.product?.id));
   assert(product?.status==='Active'&&Number.isFinite(line.quantity)&&line.quantity>0,400,'Invalid sale product or quantity.');
   const unit=line.sellingUnit||product.unit;
   assert((product.allowedSellingUnits||[product.unit]).includes(unit),400,'Invalid selling unit.');
   const conversion=product.unitConversions?.find(v=>v.unit===unit);
   const factor=conversion?.factorToBase??(unit==='Tray'?30:unit==='Dozen'?12:unit==='g'&&product.unit==='kg'?0.001:1);
   const price=(wholesale?conversion?.wholesalePrice:conversion?.retailPrice)??money((wholesale?product.wholesalePrice:product.price)*factor);
   assert(price>0&&near(line.price,price)&&(!line.baseQuantity||near(line.baseQuantity,line.quantity*factor)),400,'Sale price or quantity changed. Reload the product catalog.');
   if(product.unit==='Piece')assert(Number.isInteger(line.quantity)&&Number.isInteger(line.quantity*factor),400,'Egg quantities must be whole numbers.');
   if(wholesale)assert(/\beggs?\b/i.test(product.category+' '+product.name),400,'Wholesale sales are for eggs only.');
   const canonical=product.linkedStockProductId||product.id;
   stockDelta.set(canonical,(stockDelta.get(canonical)||0)+line.quantity*factor);
   subtotal+=validatedLineAmount(line,product,unit,factor,price,wholesale);
  }
  subtotal=money(subtotal);
  assert(near(order.subtotal,subtotal)&&Number.isFinite(order.discount)&&order.discount>=0&&order.discount<subtotal&&near(order.tax,0)&&near(order.total,money(subtotal-order.discount)),400,'Invalid bill totals.');
  if(order.discount>0&&p.role!=='Admin')assert(p.permissions?.includes('discounts'),403,'Discount permission required.');
  assert(Number.isFinite(order.paidAmount)&&order.paidAmount>=0&&order.paidAmount<=order.total&&(!wholesale?near(order.paidAmount,order.total):true),400,'Invalid payment.');
  assert(['Cash','Card','Bank Transfer','Cheque','Credit'].includes(order.paymentMethod)&&(!wholesale?order.paymentMethod!=='Credit':true)&& (order.paymentMethod!=='Credit'||near(order.paidAmount,0)),400,'Invalid payment method.');
  assert(c.products&&c.stock_batches&&c.stock_movements,400,'Checkout must save stock records with its sale.');
  assert(c.products.length===snap.collections.products.length,400,'Checkout may not add or delete products.');
  for(const before of snap.collections.products){
   const after=c.products.find(v=>v.id===before.id),delta=stockDelta.get(before.linkedStockProductId||before.id)||0;
   assert(after&&near(after.stock,Math.round((before.stock-delta)*1000)/1000)&&near(Number(after.reservedStock||0),Number(before.reservedStock||0))&&after.stock>=Number(before.reservedStock||0),400,'Stock allocation is inconsistent.');
   for(const k of Object.keys(before))if(!['stock','updatedAt','expiryDate'].includes(k))assert(isDeepStrictEqual(before[k],after[k]),400,'Checkout cannot change product master data.');
  }
  if(wholesale){
   const shop=snap.collections.shops.find(v=>v.id===order.shopId&&v.status==='Active');
   assert(shop&&c.wholesale_orders&&c.shops,400,'Wholesale sale needs an active shop and invoice.');
   const invoice=c.wholesale_orders.find(v=>v.posOrderId===order.id);
   assert(invoice&&near(invoice.grandTotal,order.total)&&near(invoice.paidAmount,order.paidAmount)&&near(invoice.outstandingAmount,money(order.total-order.paidAmount)),400,'Wholesale invoice totals do not match the receipt.');
  }
 }
 if(c.products)assert(c.products.every(v=>Number.isFinite(v.stock)&&v.stock>=0&&Number.isFinite(v.price)&&v.price>=0&&Number(v.reservedStock||0)>=0&&Number(v.reservedStock||0)<=v.stock),400,'Invalid product stock or price.');
 if(c.employees){
  assert(p.role==='Admin',403,'Administrator access required.');
  for(const e of c.employees){
   assert(!e.passwordVerifier&&!e.password&&!e.newPassword&&!e.pin,400,'Do not store login credentials in employee records.');
   if(e.id==='emp-admin')assert(e.role==='Admin'&&e.status==='Active'&&e.authUserId===snap.ownerId,400,'Owner account must remain active.');
   else if(e.userType==='POS Access')assert(UUID.test(e.authUserId||'')&&e.authUserId!==snap.ownerId,400,'POS staff need a separate Supabase Auth account.');
  }
  const authIds=c.employees.filter(e=>e.userType==='POS Access').map(e=>e.authUserId);assert(new Set(authIds).size===authIds.length,400,'Duplicate login account.');
 }
}
async function bytes(req,max){let n=0;const parts=[];for await(const chunk of req){n+=chunk.length;if(n>max)throw new ApiError(413,'Upload or request is too large.');parts.push(chunk)}return Buffer.concat(parts);}
async function json(req){try{return JSON.parse((await bytes(req,20*1024*1024)).toString('utf8'))}catch(e){if(e.status)throw e;throw new ApiError(400,'Invalid JSON request.');}}
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
const attempts=new Map();
function rate(req,key){const ip=req.socket.remoteAddress||'unknown',id=ip+':'+key,now=Date.now();const entry=attempts.get(id);if(attempts.size>10000)attempts.clear();if(!entry||entry.until<now)attempts.set(id,{count:1,until:now+60000});else{entry.count++;assert(entry.count<=15,429,'Too many attempts. Try again in one minute.');}}
function validateEmail(email){return typeof email==='string'&&email.length<255&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);}
function passwordOK(password){return typeof password==='string'&&password.length>=8&&password.length<=128;}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpeg':'image/jpeg','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.woff2':'font/woff2'};
async function staticFile(path,res){
 let target=resolve(dist,'.'+path);assert(target===dist||target.startsWith(dist+sep),404,'Not found.');
 try{if(!(await stat(target)).isFile())target=resolve(dist,'index.html');}catch{if(extname(path))throw new ApiError(404,'Not found.');target=resolve(dist,'index.html');}
 try{await stat(target)}catch{throw new ApiError(503,'Build the frontend first, or use Vite development server.');}
 res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Cache-Control':path.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});
 createReadStream(target).pipe(res);
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');
 try{
  const url=new URL(req.url,'http://localhost'),path=decodeURIComponent(url.pathname),method=req.method;
  if(!['GET','HEAD'].includes(method)){
   assert(!req.headers.origin||req.headers.origin===origin,403,'Origin not allowed.');
   assert(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),403,'Cross-origin request blocked.');
  }
  if(path==='/api/health'&&method==='GET')return send(res,200,{ok:true,configured:!!(base&&SUPABASE_ANON_KEY&&SUPABASE_SERVICE_ROLE_KEY),r2Configured:!!(process.env.R2_ACCOUNT_ID&&process.env.R2_ACCESS_KEY_ID&&process.env.R2_SECRET_ACCESS_KEY&&process.env.R2_BUCKET)});
  if(path==='/api/auth/login'&&method==='POST'){
   rate(req,'login');const {email,password}=await json(req);assert(validateEmail(email)&&typeof password==='string',400,'Enter a valid email and password.');
   const data=await auth('token?grant_type=password',{method:'POST',body:{email:email.trim().toLowerCase(),password}});
   const snap=await snapshot(),p=profile(data.user,snap);setCookies(res,data);return send(res,200,visible(snap,p));
  }
  if(path==='/api/auth/logout'&&method==='POST'){
   try{const s=await session(req,res);await auth('logout?scope=local',{method:'POST',token:s.token});}catch{}clearCookies(res);return send(res,200,{ok:true});
  }
  if(path==='/api/auth/reset'&&method==='POST'){
   rate(req,'reset');const {email}=await json(req);assert(validateEmail(email),400,'Enter a valid email.');
   await auth('recover?redirect_to='+encodeURIComponent(origin+'/'),{method:'POST',body:{email}});return send(res,200,{ok:true});
  }
  if(path==='/api/auth/recover'&&method==='POST'){
   rate(req,'recover');const {token,password}=await json(req);assert(typeof token==='string'&&passwordOK(password),400,'Invalid reset request.');
   const user=await auth('user',{token});profile(user,await snapshot());
   await auth('user',{method:'PUT',token,body:{password}});clearCookies(res);return send(res,200,{ok:true});
  }
  if(path==='/api/session'&&method==='GET'){const c=await authContext(req,res);return send(res,200,visible(c.snap,c.profile));}
  if(path==='/api/offline-sales'&&method==='POST'){
   let c=await authContext(req,res);
   const input=await json(req);
   assert(UUID.test(input?.mutationId||''),400,'Invalid pending mutation.');
   assert(c.profile.role==='Admin'||c.profile.permissions?.includes('pos'),403,'POS permission required.');
   for(let attempt=0;attempt<3;attempt++){
    const prior=await remote('/rest/v1/piremfarmpos_mutations?select=revision&mutation_id=eq.'+input.mutationId+'&actor_id=eq.'+c.user.id);
    if(prior.length)return send(res,200,visible(c.snap,c.profile));
    const changes=buildRetailReplayChanges(c.snap,c.profile,input.order);
    const payload={revision:c.snap.revision,mutationId:input.mutationId,action:'processPayment',changes};
    validateChanges(payload,c.profile,c.snap);
    try{
     await rpc('commit',{p_expected:payload.revision,p_mutation_id:payload.mutationId,p_actor:c.user.id,p_action:payload.action,p_changes:changes});
     const latest=await snapshot();
     return send(res,200,visible(latest,profile(c.user,latest)));
    }catch(e){if(e.status!==409||attempt===2)throw e;c=await authContext(req,res);}
   }
  }
  if(path==='/api/state'&&method==='PUT'){
   const c=await authContext(req,res),input=await json(req);
   if(input?.revision!==c.snap.revision&&UUID.test(input?.mutationId||'')){
    const prior=await remote('/rest/v1/piremfarmpos_mutations?select=revision&mutation_id=eq.'+input.mutationId+'&actor_id=eq.'+c.user.id);
    if(prior.length)return send(res,200,{revision:prior[0].revision,duplicate:true});
    throw new ApiError(409,'Workspace changed on another device. Reload before retrying.');
   }
   validateChanges(input,c.profile,c.snap);
   const out=await rpc('commit',{p_expected:input.revision,p_mutation_id:input.mutationId,p_actor:c.user.id,p_action:input.action,p_changes:input.changes});return send(res,200,out);
  }
  if(path==='/api/auth/password'&&method==='POST'){
   const c=await authContext(req,res),{currentPassword,newPassword}=await json(req);assert(passwordOK(newPassword)&&typeof currentPassword==='string',400,'A password of at least 8 characters is required.');
   await auth('token?grant_type=password',{method:'POST',body:{email:c.user.email,password:currentPassword}});
   await auth('user',{method:'PUT',token:c.token,body:{password:newPassword}});return send(res,200,{ok:true});
  }
  if(path==='/api/auth/email'&&method==='POST'){
   const c=await authContext(req,res),{email}=await json(req);assert(c.profile.role==='Admin'&&validateEmail(email),400,'Enter a valid email.');
   await auth('user',{method:'PUT',token:c.token,body:{email}});return send(res,200,{ok:true});
  }
  if(path==='/api/staff/credentials'&&method==='POST'){
   const c=await authContext(req,res);assert(c.profile.role==='Admin',403,'Administrator access required.');
   const {employeeId,email,password}=await json(req);assert(validateEmail(email)&&passwordOK(password),400,'Valid email and a password of at least 8 characters are required.');
   if(employeeId){
    const staff=c.snap.collections.employees.find(e=>e.id===employeeId&&e.id!=='emp-admin');
    assert(staff?.authUserId&&staff.authUserId!==c.snap.ownerId,404,'Staff login not found.');
    const user=await remote('/auth/v1/admin/users/'+staff.authUserId,{method:'PUT',body:{email,password,email_confirm:true}});
    return send(res,200,{id:user.id||staff.authUserId});
   }
   const user=await remote('/auth/v1/admin/users',{method:'POST',body:{email,password,email_confirm:true}});
   return send(res,201,{id:user.id});
  }
  if(path==='/api/images'&&method==='POST'){
   const c=await authContext(req,res);assert(c.profile.role==='Admin'||c.profile.permissions?.some(p=>['products','categories','suppliers','customers'].includes(p)),403,'Image upload not permitted.');
   const file=await bytes(req,5*1024*1024);return send(res,201,{url:await uploadImage(file)});
  }
  if(path.startsWith('/api/images/')&&method==='GET'){
   await authContext(req,res);const image=await readImage(path.slice('/api/images/'.length));
   res.writeHead(200,{'Content-Type':image.headers.get('content-type')||'application/octet-stream','Cache-Control':'private, max-age=300'});res.end(Buffer.from(await image.arrayBuffer()));return;
  }
  if(path.startsWith('/api/'))throw new ApiError(404,'API route not found.');
  if(method==='GET')return await staticFile(path,res);
  throw new ApiError(405,'Method not allowed.');
 }catch(e){
  if(!res.headersSent)send(res,e.status||500,{message:e.status?e.message:'Unexpected server error. Check backend logs.'});
  if(!e.status)console.error(e.name,e.message);
 }
});
export { server };

if (process.env.CLOUDFLARE_WORKER !== 'true') {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || '127.0.0.1';

  server.listen(port, host, () => {
    console.log(`Pirem Farm POS backend listening on ${port}`);
  });
}
