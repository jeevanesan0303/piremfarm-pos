import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,owner} from './mock-supabase.mjs';
export const egg={id:'egg-test',name:'Brown Egg',category:'Eggs',categoryId:'cat-eggs',stock:100,reservedStock:5,price:55,wholesalePrice:51,purchasePrice:40,lowStockAlert:10,image:'',barcode:'',sku:'EGG',tax:0,unit:'Piece',allowedSellingUnits:['Piece','Dozen','Tray'],status:'Active',isStockItem:true};
export function seed(state){state.collections.products=[structuredClone(egg)];state.collections.stock_batches=[{id:'batch-fixture',batchNumber:'OPEN-TEST',productId:egg.id,productName:egg.name,receivedDate:'2026-12-30',initialQuantity:100,remainingQuantity:100,costPerBaseUnit:40,unit:'Piece',status:'Active'}];}
const sale=(id,quantity=2,price=55)=>({id,saleType:'Retail',customerId:null,shopId:null,customerName:'Walk-in Customer',status:'Completed',paymentMethod:'Cash',paymentStatus:'Paid',items:[{productId:egg.id,product:egg,quantity,sellingUnit:'Piece',baseQuantity:quantity,price}],subtotal:quantity*price,discount:0,tax:0,total:quantity*price,paidAmount:quantity*price,changeAmount:0,type:'Retail Sale',createdAt:new Date().toISOString()});
test('offline cash replay uses current stock, posts one receipt exactly once, and rejects conflicts',async()=>{
 const f=await fixture();try{
  seed(f.state);
  const login=await fetch(f.origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:owner.email,password:'test-only-pass'})});
  assert.equal(login.status,200);
  const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const record={mutationId:randomUUID(),order:sale('PF-OFFLINE-TEST-001',10)};
  const send=body=>fetch(f.origin+'/api/offline-sales',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  // Another device changes stock between offline sale and reconnect.
  f.state.collections.products[0].stock=95;f.state.collections.stock_batches[0].remainingQuantity=95;f.state.revision++;
  const first=await send(record);assert.equal(first.status,200,await first.clone().text());
  assert.equal(f.state.collections.products[0].stock,85);
  assert.equal(f.state.collections.stock_batches[0].remainingQuantity,85);
  assert.equal(f.state.collections.orders.length,1);assert.equal(f.state.collections.stock_movements.length,1);
  const retry=await send(record);assert.equal(retry.status,200);assert.equal(f.state.collections.products[0].stock,85);assert.equal(f.state.collections.orders.length,1);
  assert.equal((await send({mutationId:randomUUID(),order:sale('PF-OFFLINE-TEST-002',81)})).status,400);
  assert.equal((await send({mutationId:randomUUID(),order:sale('PF-OFFLINE-TEST-003',1,1)})).status,400);
  assert.equal(f.state.collections.orders.length,1);
  assert.equal((await fetch(f.origin+'/api/offline-sales',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)})).status,401);
 }finally{await f.stop();}
});
