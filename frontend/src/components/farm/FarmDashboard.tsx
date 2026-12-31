import {confirmAction,alertError} from '../../lib/alerts';
import React from 'react';
import { FarmSalesChart } from './FarmSalesChart';
import { ArrowRight, ArrowUpRight, Banknote, Bird, Boxes, Egg, Plus, ReceiptText, Store, Truck, Wallet, PackagePlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getAvailableStock } from '../../services/inventoryService';
import { Empty, isEgg, localDay, money, ProductIcon, qty, SectionTitle, Status, today } from './ui';
export function FarmDashboard(){
 const a=useApp();
 const navigate=(view:Parameters<typeof a.setActiveView>[0])=>a.setActiveView(view);
 const can=(v:string)=>a.currentUser?.role==='Admin'||(a.currentUser?.permissions?a.currentUser.permissions.includes(v):a.cashierPermissions[v]);
 const retail=a.orders.filter(o=>o.status==='Completed'&&o.saleType!=='Wholesale'&&o.type!=='Wholesale Sale');
 const shopSales=a.wholesaleOrders.filter(o=>o.orderStatus==='Delivered');
 const salesToday=retail.filter(o=>localDay(o.createdAt)===today()).reduce((s,o)=>s+o.total,0)+shopSales.filter(o=>o.orderDate===today()).reduce((s,o)=>s+o.grandTotal,0);
 const todayBills=retail.filter(o=>localDay(o.createdAt)===today()).length+shopSales.filter(o=>o.orderDate===today()).length;
 const active=a.products.filter(p=>p.status==='Active'&&!p.linkedStockProductId);
 const eggs=active.filter(isEgg).reduce((s,p)=>s+getAvailableStock(p,a.products),0);
 const chicken=active.filter(p=>!isEgg(p)&&p.unit==='kg').reduce((s,p)=>s+getAvailableStock(p,a.products),0);
 const due=a.shops.reduce((s,p)=>s+p.currentOutstandingBalance,0);
 const low=active.filter(p=>getAvailableStock(p,a.products)<=p.lowStockAlert);
 const recent=[...retail.map(o=>({id:o.id,name:o.customerName,type:'Retail',total:o.total,date:o.createdAt,paid:o.paymentStatus==='Paid'})),...shopSales.map(o=>({id:o.invoiceNumber,name:o.shopName,type:'Egg supply',total:o.grandTotal,date:o.createdAt,paid:o.paymentStatus==='Paid'}))].sort((x,y)=>y.date.localeCompare(x.date)).slice(0,5);
 const cards=[{label:"Today's sales",value:money(salesToday),note:todayBills+' bills completed',Icon:Banknote,color:'red'},{label:'Available eggs',value:qty(eggs),note:Math.floor(eggs/30)+' full trays + '+(eggs%30)+' eggs',Icon:Egg,color:'yellow'},{label:'Chicken stock',value:qty(chicken)+' kg',note:active.filter(p=>!isEgg(p)).length+' poultry products',Icon:Bird,color:'neutral'},{label:'Shop outstanding',value:money(due),note:a.shops.filter(s=>s.currentOutstandingBalance>0).length+' shops with balance',Icon:Wallet,color:'red'}];
 return <div className="pf-page">
  <div className="pf-welcome"><div><div className="pf-welcome-date">{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Colombo'})}</div><h1>Good {Number(new Intl.DateTimeFormat('en-GB',{hour:'numeric',hourCycle:'h23',timeZone:'Asia/Colombo'}).format(new Date()))<12?'morning':'day'}, {a.currentUser?.name?.split(' ')[0]||'Admin'}.</h1><p>Here's your farm sales and stock at a glance.</p></div><div className="pf-welcome-actions">{can('pos')&&<button className="pf-btn primary" onClick={async()=>{if(a.cart.length&&a.posSaleType==='Wholesale'&&!(await confirmAction('Clear the current egg bill?')))return;if(a.posSaleType==='Wholesale')a.clearCart();a.setPosSaleType('Retail');navigate('pos')}}><Plus size={19}/> New retail bill</button>}{can('pos')&&can('wholesaleOrders')&&<button className="pf-btn yellow" onClick={async()=>{if(a.cart.length&&!(await confirmAction('Clear the current bill?')))return;a.clearCart();a.setPosSaleType('Wholesale');navigate('pos')}}><Truck size={19}/> Supply eggs</button>}</div></div>
  <div className="pf-metric-grid">{cards.map(({label,value,note,Icon,color})=><div className="pf-metric" key={label}><div className="pf-metric-top"><span>{label}</span><span className={'pf-metric-icon '+color}><Icon size={22}/></span></div><strong>{value}</strong><small>{note}</small></div>)}</div>
  <FarmSalesChart/>
  <div className="pf-dashboard-grid">
   <section className="pf-panel"><SectionTitle title="Stock overview" detail="Available for billing" action={can('inventory')&&<button className="pf-link" onClick={()=>navigate('inventory')}>Manage stock <ArrowRight size={16}/></button>}/><div className="pf-list">{active.map(p=>{const n=getAvailableStock(p,a.products);return <div className="pf-stock-row" key={p.id}><ProductIcon p={p}/><div className="pf-grow"><strong>{p.name}</strong><small>{isEgg(p)?Math.floor(n/30)+' trays + '+(n%30)+' eggs':'Whole poultry'}</small></div><div className="pf-right"><strong>{qty(n)} {isEgg(p)?'eggs':p.unit}</strong><Status tone={n<=p.lowStockAlert?'warn':'good'}>{n<=p.lowStockAlert?'Low stock':'In stock'}</Status></div></div>})}{!active.length&&<Empty title="No products"/>}</div></section>
   <section className="pf-panel"><SectionTitle title="Quick actions"/><div className="pf-action-list">{[{name:'Receive stock',desc:'Add incoming eggs or poultry',view:'inventory',Icon:PackagePlus},{name:'Register a shop',desc:'Manage grocery and retail shops',view:'shops',Icon:Store},{name:'Collect payment',desc:'Record money from a shop',view:'shopPayments',Icon:Wallet},{name:'Sales history',desc:'Review and print past bills',view:'orders',Icon:ReceiptText}].filter(x=>can(x.view)||x.view==='orders'&&can('pos')).map(({name,desc,view,Icon})=><button key={view} className="pf-action-row" onClick={()=>navigate(view as any)}><span className="pf-action-icon"><Icon size={22}/></span><span className="pf-grow"><strong>{name}</strong><small>{desc}</small></span><ArrowUpRight size={17}/></button>)}</div>{low.length>0&&<div className="pf-alert-inline"><Boxes size={18}/><div><strong>{low.length} stock alert{low.length!==1?'s':''}</strong><small>{low.map(p=>p.name).join(', ')}</small></div></div>}</section>
  </div>
  <section className="pf-panel"><SectionTitle title="Recent bills" action={can('orders')||can('pos')?<button className="pf-link" onClick={()=>navigate('orders')}>View bills <ArrowRight size={16}/></button>:null}/>{recent.length?<div className="pf-table-wrap"><table className="pf-table"><thead><tr><th>Invoice</th><th>Customer / Shop</th><th>Type</th><th>Amount</th><th>Payment</th></tr></thead><tbody>{recent.map(b=><tr key={b.id}><td>{b.id}</td><td>{b.name}</td><td>{b.type}</td><td className="pf-number">{money(b.total)}</td><td><Status tone={b.paid?'good':'warn'}>{b.paid?'Paid':'Outstanding'}</Status></td></tr>)}</tbody></table></div>:<Empty title="No bills yet" detail="Your completed retail and egg supply bills will appear here."/>}</section>
 </div>
}
