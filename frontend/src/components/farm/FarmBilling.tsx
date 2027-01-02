import {amountWeight,saleLineAmount,supportsAmountPricing,validAmount} from '../../utils/salePricing';
import {confirmAction} from '../../lib/alerts';
import React,{useEffect,useRef,useState} from 'react';
import { Banknote, Bird, Check, ChevronRight, Egg, Minus, Plus, ReceiptText, ShoppingBasket, Store, Trash2, Truck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getAvailableStock,getUnitFactorToBase,getUnitPrice } from '../../services/inventoryService';
import { PaymentMethod, Product, SellingUnit } from '../../types';
import { ErrorMessage,Field,isEgg,money,ProductIcon,qty,round,SearchBox,Status,Empty } from './ui';

function QuantityInput({label,value,onCommit,disabled,decimal}:{label:string;value:number;onCommit:(n:number)=>void;disabled:boolean;decimal:boolean}){
 const [draft,setDraft]=useState(String(value));const [editing,setEditing]=useState(false);
 const finish=()=>{setEditing(false);const n=Number(draft);if(draft.trim()!==''&&Number.isFinite(n)&&n>=0&&(decimal||Number.isInteger(n))&&n!==value)onCommit(n)};
 return <input aria-label={label} type="text" inputMode={decimal?'decimal':'numeric'} value={editing?draft:String(value)} disabled={disabled} onFocus={e=>{setDraft(String(value));setEditing(true);e.target.select()}} onChange={e=>{const v=e.target.value;if((decimal?/^\d*\.?\d{0,3}$/:/^\d*$/).test(v))setDraft(v)}} onBlur={finish} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}/>;
}
function AmountEntry({product,rate,fixedAmount,available,disabled,onApply}:{product:Product;rate:number;fixedAmount?:number;available:number;disabled:boolean;onApply:(amount:number)=>void}){
 const [draft,setDraft]=useState(fixedAmount===undefined?'':String(fixedAmount));
 useEffect(()=>{setDraft(fixedAmount===undefined?'':String(fixedAmount))},[fixedAmount]);
 const amount=Number(draft),weight=amountWeight(amount,rate);
 const valid=validAmount(amount)&&Number.isFinite(weight)&&weight>0;
 const enough=valid&&weight<=available+0.0000001;
 const apply=()=>{if(enough&&!disabled)onApply(amount)};
 return <div className="pf-amount-entry">
   <label htmlFor={'amount-'+product.id}>Sell by amount (LKR)</label>
   <div className="pf-amount-controls"><input id={'amount-'+product.id} aria-label={product.name+' amount (LKR)'} inputMode="decimal" type="text" placeholder="e.g. 1000" value={draft} disabled={disabled} onChange={e=>{if(/^\d*\.?\d{0,2}$/.test(e.target.value))setDraft(e.target.value)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();apply()}}}/><button type="button" className="pf-btn secondary" aria-label={'Set amount for '+product.name} disabled={disabled||!enough} onClick={apply}>Set amount</button></div>
   <small className={draft&&valid&&!enough?'pf-amount-warning':''}>{!draft?'Or enter weight above.':!valid?'Enter an amount for at least 1 g.':!enough?'Not enough stock.':money(amount)+' ≈ '+weight.toFixed(3)+' kg ('+Math.round(weight*1000)+' g)'}</small>
   {fixedAmount!==undefined&&<small>Amount pricing active. Editing weight switches to kg pricing.</small>}
 </div>;
}
export function FarmBilling(){
 const a=useApp();
 const wholesale=a.posSaleType==='Wholesale';
 const allowedWholesale=!a.offlineMode&&(a.currentUser?.role==='Admin'||(a.currentUser?.permissions?a.currentUser.permissions.includes('wholesaleOrders'):a.cashierPermissions.wholesaleOrders));
 const [chosenUnits,setChosenUnits]=useState<Record<string,SellingUnit>>({});const [search,setSearch]=useState('');const [filter,setFilter]=useState('All');
 const [method,setMethod]=useState<PaymentMethod>('Cash');const [amount,setAmount]=useState('');const [payment,setPayment]=useState<'full'|'credit'|'partial'>('full');const [notes,setNotes]=useState('');
 const [busy,setBusy]=useState(false);const lock=useRef(false);const [error,setError]=useState('');
 const [customerName,setCustomerName]=useState('');
 const [confirming,setConfirming]=useState(false);
 const subtotal=round(a.cart.reduce((s,i)=>s+saleLineAmount(i),0));
 const total=round(Math.max(0,subtotal-a.cartDiscount));
 const shop=a.shops.find(s=>s.id===a.selectedShop?.id);
 const creditBill=wholesale&&payment==='credit';
 const hasPayment=amount.trim()!=='';
 const enteredAmount=hasPayment?Number(amount):0;
 const paid=creditBill?0:enteredAmount;
 const actualPaid=Math.max(0,Math.min(total,Number.isFinite(paid)?paid:0));
 const outstanding=round(total-actualPaid);
 const canDiscount=a.currentUser?.role==='Admin'||(a.currentUser?.permissions?a.currentUser.permissions.includes('discounts'):a.cashierPermissions.discounts);
 useEffect(()=>{setPayment('full');setAmount('');setError('');setFilter('All');setConfirming(false)},[a.posSaleType]);
 useEffect(()=>{if(!a.cart.length){setAmount('');setNotes('');setPayment('full');setConfirming(false);setCustomerName('')}},[a.cart.length]);
 useEffect(()=>{if(wholesale&&!allowedWholesale&&!a.offlineMode){a.clearCart();a.setPosSaleType('Retail')}},[wholesale,allowedWholesale,a.offlineMode]);
 const changeMode=async(next:'Retail'|'Wholesale')=>{if(next===a.posSaleType)return;if(a.cart.length&&!(await confirmAction('Start a new bill and clear the current items?')))return;a.clearCart();a.setPosSaleType(next)};
 const products=a.products.filter(p=>p.status==='Active'&&!p.linkedStockProductId&&(!wholesale||isEgg(p))&&(filter==='All'||(filter==='Eggs'?isEgg(p):!isEgg(p)))&&[p.name,p.sku,p.barcode].join(' ').toLowerCase().includes(search.toLowerCase()));
 const requested=(p:Product,except?:string)=>a.cart.filter(i=>(i.product.linkedStockProductId||i.product.id)===(p.linkedStockProductId||p.id)&&i.product.id!==except).reduce((s,i)=>s+(i.baseQuantity??i.quantity*getUnitFactorToBase(i.product,i.sellingUnit||i.product.unit)),0);
 const unitsFor=(p:Product):SellingUnit[]=>isEgg(p)?['Tray','Dozen','Piece']:p.allowedSellingUnits?.length?p.allowedSellingUnits:[p.unit];
 const step=(p:Product,u:SellingUnit)=>u==='kg'?0.5:1;
 const setQuantity=(p:Product,u:SellingUnit,value:number)=>{setError('');if(busy||!Number.isFinite(value)||value<0)return;if(u!=='kg'&&!Number.isInteger(value)){setError('Egg quantities must be whole numbers.');return;}value=Math.round(value*1000)/1000;const max=getAvailableStock(p,a.products)-requested(p,p.id);if(value*getUnitFactorToBase(p,u)>max+0.0001){setError('Not enough stock for '+p.name+'.');return;}const line=a.cart.find(i=>i.product.id===p.id);if(value===0){if(line)a.removeFromCart(p.id);return;}if(line){if((line.sellingUnit||p.unit)!==u)a.updateCartItemUnit(p.id,u);a.updateCartQuantity(p.id,value);}else a.addToCart(p,value,u)};
 const changeQuantity=(p:Product,u:SellingUnit,value:number)=>setQuantity(p,u,value);
 const changeUnit=async(p:Product,u:SellingUnit)=>{const line=a.cart.find(i=>i.product.id===p.id);if(line&&(line.sellingUnit||p.unit)!==u){const base=line.baseQuantity??line.quantity*getUnitFactorToBase(p,line.sellingUnit||p.unit);const converted=base/getUnitFactorToBase(p,u);const integer=u==='kg'||Number.isInteger(converted);if(!integer&&!(await confirmAction('This quantity does not convert exactly. Change unit and start with one '+u+'?')))return;const q=integer?converted:1;if(q*getUnitFactorToBase(p,u)>getAvailableStock(p,a.products)){setError('Not enough stock for this unit.');return;}setQuantity(p,u,q);}setChosenUnits(prev=>({...prev,[p.id]:u}));};
 useEffect(()=>{if(a.offlineMode){setMethod('Cash');setPayment('full')}},[a.offlineMode]);
 const validate=()=>{
   if(a.offlineMode&&(!a.offlineLeaseValid||a.offlineIssue))return a.offlineIssue||'Offline session expired. Reconnect and sign in.';
   if(a.offlineMode&&(wholesale||method!=='Cash'||a.selectedCustomer))return 'Offline billing supports walk-in retail cash only. Select Walk-in Customer.';
   if(!a.cart.length)return 'Add at least one item.';
   if(wholesale&&(!shop||shop.status!=='Active'))return 'Select an active registered shop.';
   if(!Number.isFinite(a.cartDiscount)||a.cartDiscount<0||a.cartDiscount>subtotal)return 'Enter a valid discount.';
   if(!Number.isFinite(total)||total<=0)return 'The bill total must be greater than zero.';
   // An explicitly selected wholesale credit invoice is the only no-payment case.
   if(!creditBill){
     if(!hasPayment)return wholesale&&payment==='partial'?'Enter the amount paid now.':'Enter the amount received.';
     if(!Number.isFinite(paid)||paid<=0||Math.abs(round(paid)-paid)>1e-8)return 'Enter a positive payment amount with up to two decimal places.';
     if(wholesale&&payment==='partial'){
       if(paid>=total)return 'Part payment must be less than the total. Choose Paid in full to settle the entire bill.';
     }else if(paid<total){
       return 'Payment is short by '+money(round(total-paid))+'.';
     }
     if(method!=='Cash'&&paid>total)return 'Only cash may exceed the total. Enter the exact amount for '+method+'.';
   }
   if(wholesale&&shop&&shop.creditLimit>0&&shop.currentOutstandingBalance+outstanding>shop.creditLimit)return 'The outstanding amount exceeds this shop’s credit limit.';
   for(const i of a.cart){
     const p=a.products.find(x=>x.id===i.product.id);
     if(!p||p.status!=='Active'||i.price<=0||i.quantity<=0||!Number.isFinite(i.price)||!Number.isFinite(i.quantity))return 'Check all products, prices and quantities.';
     if((i.baseQuantity||0)+requested(p,p.id)>getAvailableStock(p,a.products)+0.0001)return 'Insufficient stock for '+p.name+'.';
   }
   return '';
 };
 const validationMessage=validate();
 const canComplete=!busy&&!validationMessage;
 const save=async()=>{const v=validate();if(v){setError(v);setConfirming(false);return;}if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await a.processPayment(wholesale&&payment==='credit'?'Credit':method,[notes.trim(),customerName.trim()&&!wholesale?'Customer: '+customerName.trim():'',wholesale&&payment==='partial'?'Received via '+method:''].filter(Boolean).join(' · '),paid);setConfirming(false)}catch(e){setError(e instanceof Error?e.message:'Unable to save bill.')}finally{lock.current=false;setBusy(false)}};
 return <div className="pf-page pf-billing">
   <div className="pf-page-intro"><div><h1>New bill</h1><p>Select products, enter quantities and complete the payment.</p></div><span className="pf-count-label"><ReceiptText size={18}/> {a.cart.length} items in bill</span></div>
   <div className="pf-mode-switch"><button className={!wholesale?'active':''} onClick={()=>changeMode('Retail')} disabled={busy}><ShoppingBasket size={20}/><span><strong>Retail billing</strong><small>Walk-in customers</small></span><ChevronRight size={18}/></button>{allowedWholesale&&<button className={wholesale?'active':''} onClick={()=>changeMode('Wholesale')} disabled={busy}><Truck size={21}/><span><strong>Egg supply to shops</strong><small>Wholesale · cash or credit</small></span><ChevronRight size={18}/></button>}</div>
   <div className="pf-billing-grid">
    <section className="pf-panel pf-catalog"><div className="pf-section-title"><div><h2>Choose products</h2><p>{wholesale?'Wholesale prices · eggs only':'Retail prices'}</p></div><SearchBox value={search} onChange={setSearch} placeholder="Find product"/></div>
     {!wholesale&&<div className="pf-tabs">{['All','Eggs','Chicken'].map(f=><button className={filter===f?'active':''} key={f} onClick={()=>setFilter(f)}>{f==='Eggs'?<Egg size={16}/>:f==='Chicken'?<Bird size={16}/>:null}{f}</button>)}</div>}
     <div className="pf-product-grid">{products.map(p=>{const n=getAvailableStock(p,a.products);const units=unitsFor(p);const line=a.cart.find(i=>i.product.id===p.id);const u=line?.sellingUnit||chosenUnits[p.id]||units[0];const q=line?.quantity||0;const label=u==='Piece'?'Egg':u;const increment=step(p,u);return <article key={p.id} className={'pf-product-card '+(q?'selected':'')}><div className="pf-product-card-head"><ProductIcon p={p}/><Status tone={n<=p.lowStockAlert?'warn':'good'}>{qty(n)} {isEgg(p)?'eggs':p.unit}</Status></div><h3>{p.name}</h3><p>{money(getUnitPrice(p,p.unit,a.posSaleType))} / {isEgg(p)?'egg':p.unit}</p>{units.length>1&&<div className="pf-unit-select" aria-label={p.name+' selling unit'}>{units.map(unit=><button type="button" key={unit} className={u===unit?'active':''} disabled={busy} onClick={()=>changeUnit(p,unit)}>{unit==='Piece'?'Egg':unit}</button>)}</div>}<div className="pf-card-qty"><button className="pf-qty-minus" aria-label={'Decrease '+p.name+' on product card'} disabled={!q||busy} onClick={()=>setQuantity(p,u,Math.max(0,q-increment))}><Minus size={20}/></button><QuantityInput label={p.name+' quick quantity'} value={q} onCommit={v=>setQuantity(p,u,v)} disabled={busy} decimal={u==='kg'}/><button className="pf-qty-plus" aria-label={'Increase '+p.name+' on product card'} disabled={busy||(q+increment)*getUnitFactorToBase(p,u)>n+0.0001} onClick={()=>setQuantity(p,u,q+increment)}><Plus size={20}/></button></div><div className="pf-card-desc"><span>{money(getUnitPrice(p,u,a.posSaleType))} / {label.toLowerCase()}{isEgg(p)&&u!=='Piece'?' · '+getUnitFactorToBase(p,u)+' eggs':''}</span><strong>{line?money(saleLineAmount(line)):'—'}</strong></div>{!wholesale&&supportsAmountPricing(p,u)&&<AmountEntry product={p} rate={getUnitPrice(p,u,a.posSaleType)} fixedAmount={line?.fixedAmount} available={n-requested(p,p.id)} disabled={busy} onApply={v=>{try{a.setCartAmount(p,v);setError('')}catch(e){setError(e instanceof Error?e.message:'Unable to set amount.')}}}/>}</article>})}</div>
     {!products.length&&<Empty title="No matching products" detail="Try another product name or add it in Products."/>}
    </section>
    <section className="pf-panel pf-bill-card">
     <div className="pf-section-title"><div><h2>Current bill</h2><p>{wholesale?'Registered shop invoice':'Retail receipt'}</p></div><button className="pf-link danger" disabled={!a.cart.length||busy} onClick={async()=>{if(await confirmAction('Clear all bill items?'))a.clearCart()}}><Trash2 size={16}/> Clear</button></div>
     {wholesale?<Field label="Select shop"><select aria-label="Select shop" value={shop?.id||''} onChange={e=>a.setSelectedShop(a.shops.find(s=>s.id===e.target.value)||null)} disabled={busy}><option value="">Choose a registered shop</option>{a.shops.filter(s=>s.status==='Active').map(s=><option key={s.id} value={s.id}>{s.shopName}</option>)}</select></Field>:<Field label="Customer"><select value={a.selectedCustomer?.id||''} onChange={e=>a.setSelectedCustomer(a.customers.find(s=>s.id===e.target.value)||null)}><option value="">Walk-in customer</option>{a.customers.filter(c=>c.status==='Active').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
     {shop&&wholesale&&<div className="pf-balance"><Store size={17}/> Previous outstanding <strong>{money(shop.currentOutstandingBalance)}</strong></div>}
     <div className="pf-cart">{a.cart.length?a.cart.map(i=>{const p=i.product;const u=i.sellingUnit||p.unit;return <div className="pf-cart-row" key={p.id}><div className="pf-cart-name"><strong>{p.name}</strong><button className="pf-icon plain" aria-label={'Remove '+p.name} onClick={()=>a.removeFromCart(p.id)} disabled={busy}><Trash2 size={16}/></button></div><div className="pf-cart-controls">{unitsFor(p).length>1&&<select aria-label={p.name+' unit'} value={u} onChange={e=>changeUnit(p,e.target.value as SellingUnit)} disabled={busy}>{unitsFor(p).map(unit=><option key={unit} value={unit}>{unit==='Piece'?'Egg':unit}</option>)}</select>}<div className="pf-stepper"><button aria-label={'Reduce '+p.name} onClick={()=>i.quantity>step(p,u)?changeQuantity(p,u,Math.round((i.quantity-step(p,u))*1000)/1000):a.removeFromCart(p.id)} disabled={busy}><Minus size={15}/></button><QuantityInput label={p.name+' quantity'} value={i.quantity} decimal={u==='kg'} disabled={busy} onCommit={v=>changeQuantity(p,u,v)}/><button aria-label={'Increase '+p.name} onClick={()=>changeQuantity(p,u,i.quantity+step(p,u))} disabled={busy}><Plus size={15}/></button></div><strong className="pf-line-total">{money(saleLineAmount(i))}</strong></div><small>{money(i.price)} / {u==='Piece'?'egg':u}{isEgg(p)?' · '+qty(i.baseQuantity||i.quantity)+' eggs':''}{i.fixedAmount!==undefined?' · By amount ('+Math.round(i.quantity*1000)+' g)':''}</small></div>}):<Empty title="Your bill is empty" detail="Choose a product to start billing."/>}</div>
     <div className="pf-bill-totals"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>{canDiscount&&<div><span>Discount (LKR)</span><input aria-label="Discount" type="number" min="0" max={subtotal} step="0.01" value={a.cartDiscount||''} placeholder="0" onChange={e=>a.setCartDiscount(Number(e.target.value))} disabled={busy}/></div>}<div className="pf-grand-total"><span>Total</span><strong>{money(total)}</strong></div></div>
     <div className="pf-paybox">{wholesale&&<div className="pf-tabs pf-pay-tabs">{(['full','credit','partial'] as const).map(v=><button key={v} className={payment===v?'active':''} onClick={()=>{setPayment(v);setAmount('');setError('');setConfirming(false)}} disabled={busy}>{v==='full'?'Paid in full':v==='credit'?'Credit':'Part payment'}</button>)}</div>}
     {(!wholesale||payment!=='credit')&&<><Field label="Payment method"><select value={method} onChange={e=>{setMethod(e.target.value as PaymentMethod);setAmount('');setError('');setConfirming(false)}} disabled={busy}>{((a.offlineMode?['Cash']:['Cash','Card','Bank Transfer','Cheque']) as PaymentMethod[]).map(m=><option key={m}>{m}</option>)}</select></Field><Field label={payment==='partial'&&wholesale?'Amount paid now (LKR)':'Amount received (LKR)'}><input type="number" inputMode="decimal" min={0} step="0.01" value={amount} placeholder="0.00" onChange={e=>{setAmount(e.target.value);setError('');setConfirming(false)}} disabled={busy}/></Field>{method==='Cash'&&payment!=='partial'&&total>0&&<div className="pf-cash-shortcuts"><button type="button" disabled={busy} onClick={()=>{setAmount(total.toFixed(2));setError('');setConfirming(false)}}>Exact</button>{[500,1000,5000].map(v=>Math.ceil(total/v)*v).filter((n,i,arr)=>n>total&&arr.indexOf(n)===i).map(n=><button type="button" key={n} disabled={busy} onClick={()=>{setAmount(String(n));setError('');setConfirming(false)}}>{n.toLocaleString('en-LK')}</button>)}</div>}</>}
     {outstanding>0&&wholesale&&<div className="pf-balance warn">Balance due <strong>{money(outstanding)}</strong></div>}{paid>total&&method==='Cash'&&<div className="pf-balance">Change <strong>{money(paid-total)}</strong></div>}
     <Field label="Note (optional)"><input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Delivery or payment note" disabled={busy}/></Field>
     <ErrorMessage message={error}/>
     {a.cart.length>0&&validationMessage&&!error&&<p className="pf-checkout-hint" id="pf-checkout-hint" role="status">{validationMessage}</p>}
     <button className="pf-btn primary pf-checkout" disabled={!canComplete} aria-describedby={a.cart.length>0&&validationMessage&&!error?"pf-checkout-hint":undefined} onClick={async()=>{const v=validate();setError(v);if(!v&&await confirmAction('Save this '+(wholesale?'egg supply':'retail')+' bill for '+money(total)+'?','Complete bill'))await save()}}><Banknote size={20}/> {busy?'Saving…':'Complete bill'} <ChevronRight size={20}/></button>
     </div>
    </section>
   </div>
 </div>
}
