import {confirmAction,alertError} from '../../lib/alerts';
import React,{useState} from 'react';
import { ArrowDownLeft,ArrowUpRight,Boxes,Check,History,PackagePlus,Pencil,Plus,Truck,Trash2 } from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {getAvailableStock,getUnitFactorToBase} from '../../services/inventoryService';
import {ImageUploader} from '../common/ImageUploader';
import {Product,SellingUnit} from '../../types';
import {Dialog,Empty,ErrorMessage,Field,isEgg,money,Notice,ProductIcon,qty,SearchBox,SectionTitle,Status} from './ui';
type StockMode = 'in' | 'out' | 'edit';
const stockRound = (n:number) => Math.round(n * 1000) / 1000;
export function FarmStock(){
 const a=useApp();const [search,setSearch]=useState('');const [filter,setFilter]=useState('All');const [mode,setMode]=useState<StockMode|null>(null);const [pid,setPid]=useState('');const [unit,setUnit]=useState<SellingUnit>('Piece');const [amount,setAmount]=useState('');const [startingStock,setStartingStock]=useState<number|null>(null);const [reason,setReason]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);
 const active=a.products.filter(p=>!p.linkedStockProductId&&p.status==='Active');const p=active.find(x=>x.id===pid);
 const open=(m:StockMode,p?:Product)=>{
  if(busy)return;
  setMode(m);setPid(p?.id||'');setUnit(p?.unit||'Piece');
  setStartingStock(m==='edit'&&p?Number(p.stock):null);
  setAmount(m==='edit'&&p?String(p.stock):'');
  setReason('');setError('');setNotice('');
 };
 const select=(id:string)=>{setPid(id);setUnit(active.find(p=>p.id===id)?.unit||'Piece');setError('')};
 const target=Number(amount);
 const base=p?target*getUnitFactorToBase(p,unit):0;
 const delta=p&&mode==='edit'?stockRound(target-Number(p.stock)):mode==='in'?stockRound(base):-stockRound(base);
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();
  if(busy)return;
  setError('');
  if(!p||!mode||!amount.trim()||!Number.isFinite(target)||!Number.isFinite(base)||!reason.trim()){
   setError('Enter a valid quantity and a reason.');return;
  }
  if(mode==='edit'){
   if(target<0||(isEgg(p)?!Number.isInteger(target):Math.abs(stockRound(target)-target)>1e-9)){
    setError(isEgg(p)?'Enter a whole number of eggs (0 or more).':'Enter a non-negative stock quantity with up to 3 decimals.');return;
   }
   if(startingStock!==Number(p.stock)){
    setError('Stock changed while editing. Close and reopen this item before correcting the count.');return;
   }
   if(target<Number(p.reservedStock||0)){
    setError('Physical stock cannot be below the reserved stock.');return;
   }
   if(delta===0){setError('New stock is the same as the current stock.');return;}
  }else{
   if(target<=0||stockRound(base)<=0||(isEgg(p)&&(!Number.isInteger(target)||!Number.isInteger(base)))){
    setError('Enter a valid positive quantity. Eggs must be whole numbers.');return;
   }
  }
  if(delta<0&&Math.abs(delta)>getAvailableStock(p,a.products)){
   setError('Quantity exceeds available stock.');return;
  }
  setBusy(true);
  try{
   await a.recordStockAdjustment({productId:p.id,movementType:'Stock Adjustment',quantity:delta,reason:mode==='edit'?'Stock count correction: '+reason.trim():reason.trim()});
   const label=isEgg(p)?'eggs':p.unit;
   setNotice(mode==='edit'?p.name+': stock corrected from '+qty(p.stock)+' to '+qty(target)+' '+label+'.':p.name+': '+qty(Math.abs(delta))+' '+label+(mode==='in'?' added.':' removed.'));
   setMode(null);
  }catch(e){setError(e instanceof Error?e.message:'Unable to update stock.')}
  finally{setBusy(false)}
 };
 const deleteStock=async(p:Product)=>{
  if(busy)return;
  if(p.stock>0||Number(p.reservedStock||0)>0){void alertError('Stock remains for '+p.name+'. Correct or transfer the physical quantity before deleting the product.');return;}
  if(!await confirmAction('Delete '+p.name+'? A product with transaction history will be deactivated instead.','Delete stock item'))return;
  setBusy(true);try{await a.deleteProduct(p.id);setNotice('Stock item removed from active inventory.')}catch(e){setError(e instanceof Error?e.message:'Unable to remove stock item.')}finally{setBusy(false)}
 };
 const rows=active.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())&&(filter==='All'||(filter==='Eggs'?isEgg(p):filter==='Chicken'?!isEgg(p):getAvailableStock(p,a.products)<=p.lowStockAlert)));
 return <div className="pf-page"><div className="pf-page-intro"><div><h1>Stock management</h1><p>Track eggs by piece and tray, and poultry by weight.</p></div><div className="pf-button-row"><button className="pf-btn secondary" onClick={()=>open('out')}><ArrowUpRight size={18}/> Stock out</button><button className="pf-btn primary" onClick={()=>open('in')}><PackagePlus size={19}/> Receive stock</button></div></div><Notice message={notice}/>
 <div className="pf-metric-grid three">{[{name:'Eggs available',value:qty(active.filter(isEgg).reduce((s,p)=>s+getAvailableStock(p,a.products),0)),note:'Individual eggs'},{name:'Chicken available',value:qty(active.filter(p=>!isEgg(p)&&p.unit==='kg').reduce((s,p)=>s+getAvailableStock(p,a.products),0))+' kg',note:'Whole poultry'},{name:'Low stock',value:active.filter(p=>getAvailableStock(p,a.products)<=p.lowStockAlert).length,note:'Products needing attention'}].map(x=><div className="pf-metric" key={x.name}><span>{x.name}</span><strong>{x.value}</strong><small>{x.note}</small></div>)}</div>
 <section className="pf-panel"><SectionTitle title="Current inventory" action={<SearchBox value={search} onChange={setSearch} placeholder="Search stock"/>}/><div className="pf-tabs">{['All','Eggs','Chicken','Low stock'].map(x=><button key={x} className={filter===x?'active':''} onClick={()=>setFilter(x)}>{x}</button>)}</div><div className="pf-table-wrap"><table className="pf-table"><thead><tr><th>Product</th><th>Physical stock</th><th>Available</th><th>Minimum</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(p=>{const n=getAvailableStock(p,a.products);return <tr key={p.id}><td><div className="pf-product-cell"><ProductIcon p={p}/><div><strong>{p.name}</strong><small>{p.category}</small></div></div></td><td>{qty(p.stock)} {isEgg(p)?'eggs':p.unit}</td><td><strong>{qty(n)} {isEgg(p)?'eggs':p.unit}</strong>{isEgg(p)&&<small>{Math.floor(n/30)} trays + {n%30} eggs</small>}{!!p.reservedStock&&<small>{qty(p.reservedStock)} reserved</small>}</td><td>{qty(p.lowStockAlert)}</td><td><Status tone={n<=p.lowStockAlert?'warn':'good'}>{n<=0?'Out of stock':n<=p.lowStockAlert?'Low stock':'In stock'}</Status></td><td><div className="pf-button-row"><button className="pf-btn mini secondary" onClick={()=>open('in',p)}><Plus size={15}/> In</button><button className="pf-btn mini secondary" onClick={()=>open('out',p)}>Out</button><button className="pf-btn mini secondary" aria-label={'Edit stock for '+p.name} onClick={()=>open('edit',p)}><Pencil size={15}/> Edit</button>{a.currentUser?.role==='Admin'&&<button className="pf-btn mini danger" aria-label={'Delete stock item '+p.name} onClick={()=>void deleteStock(p)}><Trash2 size={15}/> Delete</button>}</div></td></tr>})}</tbody></table>{!rows.length&&<Empty title="No matching stock"/>}</div></section>
 <section className="pf-panel"><SectionTitle title="Stock movement history" detail="Sales, stock additions and stock reductions"/><div className="pf-table-wrap"><table className="pf-table"><thead><tr><th>Date</th><th>Product</th><th>Movement</th><th>Quantity</th><th>New balance</th><th>Reason</th></tr></thead><tbody>{a.stockMovements.slice(0,60).map(m=><tr key={m.id}><td>{new Date(m.createdAt).toLocaleDateString('en-GB')}</td><td><strong>{m.productName}</strong></td><td>{m.movementType}</td><td><Status tone={m.quantity>0?'good':'warn'}>{m.quantity>0?'+':''}{qty(m.quantity)} {m.unit}</Status></td><td>{qty(m.newStock)} {m.unit}</td><td>{m.reason||'—'}</td></tr>)}</tbody></table>{!a.stockMovements.length&&<Empty title="No stock movements yet"/>}</div></section>
 {mode&&<Dialog title={mode==='edit'?'Edit stock':mode==='in'?'Receive stock':'Remove stock'} close={()=>{if(!busy)setMode(null)}}>
  <form className="pf-form" onSubmit={save}>
   <Field label="Product"><select required disabled={mode==='edit'||busy} value={pid} onChange={e=>select(e.target.value)}><option value="">Select a product</option>{active.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
   {p&&<>
    {mode==='edit'?<>
     <div className="pf-balance">Current physical stock <strong>{qty(p.stock)} {isEgg(p)?'eggs':p.unit}</strong></div>
     <div className="pf-balance">Reserved stock <strong>{qty(p.reservedStock||0)} {isEgg(p)?'eggs':p.unit}</strong></div>
     <Field label={'New physical stock ('+(isEgg(p)?'eggs':p.unit)+')'} hint="Enter the actual total counted, not the amount to add or remove.">
      <input required autoFocus disabled={busy} type="number" min={p.reservedStock||0} step={isEgg(p)?1:0.001} value={amount} onChange={e=>setAmount(e.target.value)}/>
     </Field>
     <div className="pf-balance">Stock adjustment <strong>{amount.trim()&&Number.isFinite(delta)?(delta>0?'+':'')+qty(delta):'—'} {isEgg(p)?'eggs':p.unit}</strong></div>
    </>:<>
     <div className="pf-balance">Available now <strong>{qty(getAvailableStock(p,a.products))} {p.unit}</strong></div>
     <div className="pf-form-grid">
      <Field label="Quantity"><input required autoFocus disabled={busy} type="number" min={isEgg(p)?1:0.001} step={isEgg(p)?1:0.001} value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
      <Field label="Unit"><select disabled={busy} value={unit} onChange={e=>setUnit(e.target.value as SellingUnit)}>{(isEgg(p)?['Piece','Dozen','Tray']:p.allowedSellingUnits||[p.unit]).map(u=><option key={u} value={u}>{u==='Piece'?'Egg':u}</option>)}</select></Field>
     </div>
     <small className="pf-muted">{Number.isFinite(base)?qty(base):0} {isEgg(p)?'eggs':p.unit} will be {mode==='in'?'added':'removed'}.</small>
    </>}
   </>}
   <Field label={mode==='edit'?'Correction reason':'Reason / reference'}>
    <input required disabled={busy} value={reason} onChange={e=>setReason(e.target.value)} placeholder={mode==='edit'?'e.g. Physical stock count':mode==='in'?'e.g. Farm delivery':'e.g. Broken eggs / adjustment'}/>
   </Field>
   <ErrorMessage message={error}/>
   <button className="pf-btn primary" disabled={busy||!p} type="submit"><Check size={18}/>{busy?'Saving…':mode==='edit'?'Save stock correction':'Save stock movement'}</button>
  </form>
 </Dialog>}
 </div>
}
type ProductForm={image:string;name:string;categoryId:string;price:string;wholesale:string;cost:string;minimum:string;sku:string;status:Product['status']};
export function FarmProducts(){
 const a=useApp();const [search,setSearch]=useState('');const [edit,setEdit]=useState<Product|'new'|null>(null);const [form,setForm]=useState<ProductForm>({image:'',name:'',categoryId:'cat-eggs',price:'',wholesale:'',cost:'',minimum:'',sku:'',status:'Active'});const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const cat=a.categories.find(c=>c.id===form.categoryId);const egg=/egg/i.test(cat?.name||'');const set=(k:keyof ProductForm,v:string)=>setForm(f=>({...f,[k]:v}));
 const open=(p:Product|'new')=>{setEdit(p);setNotice('');setError('');setForm(p==='new'?{image:'',name:'',categoryId:a.categories.find(c=>/egg/i.test(c.name))?.id||a.categories[0]?.id||'',price:'',wholesale:'',cost:'',minimum:'10',sku:'',status:'Active'}:{image:p.image||'',name:p.name,categoryId:p.categoryId||a.categories.find(c=>c.name===p.category)?.id||'',price:String(p.price),wholesale:String(p.wholesalePrice),cost:String(p.purchasePrice),minimum:String(p.lowStockAlert),sku:p.sku,status:p.status})};
 const save=async(e:React.FormEvent)=>{e.preventDefault();setError('');const price=Number(form.price),wholesale=Number(form.wholesale),cost=Number(form.cost),minimum=Number(form.minimum);if(!form.name.trim()||!cat||!form.price||!Number.isFinite(price)||price<=0||!Number.isFinite(wholesale)||wholesale<=0||!Number.isFinite(cost)||cost<0||!Number.isFinite(minimum)||minimum<0||egg&&!Number.isInteger(minimum)){setError('Enter valid prices and a minimum stock quantity.');return}if(a.products.some(p=>p.name.toLowerCase()===form.name.trim().toLowerCase()&&(edit==='new'||p.id!==edit?.id))){setError('This product name already exists.');return;}setBusy(true);try{const unit:SellingUnit=egg?'Piece':'kg';const input={name:form.name.trim(),categoryId:cat.id,price,wholesalePrice:wholesale,purchasePrice:cost,lowStockAlert:minimum,description:'',image:form.image,sku:form.sku.trim(),status:form.status,unit,allowedSellingUnits:(egg?['Tray','Dozen','Piece']:['kg']) as SellingUnit[],unitConversions:egg?[{unit:'Piece' as const,label:'Egg',factorToBase:1},{unit:'Dozen' as const,label:'12 eggs',factorToBase:12},{unit:'Tray' as const,label:'30 eggs',factorToBase:30}]:[{unit:'kg' as const,label:'Kilogram',factorToBase:1}],isStockItem:true};await a.saveFarmProduct(edit==='new'?null:edit!.id,input);setEdit(null);setNotice('Product saved.')}catch(e){setError(e instanceof Error?e.message:'Unable to save.')}finally{setBusy(false)}};
 const remove=async(p:Product)=>{if(busy)return;setError('');setNotice('');if(p.stock>0||(p.reservedStock||0)>0){setError('Stock remains for '+p.name+'. Adjust or transfer stock before deleting.');return;}if(!(await confirmAction('Delete '+p.name+'? Products with transaction history will be deactivated.')))return;setBusy(true);try{const historical=a.orders.some(o=>o.items.some(i=>i.product.id===p.id))||a.wholesaleOrders.some(o=>o.items.some(i=>i.productId===p.id))||a.purchases.some(o=>o.items.some(i=>i.productId===p.id))||a.stockMovements.some(m=>m.productId===p.id)||a.stockBatches.some(b=>b.productId===p.id)||a.products.some(x=>x.linkedStockProductId===p.id);if(historical){await a.updateProduct(p.id,{status:'Inactive'});setNotice('Product deactivated. Its historical records are preserved.')}else{await a.deleteProduct(p.id);setNotice('Product deleted.')}}catch(e){setError(e instanceof Error?e.message:'Unable to remove product.')}finally{setBusy(false)}};
 const rows=a.products.filter(p=>!p.linkedStockProductId&&[p.name,p.sku].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="pf-page"><div className="pf-page-intro"><div><h1>Products & prices</h1><p>Manage egg varieties and whole chicken types. Prices are per egg or kilogram.</p></div><button className="pf-btn primary" onClick={()=>open('new')}><Plus size={19}/> Add product</button></div><Notice message={notice}/><ErrorMessage message={!edit?error:''}/><section className="pf-panel"><SectionTitle title="Product list" detail={rows.length+' products'} action={<SearchBox value={search} onChange={setSearch} placeholder="Find product"/>}/><div className="pf-table-wrap"><table className="pf-table"><thead><tr><th>Product</th><th>Unit</th><th>Retail price</th><th>Shop price</th><th>Cost</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(p=><tr key={p.id}><td><div className="pf-product-cell"><ProductIcon p={p}/><div><strong>{p.name}</strong><small>{p.sku||p.category}</small></div></div></td><td>{isEgg(p)?'Egg':p.unit}</td><td className="pf-number">{money(p.price)}</td><td>{isEgg(p)?<strong>{money(p.wholesalePrice)}</strong>:'—'}</td><td>{money(p.purchasePrice)}</td><td><Status tone={p.status==='Active'?'good':'neutral'}>{p.status}</Status></td><td><div className="pf-actions"><button className="pf-btn mini secondary" onClick={()=>open(p)}><Pencil size={15}/> Edit</button>{a.currentUser?.role==='Admin'&&<button className="pf-btn mini danger" aria-label={'Delete '+p.name} disabled={busy} onClick={()=>remove(p)}><Trash2 size={15}/> Delete</button>}</div></td></tr>)}</tbody></table>{!rows.length&&<Empty title="No products found"/>}</div></section>
 {edit&&<Dialog title={edit==='new'?'Add product':'Edit product'} close={()=>{if(!busy)setEdit(null)}}><form className="pf-form" onSubmit={save}><ImageUploader label="Product image" value={form.image} onChange={v=>set('image',v)}/><Field label="Product name"><input required value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Product name"/></Field><Field label="Category" hint={edit!=='new'?'Category is locked to protect the stock unit.':undefined}><select disabled={edit!=='new'} value={form.categoryId} onChange={e=>set('categoryId',e.target.value)}>{a.categories.filter(c=>c.status==='Active').map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field><div className="pf-form-grid"><Field label={'Retail price / '+(egg?'egg':'kg')}><input required type="number" min=".01" step=".01" value={form.price} onChange={e=>{set('price',e.target.value);if(!egg||!form.wholesale)set('wholesale',e.target.value)}}/></Field>{egg&&<Field label="Shop price / egg"><input required type="number" min=".01" step=".01" value={form.wholesale} onChange={e=>set('wholesale',e.target.value)}/></Field>}<Field label="Purchase cost"><input required type="number" min="0" step=".01" value={form.cost} onChange={e=>set('cost',e.target.value)}/></Field><Field label="Low stock threshold"><input required type="number" min="0" step={egg?1:.001} value={form.minimum} onChange={e=>set('minimum',e.target.value)}/></Field><Field label="SKU (optional)"><input value={form.sku} onChange={e=>set('sku',e.target.value)}/></Field><Field label="Status"><select value={form.status} onChange={e=>set('status',e.target.value)}><option>Active</option><option>Inactive</option></select></Field></div><ErrorMessage message={error}/><button type="submit" className="pf-btn primary" disabled={busy}><Check size={18}/>{busy?'Saving…':'Save product'}</button></form></Dialog>}
 </div>
}
