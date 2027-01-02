// Rebuild a pending retail cash sale from the CURRENT database snapshot.
// Never submit the stale product, stock or order collections from a device.
import {validatedLineAmount} from './sale-pricing.mjs';
import { randomUUID } from 'node:crypto';
const q=n=>Math.round(n*1000)/1000;
const assert=(test,msg)=>{if(!test){const e=new Error(msg);e.status=400;throw e;}};
export function buildRetailReplayChanges(snap,actor,source){
 const c=snap.collections;
 assert(source&&typeof source.id==='string'&&/^(Pirem\d{8}|PF-[A-Z0-9-]{5,80})$/.test(source.id),'Invalid pending receipt number.');
 assert(source.saleType==='Retail'&&source.paymentMethod==='Cash'&&source.paymentStatus==='Paid'&&source.status==='Completed'&&!source.customerId&&!source.shopId,'Offline sync supports paid walk-in cash sales only.');
 assert(Array.isArray(source.items)&&source.items.length>0&&source.items.length<=200,'Invalid items.');
 assert(Number.isFinite(Date.parse(source.createdAt))&&Date.parse(source.createdAt)<=Date.now()+300000,'Invalid sale date. Check the POS device clock.');
 assert(!c.orders.some(o=>o.id===source.id),'Receipt ID already exists. Do not enter this bill again; ask an administrator to reconcile it.');
 assert(Number.isFinite(source.changeAmount)&&source.changeAmount>=0,'Invalid change amount.');
 const products=structuredClone(c.products),batches=structuredClone(c.stock_batches),movements=structuredClone(c.stock_movements);
 const items=[];
 for(const [i,line] of source.items.entries()){
  const p=c.products.find(x=>x.id===(line.productId||line.product?.id));
  assert(p?.status==='Active','A product from '+source.id+' is no longer active.');
  const unit=line.sellingUnit||p.unit;
  assert((p.allowedSellingUnits||[p.unit]).includes(unit),'Selling unit changed for '+p.name+'.');
  const conv=p.unitConversions?.find(x=>x.unit===unit);
  const factor=conv?.factorToBase??(unit==='Tray'?30:unit==='Dozen'?12:unit==='g'&&p.unit==='kg'?0.001:1);
  const price=conv?.retailPrice??Math.round(p.price*factor*100)/100;
  assert(Number.isFinite(line.quantity)&&line.quantity>0&&Number.isFinite(factor)&&factor>0&&Math.abs(price-line.price)<0.001,'Price or quantity changed for '+p.name+'. Review the pending receipt before retrying.');
  validatedLineAmount(line,p,unit,factor,price);
  const amount=q(line.quantity*factor);
  assert(amount>0&&Math.abs(amount-line.quantity*factor)<0.00001&&(!/egg/i.test(p.category+' '+p.name)||Number.isInteger(amount)),'Invalid base quantity.');
  const target=products.find(x=>x.id===(p.linkedStockProductId||p.id));
  assert(target&&q(target.stock-amount)>=Number(target.reservedStock||0),'Insufficient current stock for '+p.name+'. Review pending receipt '+source.id+'.');
  const before=target.stock;target.stock=q(before-amount);target.updatedAt=new Date().toISOString();
  for(const linked of products.filter(x=>x.linkedStockProductId===target.id)){linked.stock=target.stock;linked.reservedStock=target.reservedStock;}
  let remaining=amount;
  for(const batch of batches.filter(b=>b.productId===target.id&&b.remainingQuantity>0).sort((a,b)=>(a.expiryDate||'9999').localeCompare(b.expiryDate||'9999'))){
   if(remaining<=0)break;const take=Math.min(batch.remainingQuantity,remaining);batch.remainingQuantity=q(batch.remainingQuantity-take);remaining=q(remaining-take);if(batch.remainingQuantity===0)batch.status='Depleted';
  }
  movements.unshift({id:'mov-'+randomUUID(),productId:target.id,productName:target.name,movementType:'Retail Sale',quantity:-amount,unit:target.unit,previousStock:before,newStock:target.stock,referenceId:source.id,reason:'Retail POS Sale ('+line.quantity+' '+unit+')',performedBy:actor.name,createdAt:new Date().toISOString()});
  items.push({itemId:source.id+'-item-'+i,productId:p.id,product:p,quantity:line.quantity,sellingUnit:unit,baseQuantity:amount,price,...(line.fixedAmount===undefined?{}:{fixedAmount:line.fixedAmount})});
 }
 const time=new Date(source.createdAt);
 const order={id:source.id,saleType:'Retail',customerId:null,customerName:'Walk-in Customer',customerPhone:'',shopId:null,cashierName:actor.name,items,subtotal:source.subtotal,discount:source.discount,tax:source.tax,total:source.total,paidAmount:source.paidAmount,changeAmount:source.changeAmount,type:'Retail Sale',status:'Completed',paymentMethod:'Cash',paymentStatus:'Paid',date:time.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Colombo'}),time:time.toLocaleTimeString('en-LK',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Colombo'}),createdAt:source.createdAt,notes:typeof source.notes==='string'?source.notes.slice(0,2000):undefined};
 return {orders:[order,...c.orders],products,stock_batches:batches,stock_movements:movements};
}
