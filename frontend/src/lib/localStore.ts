// Working copy for existing domain services. Only a narrow POS catalog and
// durable pending retail cash receipts are stored on the authenticated device.
import {api,CloudError} from './cloudApi';
import type {Employee,Order} from '../types';
import {actorId,cacheSession,deviceInfo,getQueue,readDevice,stageSale,acknowledgeSale,markSyncIssue,setNetworkDown,invalidateOfflineLease} from './offlineStore';
export interface CloudState {revision:number;collections:Record<string,any>;user:Employee}
let data:Record<string,any>={};
let revision=0;
let user:Employee|null=null;
let operation:{action:string;before:Record<string,any>;mutationId:string;committed:boolean}|null=null;
export const getSnapshot=()=>structuredClone(data);
export function installCloudState(state:CloudState,cache=true){data=structuredClone(state.collections);revision=state.revision;user=state.user;if(cache)cacheSession(state);}
export function clearAppStorage(){data={};revision=0;operation=null;user=null;}
export function readLocal<T>(key:string,fallback:T):T{return structuredClone(Object.hasOwn(data,key)?data[key]:fallback);}
export function writeLocal<T>(key:string,value:T):void{if(!operation)throw new Error('This change must be made through a cloud save action.');data[key]=structuredClone(value);}
export function restoreLocalSnapshot(snapshot:Record<string,any>){data=structuredClone(snapshot);}
export function generateLocalId(prefix:string):string{return prefix+'-'+crypto.randomUUID();}
export function startMutation(action:string){
 if(operation)throw new Error('Another change is being saved. Please wait.');
 if(deviceInfo().offline&&action!=='processPayment')throw new Error('Reconnect and sync pending bills before changing other records.');
 operation={action,before:getSnapshot(),mutationId:crypto.randomUUID(),committed:false};
}
export const isMutating=()=>!!operation;
export const getCloudUser=()=>user;
export async function syncQueuedSales():Promise<boolean>{
 if(!user||!navigator.onLine)return false;
 const record=readDevice();
 if(record?.queue.length&&record.actor!==actorId(user))throw new Error('Sign in with the original cashier to sync these bills.');
 let latest:CloudState|undefined;
 while(getQueue().length){
  const entry=getQueue()[0];
  try{latest=await api<CloudState>('/offline-sales','POST',entry);}
  catch(e){
   const transient=e instanceof CloudError&&(e.status===0||e.status>=500||e.status===429);
   const message=e instanceof Error?e.message:'Unable to sync pending bill.';
   if(transient)setNetworkDown(true);
   else if(e instanceof CloudError&&(e.status===401||e.status===403)){markSyncIssue('Sign-in or POS permission required: '+message);invalidateOfflineLease();}
   else markSyncIssue('Receipt '+entry.order.id+': '+message);
   return false;
  }
  acknowledgeSale(entry.mutationId,latest);
 }
 if(latest)installCloudState(latest,false);
 setNetworkDown(false);return true;
}
export async function flushMutation(){
 if(!operation||operation.committed)return;
 const op=operation;
 const changes=Object.fromEntries(Object.entries(data).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(op.before[k])));
 if(!Object.keys(changes).length){op.committed=true;return;}
 const order=op.action==='processPayment'?(changes.orders as Order[]|undefined)?.find(x=>!(op.before.orders||[]).some((prior:Order)=>prior.id===x.id)):undefined;
 const eligible=order&&order.saleType==='Retail'&&order.paymentMethod==='Cash'&&!order.customerId&&!order.shopId;
 if(eligible&&user){
  stageSale({revision,collections:data,user},op.mutationId,order);
  // A persisted receipt is now acknowledged locally, even if network sync fails.
  op.committed=true;
  try{await syncQueuedSales()}catch(e){setNetworkDown(true,e instanceof Error?e.message:'Pending sync failed.');}
  return;
 }
 if(deviceInfo().offline)throw new Error('Only walk-in retail cash bills can be saved offline.');
 const payload={revision,mutationId:op.mutationId,action:op.action,changes};
 let result:{revision:number};
 try{result=await api('/state','PUT',payload);}
 catch(e){if(!(e instanceof CloudError)||e.status!==0)throw e;result=await api('/state','PUT',payload);}
 revision=result.revision;op.committed=true;
 if(user)try{cacheSession({revision,collections:data,user});}catch{ /* committed cloud mutation must not be reported failed */ }
}
export function rollbackMutation(){if(operation&&!operation.committed)data=operation.before;}
export function endMutation(){operation=null;}
