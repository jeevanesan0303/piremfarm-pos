import type { Employee, Order } from '../types';
import type { CloudState } from './localStore';

const KEY='piremfarmpos.offline.v1';
const LEASE='piremfarmpos.offline.session';
const INVOICE_SEQ='piremfarmpos.invoice.sequence.v1';

function rememberInvoiceSequence(orders:Order[]):number{
 const saved=Number(localStorage.getItem(INVOICE_SEQ)||'0');
 const last=orders.reduce((max,order)=>{
  const match=/^Pirem(\d{8})$/.exec(order.id);
  return match?Math.max(max,Number(match[1])):max;
 },Number.isSafeInteger(saved)&&saved>=0?saved:0);
 localStorage.setItem(INVOICE_SEQ,String(last));
 return last;
}
export function nextInvoiceNumber(orders:Order[]):string{
 const next=rememberInvoiceSequence(orders)+1;
 if(next>99999999)throw new Error('Invoice number limit reached.');
 localStorage.setItem(INVOICE_SEQ,String(next));
 return 'Pirem'+String(next).padStart(8,'0');
}
const MAX_AGE=12*60*60*1000;
type PendingSale={mutationId:string;order:Order};
type DeviceState={actor:string;leaseUntil:number;version:string;state:CloudState;queue:PendingSale[];issue?:string};
let networkDown=!navigator.onLine;
let issue='';
let version='';
export const actorId=(u:Employee)=>u.authUserId||u.id;
export const offlineEvent=()=>window.dispatchEvent(new Event('pirem-offline-change'));
export function readDevice():DeviceState|null{
 try{const raw=localStorage.getItem(KEY);if(!raw)return null;const x=JSON.parse(raw);if(!x||!Array.isArray(x.queue)||!x.state||typeof x.actor!=='string'||typeof x.version!=='string')throw Error();return x;}
 catch{throw new Error('Offline storage is unreadable. Do not clear browser data; contact the administrator.');}
}
function saveDevice(record:DeviceState){
 const next={...record,version:crypto.randomUUID()};
 try{localStorage.setItem(KEY,JSON.stringify(next));}
 catch{throw new Error('Device storage is full or unavailable. The bill was not saved. Do not clear browser data while bills are pending.');}
 version=next.version;offlineEvent();return next;
}
export function withOfflineLock<T>(fn:()=>Promise<T>):Promise<T>{
 // Web Locks serializes writes across tabs; require a supported browser for offline billing.
 if(navigator.locks)return navigator.locks.request('piremfarmpos-device-write',{mode:'exclusive'},fn);
 return fn();
}
function safeUser(u:Employee):Employee{
 // No passwords, access/refresh tokens, staff payroll or customer history in the offline store.
 return {id:u.id,authUserId:u.authUserId,name:u.name,username:u.username,email:u.email,role:u.role,status:u.status,permissions:u.permissions,userType:u.userType,pin:'',phone:'',photo:'',salary:0,attendance:'Present',createdAt:u.createdAt};
}
function minimalState(state:CloudState,queue:PendingSale[]):CloudState{
 const c=state.collections;
 rememberInvoiceSequence([...(c.orders||[]),...queue.map(q=>q.order)]);
 return {revision:state.revision,user:safeUser(state.user),collections:{
  products:c.products||[],categories:c.categories||[],stock_batches:(c.stock_batches||[]).filter((b:any)=>b.remainingQuantity>0),
  stock_movements:[],orders:queue.map(q=>q.order),store_settings:c.store_settings||{},cashier_permissions:c.cashier_permissions||{},
 }};
}
export function cacheSession(state:CloudState){
 const old=readDevice(),actor=actorId(state.user);
 if(old?.queue.length){
  if(old.actor!==actor)throw new Error('Pending bills belong to another staff login. Sign in with the original account to sync them.');
  saveDevice({...old,leaseUntil:Date.now()+MAX_AGE,state:{...old.state,user:safeUser(state.user)},issue:old.issue?.startsWith('Sign-in or POS permission required:')?undefined:old.issue});
  sessionStorage.setItem(LEASE,actor);return;
 }
 const allowed=state.user.role==='Admin'||state.user.permissions?.includes('pos');
 if(!allowed){if(old&&!old.queue.length)localStorage.removeItem(KEY);sessionStorage.removeItem(LEASE);return;}
 try{
  saveDevice({actor,leaseUntil:Date.now()+MAX_AGE,version:'',state:minimalState(state,[]),queue:[]});
  sessionStorage.setItem(LEASE,actor);
 }catch(e){if(old?.queue.length)throw e;/* Online use remains available; offline saves will explicitly fail. */}
}
export function cachedSession(onlineUser?:Employee):CloudState|null{
 const record=readDevice();if(!record)return null;
 if(onlineUser&&record.actor!==actorId(onlineUser))throw new Error('Pending bills belong to another staff login. Use the original account.');
 if(!onlineUser&&(sessionStorage.getItem(LEASE)!==record.actor||record.leaseUntil<Date.now()))return null;
 if(onlineUser){sessionStorage.setItem(LEASE,record.actor);}
 version=record.version;networkDown=!onlineUser;issue=record.issue||'';offlineEvent();
 return {...structuredClone(record.state),user:onlineUser||record.state.user};
}
export function deviceInfo(){
 let record:DeviceState|null=null;let storageError='';
 try{record=readDevice()}catch(e){storageError=(e as Error).message;}
 return {offline:networkDown||!navigator.onLine||!!record?.queue.length,pending:record?.queue.length||0,issue:storageError||record?.issue||issue,leaseValid:!!record&&record.leaseUntil>=Date.now()&&sessionStorage.getItem(LEASE)===record.actor};
}
export function setNetworkDown(value:boolean,message=''){networkDown=value;issue=message;offlineEvent();}
export function stageSale(state:CloudState,mutationId:string,order:Order){
 if(!navigator.locks)throw new Error('Offline-safe checkout needs a current Chrome or Edge browser (secure context).');
 const actor=actorId(state.user),old=readDevice();
 if(!old||old.actor!==actor||sessionStorage.getItem(LEASE)!==actor)throw new Error('Offline storage is not ready. Reconnect and sign in before billing.');
 if(old.version!==version)throw new Error('Another tab updated this device. Reload this tab before saving a bill.');
 if(old.issue)throw new Error('Resolve the pending receipt sync problem before entering another bill.');
 if(old.leaseUntil<Date.now()&&(networkDown||!navigator.onLine||old.queue.length))throw new Error('Offline session expired. Reconnect and sign in before entering a new bill.');
 // The queue and projected stock are one atomic localStorage write. Do this before
 // acknowledging a sale, including online cash sales that may lose their response.
 const queue=[...old.queue,{mutationId,order:structuredClone(order)}];
 if(queue.length>500)throw new Error('500 unsynced bills reached. Reconnect before creating another bill.');
 saveDevice({...old,queue,state:minimalState(state,queue),issue:undefined});
}
export const getQueue=()=>readDevice()?.queue||[];
export const pendingReceipt=(id:string)=>getQueue().some(x=>x.order.id===id);
export function markSyncIssue(message:string){
 const old=readDevice();if(old)saveDevice({...old,issue:message});
}
export function acknowledgeSale(mutationId:string,fresh:CloudState){
 const old=readDevice();if(!old||old.actor!==actorId(fresh.user)||old.queue[0]?.mutationId!==mutationId)throw new Error('Pending queue changed. Reload and retry sync.');
 const queue=old.queue.slice(1);
 saveDevice({...old,queue,leaseUntil:Date.now()+MAX_AGE,state:queue.length?{...old.state,collections:{...old.state.collections,orders:queue.map(q=>q.order)}}:minimalState(fresh,[]),issue:undefined});
}
export function invalidateOfflineLease(){
 sessionStorage.removeItem(LEASE);
 const old=readDevice();if(old)saveDevice({...old,leaseUntil:0});
}
export function clearOfflineSession(){
 const record=readDevice();if(record?.queue.length)throw new Error('Sync pending bills before signing out.');
 localStorage.removeItem(KEY);sessionStorage.removeItem(LEASE);version='';issue='';networkDown=false;offlineEvent();
}
export function downloadPending(){
 const record=readDevice();if(!record?.queue.length)return;
 // Recovery copy; it is not a database import and does not remove local receipts.
 const blob=new Blob([JSON.stringify({format:'piremfarm-pending-v1',actor:record.actor,queue:record.queue},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='pirem-farm-pending-sales-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
