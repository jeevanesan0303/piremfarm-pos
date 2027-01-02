import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,owner} from './mock-supabase.mjs';
import {buildRetailReplayChanges} from '../offline-sales.mjs';
import {validatedLineAmount} from '../sale-pricing.mjs';

const chicken={id:'chicken-test',name:'Broiler Chicken',category:'Chicken',categoryId:'cat-chicken',stock:10,reservedStock:0,price:1400,wholesalePrice:1400,purchasePrice:1000,lowStockAlert:1,image:'',barcode:'',sku:'CHK',tax:0,unit:'kg',allowedSellingUnits:['kg'],status:'Active',isStockItem:true};
const actor={name:'Fixture'};
const seed=state=>{state.collections.products=[structuredClone(chicken)];state.collections.stock_batches=[{id:'batch-chicken',batchNumber:'OPEN-TEST',productId:chicken.id,productName:chicken.name,receivedDate:'2026-12-30',initialQuantity:10,remainingQuantity:10,costPerBaseUnit:1000,unit:'kg',status:'Active'}];};
const order=(id,amount=1000,quantity=.714,rate=1400)=>({id,saleType:'Retail',customerId:null,shopId:null,customerName:'Walk-in Customer',status:'Completed',paymentMethod:'Cash',paymentStatus:'Paid',items:[{productId:chicken.id,product:chicken,quantity,sellingUnit:'kg',baseQuantity:quantity,price:rate,...(amount===undefined?{}:{fixedAmount:amount})}],subtotal:amount,discount:0,tax:0,total:amount,paidAmount:amount,changeAmount:0,type:'Retail Sale',createdAt:new Date().toISOString()});
test('exact requested price and gram weight are validated; invalid overrides are rejected',()=>{
 const line=order('PF-TEST-0001').items[0];
 assert.equal(validatedLineAmount(line,chicken,'kg',1,1400),1000);
 assert.equal(validatedLineAmount({price:1400,quantity:.5},chicken,'kg',1,1400),700);
 for(const bad of [{...line,fixedAmount:1},{...line,quantity:.5},{...line,baseQuantity:.2},{...line,fixedAmount:null},{...line,fixedAmount:1000.001},{...line,price:1399.99}]){
  assert.throws(()=>validatedLineAmount(bad,chicken,'kg',1,1400),/Invalid amount-based sale/);
 }
 assert.throws(()=>validatedLineAmount(line,chicken,'kg',1,1400,true),/Invalid amount-based sale/);
 assert.throws(()=>validatedLineAmount(line,{...chicken,category:'Eggs'},'kg',1,1400),/Invalid amount-based sale/);
});
test('online checkout and offline replay preserve exact amount and stock, including duplicate retry',async()=>{
 const f=await fixture();
 try{
  seed(f.state);
  const login=await fetch(f.origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:owner.email,password:'test-only-pass'})});assert.equal(login.status,200);
  const cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  const send=(path,method,body)=>fetch(f.origin+'/api/'+path,{method,headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const first=order('PF-AMOUNT-ONLINE-1');
  const changes=buildRetailReplayChanges(f.state,actor,first);
  const commit=await send('state','PUT',{revision:0,mutationId:randomUUID(),action:'processPayment',changes});
  assert.equal(commit.status,200,await commit.clone().text());
  assert.equal(f.state.collections.orders[0].items[0].fixedAmount,1000);
  assert.equal(f.state.collections.orders[0].total,1000);
  assert.equal(f.state.collections.products[0].stock,9.286);
  const pending={mutationId:randomUUID(),order:order('PF-AMOUNT-OFFLINE-2')};
  const replay=await send('offline-sales','POST',pending);assert.equal(replay.status,200,await replay.clone().text());
  assert.equal(f.state.collections.orders.length,2);
  assert.equal(f.state.collections.orders[0].items[0].fixedAmount,1000);
  assert.equal(f.state.collections.products[0].stock,8.572);
  assert.equal(f.state.collections.stock_batches[0].remainingQuantity,8.572);
  assert.equal((await send('offline-sales','POST',pending)).status,200);
  assert.equal(f.state.collections.products[0].stock,8.572);
  assert.equal((await send('offline-sales','POST',{mutationId:randomUUID(),order:order('PF-AMOUNT-BAD-001',1000,.5)})).status,400);
  assert.equal((await send('offline-sales','POST',{mutationId:randomUUID(),order:order('PF-AMOUNT-BAD-002',14000,10)})).status,400);
  assert.equal(f.state.collections.orders.length,2);
  const regular=order('PF-WEIGHT-001',700,.5);delete regular.items[0].fixedAmount;
  assert.equal((await send('offline-sales','POST',{mutationId:randomUUID(),order:regular})).status,200);
  assert.equal(f.state.collections.products[0].stock,8.072);
  assert.equal(f.state.collections.orders[0].total,700);
 }finally{await f.stop();}
});
