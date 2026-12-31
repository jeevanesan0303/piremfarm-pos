import React, {useEffect} from 'react';
import { X, Search, PackageOpen, Egg, Bird } from 'lucide-react';
import type { Product } from '../../types';
export const money=(n:number)=>'LKR '+Number(n||0).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
export const qty=(n:number)=>Number(n||0).toLocaleString('en-LK',{maximumFractionDigits:3});
const dateKey=(date:Date)=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);const part=(name:string)=>parts.find(p=>p.type===name)?.value||'';return part('year')+'-'+part('month')+'-'+part('day');};
export const today=()=>dateKey(new Date());
export const localDay=(date:string)=>dateKey(new Date(date));
export const isEgg=(p:Product)=>/\beggs?\b/i.test(p.category+' '+p.name);
export const ProductIcon=({p}:{p:Product})=><span className={'pf-product-icon '+(isEgg(p)?'egg':'bird')}>{p.image?<img src={p.image} alt={p.name} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'inherit'}}/>:isEgg(p)?<Egg size={25}/>:<Bird size={25}/>}</span>;
export function SearchBox({value,onChange,placeholder='Search…'}:{value:string;onChange:(v:string)=>void;placeholder?:string}){return <div className="pf-search"><Search size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>{value&&<button className="pf-icon plain" aria-label="Clear search" onClick={()=>onChange('')}><X size={15}/></button>}</div>}
export const Empty=({title='No records yet',detail,action}:{title?:string;detail?:string;action?:React.ReactNode})=><div className="pf-empty"><span><PackageOpen size={25}/></span><strong>{title}</strong>{detail&&<p>{detail}</p>}{action}</div>;
export const SectionTitle=({title,detail,action}:{title:string;detail?:string;action?:React.ReactNode})=><div className="pf-section-title"><div><h2>{title}</h2>{detail&&<p>{detail}</p>}</div>{action}</div>;
export const Status=({children,tone='neutral'}:{children:React.ReactNode;tone?:'good'|'warn'|'bad'|'neutral'})=><span className={'pf-status '+tone}>{children}</span>;
export const Field=({label,children,hint}:{label:string;children:React.ReactNode;hint?:string})=><label className="pf-field"><span>{label}</span>{React.isValidElement(children)&&['input','select','textarea'].includes(String(children.type))?React.cloneElement(children as React.ReactElement<any>,{'aria-label':(children.props as any)['aria-label']||label}):children}{hint&&<small>{hint}</small>}</label>;
export function Dialog({title,children,close,wide=false}:{title:string;children:React.ReactNode;close:()=>void;wide?:boolean}){useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('keydown',fn);return()=>window.removeEventListener('keydown',fn)},[close]);return <div className="pf-overlay" onMouseDown={e=>{if(e.currentTarget===e.target)close()}}><div className={'pf-dialog '+(wide?'wide':'')} role="dialog" aria-modal="true" aria-label={title}><div className="pf-dialog-head"><h2>{title}</h2><button className="pf-icon" aria-label="Close" onClick={close}><X size={20}/></button></div><div className="pf-dialog-body">{children}</div></div></div>}
export const ErrorMessage=({message}:{message:string})=>message?<p role="alert" className="pf-error">{message}</p>:null;
export const Notice=({message}:{message:string})=>message?<p role="status" className="pf-notice">{message}</p>:null;
export const round=(n:number)=>Math.round(n*100)/100;
