import React,{useState} from 'react';
import { useApp } from '../../context/AppContext';
import { localDay,money,SectionTitle,today } from './ui';
export function FarmSalesChart(){
 const a=useApp();const [range,setRange]=useState(7);const [selected,setSelected]=useState<string|null>(null);
 const end=new Date(today()+'T12:00:00+05:30');
 const days=Array.from({length:range},(_,i)=>{const d=new Date(end);d.setUTCDate(d.getUTCDate()-(range-1-i));const key=localDay(d.toISOString());return {key,label:d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Colombo'}),retail:0,wholesale:0}});
 const lookup=new Map(days.map(d=>[d.key,d]));
 for(const o of a.orders){if(o.status==='Completed'&&o.saleType!=='Wholesale'&&o.type!=='Wholesale Sale'){const d=lookup.get(localDay(o.createdAt));if(d)d.retail+=o.total}}
 for(const w of a.wholesaleOrders){if(w.orderStatus==='Delivered'){const d=lookup.get(w.orderDate);if(d)d.wholesale+=w.grandTotal}}
 const retail=days.reduce((s,d)=>s+d.retail,0),wholesale=days.reduce((s,d)=>s+d.wholesale,0);const total=retail+wholesale;
 const largest=Math.max(0,...days.map(d=>d.retail+d.wholesale));const rawStep=Math.max(1,largest/4);const mag=10**Math.floor(Math.log10(rawStep));const step=[1,2,2.5,5,10].map(n=>n*mag).find(n=>n>=rawStep)||10*mag;const ceiling=largest>0?step*4:1000;
 const ticks=Array.from({length:5},(_,i)=>ceiling*(4-i)/4);
 const active=days.find(d=>d.key===selected);const short=(n:number)=>n>=1e6?(n/1e6).toLocaleString('en',{maximumFractionDigits:1})+'m':n>=1000?(n/1000).toLocaleString('en',{maximumFractionDigits:1})+'k':n.toLocaleString('en',{maximumFractionDigits:0});
 return <section className="pf-panel pf-sales-chart"><SectionTitle title="Sales overview" detail={days[0].label+' – '+days[days.length-1].label+' · LKR'} action={<div className="pf-chart-switch"><button className={range===7?'active':''} onClick={()=>{setRange(7);setSelected(null)}}>7 days</button><button className={range===14?'active':''} onClick={()=>{setRange(14);setSelected(null)}}>14 days</button><button className={range===30?'active':''} onClick={()=>{setRange(30);setSelected(null)}}>30 days</button></div>}/>
 <div className="pf-chart-summary"><div><span>{active?active.label:'Total completed sales'}</span><strong>{money(active?active.retail+active.wholesale:total)}</strong></div><div className="pf-chart-legend"><span><i className="retail"/> Retail <b>{money(active?active.retail:retail)}</b></span><span><i className="wholesale"/> Egg supply <b>{money(active?active.wholesale:wholesale)}</b></span></div></div>
 <div className="pf-chart-scroll"><div className="pf-chart-layout" style={{minWidth:range===30?650:range===14?470:290}}><div className="pf-chart-y">{ticks.map((n,i)=><span key={i}>{short(n)}</span>)}</div><div className="pf-chart-area"><div className="pf-chart-gridlines">{ticks.map((_,i)=><i key={i}/>)}</div><div className="pf-chart-columns" style={{gridTemplateColumns:'repeat('+range+', minmax(0,1fr))'}}>{days.map((d,i)=><div className="pf-chart-day" key={d.key}><button title={d.label+': '+money(d.retail+d.wholesale)} aria-label={d.label+', retail '+money(d.retail)+', egg supply '+money(d.wholesale)} className={'pf-chart-bar-button '+(selected===d.key?'chosen':'')} onClick={()=>setSelected(selected===d.key?null:d.key)}><span className="pf-chart-bar-stack" style={{height:(d.retail+d.wholesale)/ceiling*100+'%'}}><span className="pf-chart-retail" style={{flex:d.retail}}/><span className="pf-chart-wholesale" style={{flex:d.wholesale}}/></span>{(d.retail+d.wholesale)===0&&<i className="pf-chart-zero"/>}</button><span className="pf-chart-x">{range===30&&i%3!==0&&i!==range-1?'':d.label}</span></div>)}</div></div></div></div>
 </section>
}
