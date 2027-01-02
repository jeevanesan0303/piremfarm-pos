import {correctedFixedAmount,saleLineAmount} from '../utils/salePricing';
import {INITIAL_ORDERS,INITIAL_PRODUCTS,INITIAL_CUSTOMERS} from '../data/mockData';
import {readLocal,writeLocal,generateLocalId,getSnapshot,restoreLocalSnapshot} from '../lib/localStore';
import {Order,OrderItem,WholesaleOrder,WholesaleOrderItem,ShopPayment,ShopPaymentMethod,Product} from '../types';
import {inventoryService,getAvailableStock,getUnitFactorToBase} from './inventoryService';
import {shopService} from './shopService';
import {wholesaleService} from './wholesaleService';
import {shopPaymentService} from './shopPaymentService';

export type SaleCorrection={lines:{quantity:number;price:number}[];discount:number;notes:string;paidAmount?:number;reason:string};
const money=(n:number)=>Math.round(n*100)/100;
const quantity=(n:number)=>Math.round(n*1000)/1000;
const sameMoney=(a:number,b:number)=>Math.abs(a-b)<.005;
function transaction<T>(fn:()=>T):T{
 const backup=getSnapshot();
 try{return fn()}catch(error){restoreLocalSnapshot(backup);throw error}
}
const matchItems=(p:Order,w:WholesaleOrder)=>p.items.length===w.items.length&&w.items.every((i,k)=>{const line=p.items[k];return (line.productId||line.product.id)===i.productId&&line.quantity===i.quantity&&(line.sellingUnit||line.product.unit)===i.sellingUnit&&sameMoney(line.price,i.wholesaleUnitPrice)});
export function matchingPosOrder(w:WholesaleOrder,orders:Order[]):Order|undefined{
 if(w.posOrderId)return orders.find(o=>o.id===w.posOrderId);
 const linked=/POS Wholesale Sale \(([^)]+)\)/.exec(w.notes||'')?.[1];
 if(linked)return orders.find(o=>o.id===linked);
 const candidates=orders.filter(o=>(o.saleType==='Wholesale'||o.type==='Wholesale Sale')&&o.shopId===w.shopId&&sameMoney(o.total,w.grandTotal)&&Math.abs(Date.parse(o.createdAt)-Date.parse(w.createdAt))<60000&&matchItems(o,w));
 return candidates.length===1?candidates[0]:undefined;
}
const paymentStatus=(total:number,paid:number)=>paid>=total?'Paid':paid>0?'Partially Paid':'Unpaid';
type BaseLine={id:string;qty:number};
export function changeCompletedSale(invoice:string,supply:boolean,patch:SaleCorrection|null,performer:string,voidReason?:string){
 return transaction(()=>{
 const orders=readLocal<Order[]>('orders',INITIAL_ORDERS),products=readLocal<Product[]>('products',INITIAL_PRODUCTS);
 const wholesales=wholesaleService.getAll(),allPayments=shopPaymentService.getAll(),shops=shopService.getAll();
 const retail=!supply?orders.find(o=>o.id===invoice&&o.status==='Completed'&&o.saleType!=='Wholesale'&&o.type!=='Wholesale Sale'):undefined;
 const w=supply?wholesales.find(o=>o.invoiceNumber===invoice&&o.orderStatus==='Delivered'):undefined;
 if(!retail&&!w)throw new Error('Completed invoice not found.');
 if(w&&w.stockDeducted===false)throw new Error('The invoice does not have confirmed stock deduction; reconcile it before correction.');
 const beforeTotal=w?.grandTotal??retail!.total;
 const beforePaid=w?.paidAmount??retail!.paidAmount??beforeTotal;
 const reason=(patch?.reason||voidReason||'').trim();if(!reason)throw new Error('Enter a correction reason.');
 const linkedPayments=w?allPayments.filter(p=>p.allocations.some(x=>x.wholesaleOrderId===w.id)):[];
 const initialPayments=linkedPayments.filter(p=>p.notes===`POS Wholesale payment (${w?.invoiceNumber})`&&p.allocations.length===1&&p.shopId===w?.shopId);
 const manualPayments=linkedPayments.filter(p=>!initialPayments.some(x=>x.id===p.id));
 if(w&&!patch&&manualPayments.length)throw new Error('Delete or reverse subsequent shop payment receipts first, then cancel this invoice.');
 if(w&&initialPayments.length>1)throw new Error('Multiple original payments found. Reconcile the ledger before correcting this invoice.');
 const originalPayment=initialPayments[0];const mirror=w?matchingPosOrder(w,orders):undefined;
 const originalLines=w?w.items.map(i=>({id:i.productId,qty:i.baseQuantity,unit:i.sellingUnit,quantity:i.quantity,price:i.wholesaleUnitPrice})):retail!.items.map(i=>({id:i.productId||i.product.id,qty:i.baseQuantity??i.quantity*getUnitFactorToBase(i.product,i.sellingUnit||i.product.unit),unit:i.sellingUnit||i.product.unit,quantity:i.quantity,price:i.price}));
 if(patch&&patch.lines.length!==originalLines.length)throw new Error('Invoice changed; reopen it before editing.');
 const normalized=patch?patch.lines.map((l,i)=>{const old=originalLines[i],product=products.find(p=>p.id===old.id);if(!product)throw new Error('Product no longer exists in stock records.');const q=Number(l.quantity),price=Number(l.price);if(!Number.isFinite(q)||q<0||!Number.isFinite(price)||price<=0||((old.unit!=='kg'&&old.unit!=='g')&&!Number.isSafeInteger(q))||Math.abs(q-quantity(q))>1e-8)throw new Error('Enter valid quantities and positive prices.');const factor=old.quantity>0?old.qty/old.quantity:getUnitFactorToBase(product,old.unit);return {quantity:q,price:money(price),base:quantity(q*factor),product,old,fixedAmount:retail?correctedFixedAmount(retail.items[i],q,money(price)):undefined}}):[];
 const subtotal=money(normalized.reduce((s,i)=>s+saleLineAmount(i),0));const discount=patch?money(Number(patch.discount)):0;const delivery=w?.deliveryCharge||0;
 if(patch&&(!normalized.some(i=>i.quantity>0)||!Number.isFinite(discount)||discount<0||discount>subtotal+delivery))throw new Error('Use at least one item and a valid discount, or cancel the invoice.');
 const oldTaxBase=retail?Math.max(0,retail.subtotal-retail.discount):0;const tax=patch&&retail&&oldTaxBase>0?money((subtotal-discount)*retail.tax/oldTaxBase):0;
 const total=patch?money(subtotal-discount+delivery+tax):0;if(patch&&total<=0)throw new Error('Corrected invoice total must be greater than zero.');
 const paid=patch?(w?money(patch.paidAmount??beforePaid):total):0;
 if(!Number.isFinite(paid)||paid<0||paid>total)throw new Error('Amount paid must be between zero and the corrected total.');
 if(w&&manualPayments.length&&!sameMoney(paid,beforePaid))throw new Error('Later collections exist. Keep the collected amount unchanged or correct those receipts first.');
 if(w&&!manualPayments.length&&beforePaid>0&&!originalPayment&&!sameMoney(paid,beforePaid))throw new Error('Original payment receipt could not be verified. Keep payment unchanged or reconcile the account first.');
 const shop=w?shops.find(s=>s.id===w.shopId):undefined;
 const ledger=shop?{...shop,totalPurchases:money(shop.totalPurchases+total-beforeTotal),totalPayments:money(shop.totalPayments+paid-beforePaid),currentOutstandingBalance:money(shop.currentOutstandingBalance+(total-paid)-(beforeTotal-beforePaid)),updatedAt:new Date().toISOString()}:undefined;
 if(w&&(!shop||!ledger||[ledger.totalPurchases,ledger.totalPayments,ledger.currentOutstandingBalance].some(v=>!Number.isFinite(v)||v<0)))throw new Error('Shop ledger is inconsistent. Reconcile the account first.');
 if(patch&&ledger&&shop&&shop.creditLimit>0&&ledger.currentOutstandingBalance>shop.creditLimit&&ledger.currentOutstandingBalance>shop.currentOutstandingBalance)throw new Error('The corrected invoice exceeds the shop credit limit.');
 const collect=(lines:BaseLine[])=>{const result=new Map<string,number>();for(const l of lines){const p=products.find(x=>x.id===l.id);if(!p||!Number.isFinite(l.qty)||l.qty<0)throw new Error('Stock item could not be verified.');const id=p.linkedStockProductId||p.id;result.set(id,quantity((result.get(id)||0)+l.qty))}return result};
 const previous=collect(originalLines),next=collect(normalized.map(i=>({id:i.old.id,qty:i.base})));
 const changes=[...new Set([...previous.keys(),...next.keys()])].map(id=>({id,delta:quantity((previous.get(id)||0)-(next.get(id)||0))}));
 for(const c of changes){const p=products.find(i=>i.id===c.id);if(!p||-c.delta>getAvailableStock(p,products)+0.0001)throw new Error('Insufficient stock for '+(p?.name||c.id)+'.');}
 const audit={id:generateLocalId('correction'),invoice,action:patch?'Edit':'Cancel',reason,performedBy:performer,createdAt:new Date().toISOString(),previous:w||retail,previousPayments:linkedPayments,correctedTotal:total,correctedPaid:paid};
 let nextOrders=orders;
 if(retail){
  const items:OrderItem[]=normalized.flatMap((line,i)=>line.quantity>0?[{...retail.items[i],quantity:line.quantity,price:line.price,baseQuantity:line.base,fixedAmount:line.fixedAmount}]:[]);
  const corrected:Order=patch?{...retail,items,subtotal,discount,tax,total,paidAmount:paid,changeAmount:0,paymentStatus:'Paid',notes:patch.notes.trim()||undefined}:{...retail,status:'Cancelled',paymentStatus:'Refunded',notes:[retail.notes,'Cancelled: '+reason].filter(Boolean).join(' · ')};
  nextOrders=orders.map(o=>o.id===retail.id?corrected:o);
  const customer=retail.customerId?readLocal('customers',INITIAL_CUSTOMERS).find(c=>c.id===retail.customerId):undefined;
  if(customer){const list=readLocal('customers',INITIAL_CUSTOMERS);const updated={...customer,totalOrders:Math.max(0,customer.totalOrders-(patch?0:1)),totalSpent:Math.max(0,money(customer.totalSpent+total-beforeTotal)),updatedAt:new Date().toISOString()};writeLocal('customers',list.map(c=>c.id===customer.id?updated:c))}
 }else if(w&&ledger){
  const items:WholesaleOrderItem[]=normalized.flatMap((line,i)=>line.quantity>0?[{...w.items[i],quantity:line.quantity,baseQuantity:line.base,wholesaleUnitPrice:line.price,lineTotal:money(line.price*line.quantity)}]:[]);
  const updated:WholesaleOrder=patch?{...w,items,subtotal,discount,grandTotal:total,paidAmount:paid,outstandingAmount:money(total-paid),paymentStatus:paymentStatus(total,paid),notes:patch.notes.trim()||undefined,posOrderId:mirror?.id||w.posOrderId,updatedAt:new Date().toISOString()}:{...w,orderStatus:'Cancelled',deliveryStatus:'Cancelled',stockDeducted:false,stockReserved:false,paidAmount:0,outstandingAmount:0,paymentStatus:'Unpaid',notes:[w.notes,'Cancelled: '+reason].filter(Boolean).join(' · '),updatedAt:new Date().toISOString()};
  wholesaleService.saveAll(wholesales.map(o=>o.id===w.id?updated:o));shopService.saveAll(shops.map(s=>s.id===ledger.id?ledger:s));
  if(!manualPayments.length&&(!sameMoney(paid,beforePaid)||!patch)){
   if(originalPayment){shopPaymentService.saveAll(allPayments.flatMap(p=>p.id!==originalPayment.id?[p]:paid>0?[{...p,paymentAmount:paid,allocations:[{...p.allocations[0],allocatedAmount:paid}]}]:[]));}
   else if(paid>0){const method:ShopPaymentMethod=mirror&&['Cash','Card','Bank Transfer','Cheque'].includes(mirror.paymentMethod)?mirror.paymentMethod as ShopPaymentMethod:'Cash';shopPaymentService.create({shopId:w.shopId,shopName:w.shopName,allocations:[{wholesaleOrderId:w.id,invoiceNumber:w.invoiceNumber,allocatedAmount:paid}],paymentDate:w.orderDate,paymentAmount:paid,paymentMethod:method,receivedBy:performer,notes:`POS Wholesale payment (${w.invoiceNumber})`});}
  }
  if(mirror){const mirrorItems:OrderItem[]=items.map(i=>({itemId:i.id,productId:i.productId,product:{...products.find(p=>p.id===i.productId)!,name:i.productName},quantity:i.quantity,sellingUnit:i.sellingUnit,baseQuantity:i.baseQuantity,price:i.wholesaleUnitPrice}));const corrected:Order=patch?{...mirror,items:mirrorItems,subtotal,discount,tax:0,total,paidAmount:paid,changeAmount:0,paymentStatus:paid===total?'Paid':paid?'Partially Paid':'Pending',notes:patch.notes}:{...mirror,status:'Cancelled',paymentStatus:'Refunded'};nextOrders=orders.map(o=>o.id===mirror.id?corrected:o)}
 }
 for(const c of changes){if(c.delta===0)continue;inventoryService.adjustStock({productId:c.id,deltaBaseQty:c.delta,movementType:c.delta>0?'Customer Return':w?'Wholesale Sale':'Retail Sale',referenceId:invoice,reason:patch?'Invoice correction: '+reason:'Invoice cancelled: '+reason,performedBy:performer})}
 writeLocal('orders',nextOrders);writeLocal('sale_corrections',[audit,...readLocal<any[]>('sale_corrections',[])]);
 return {orders:nextOrders,products:readLocal('products',INITIAL_PRODUCTS),batches:inventoryService.getBatches(),movements:inventoryService.getMovements(),shops:shopService.getAll(),wholesales:wholesaleService.getAll(),payments:shopPaymentService.getAll(),customers:readLocal('customers',INITIAL_CUSTOMERS)};
 });
}
