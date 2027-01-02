import {saleLineAmount} from '../../utils/salePricing';
import {pendingReceipt} from '../../lib/offlineStore';
import React,{useRef,useState} from 'react';
import {Printer,LoaderCircle} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import type {Order,ShopPayment,StoreSettings} from '../../types';
import {printThermalReceipt,type ReceiptPaper} from '../../services/thermalPrint';
import {Dialog,ErrorMessage,qty,round} from './ui';
import farmLogo from '../../assets/logo.png';
import './ThermalReceipt.css';

const fmt=(n:number)=>Number(n||0).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateLabel=(value:string)=>{
  if(/^\d{4}-\d{2}-\d{2}$/.test(value)){
    const date=new Date(value+'T12:00:00+05:30');
    if(!Number.isNaN(date.getTime()))return date.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Colombo'});
  }
  return value;
};
function TicketRow({label,value,className='',amount=false}:{label:string;value:React.ReactNode;className?:string;amount?:boolean}){
  return <div className={'farm-ticket-row '+className}><span>{label}</span>{amount?<strong>{value}</strong>:<span>{value}</span>}</div>;
}
function TicketHead({settings,title,invoice}:{settings:StoreSettings;title:string;invoice:string}){
  return <header className="farm-ticket-head">
    {settings.showLogoOnReceipt!==false&&<img className="farm-ticket-logo" src={settings.logo||farmLogo} alt="Pirem Farm" onError={event=>{event.currentTarget.style.display='none'}}/>}
    <h2 className="farm-ticket-name">{settings.receiptHeaderTitle||settings.storeName}</h2>
    <p className="farm-ticket-tagline">{settings.receiptHeaderTagline||'Chicken & Egg Supply'}</p>
    {settings.showAddressOnReceipt&&settings.address&&<p className="farm-ticket-contact">{settings.address}</p>}
    {settings.phone&&<p className="farm-ticket-contact">Tel: {settings.phone}</p>}
    <h3 className="farm-ticket-document">{title}</h3>
    <p className="farm-ticket-invoice">{invoice}</p>
  </header>;
}
function ReceiptDialog({title,settings,close,canPrint=true,children}:{title:string;settings:StoreSettings;close:()=>void;canPrint?:boolean;children:React.ReactNode}){
  const [paper,setPaper]=useState<ReceiptPaper>(settings.receiptPaperWidth||'80mm');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const node=useRef<HTMLDivElement>(null);
  const doPrint=async()=>{
    if(!node.current||busy||!canPrint)return;
    setBusy(true);setError('');
    try{await printThermalReceipt(node.current,paper)}
    catch(e){setError(e instanceof Error?e.message:'Unable to open the print dialog.')}
    finally{setBusy(false);}
  };
  return <Dialog title={title} close={close}>
    <div className="farm-receipt-controls"><span>Thermal paper width</span><div className="pf-tabs" role="group" aria-label="Thermal paper width">{(['80mm','58mm'] as const).map(v=><button type="button" key={v} aria-pressed={paper===v} className={paper===v?'active':''} disabled={busy} onClick={()=>setPaper(v)}>{v==='80mm'?'80 mm':'58 mm'}</button>)}</div></div>
    <div className="farm-ticket-stage"><div ref={node} id="farm-thermal-receipt" className="farm-ticket" data-paper={paper} data-font={settings.receiptFontSize||'Standard'}>{children}</div></div>
    <p className="farm-receipt-print-info">Choose {paper==='80mm'?'80 mm':'58 mm'} in your printer's paper settings. Use 100% scale, no margins and turn off browser headers and footers.</p>
    <ErrorMessage message={error}/>
    <div className="farm-receipt-actions"><button type="button" className="pf-btn secondary" onClick={close}>Close</button><button className="pf-btn primary" type="button" disabled={!canPrint||busy} onClick={doPrint}>{busy?<><LoaderCircle size={18} className="animate-spin"/> Preparing…</>:<><Printer size={18}/> Print receipt</>}</button></div>
  </Dialog>;
}
function SaleTicket({order:o,settings}:{order:Order;settings:StoreSettings}){
  const supply=o.saleType==='Wholesale'||o.type==='Wholesale Sale';
  const cancelled=o.status==='Cancelled';
  const paid=o.paidAmount??o.total;
  const change=o.changeAmount||0;
  const delivery=supply?round(o.total-o.subtotal+o.discount-o.tax):0;
  const showCustomer=supply||settings.showCustomerOnReceipt!==false;
  return <>
    <TicketHead settings={settings} title={supply?'EGG SUPPLY INVOICE':'SALES RECEIPT'} invoice={o.id}/>
    {cancelled&&<div className="farm-ticket-cancel">CANCELLED — NOT PAYABLE</div>}
    <section className="farm-ticket-meta">
      <TicketRow label="Date" value={dateLabel(o.date)} />
      {o.time&&<TicketRow label="Time" value={o.time}/>}
      {showCustomer&&<TicketRow label={supply?'Shop':'Customer'} value={o.shopName||o.customerName||'Walk-in Customer'}/>}
      {settings.showCashierOnReceipt!==false&&<TicketRow label="Cashier" value={o.cashierName||'—'}/>}
    </section>
    <div className="farm-ticket-row farm-ticket-cols"><span>ITEM / QTY × RATE</span><span>AMOUNT (LKR)</span></div>
    <section aria-label="Invoice items">
      {o.items.map((i,k)=>{
        const unit=i.sellingUnit||i.product.unit;
        const unitLabel=unit==='Piece'?'egg':unit;
        return <div className="farm-ticket-item farm-ticket-row" key={i.itemId||k}>
          <div><div className="farm-ticket-item-name">{i.product.name}</div><p className="farm-ticket-item-detail">{qty(i.quantity)} {unitLabel} × {fmt(i.price)}</p>{i.fixedAmount!==undefined&&<p className="farm-ticket-item-detail">By amount · approx. {Math.round(i.quantity*1000)} g (1 g rounding)</p>}</div>
          <strong className="farm-ticket-amount">{fmt(round(saleLineAmount(i)))}</strong>
        </div>;
      })}
    </section>
    <section className="farm-ticket-summary">
      <TicketRow label="Subtotal" value={fmt(o.subtotal)} amount/>
      {o.discount>0&&<TicketRow label="Discount" value={'−'+fmt(o.discount)} amount/>}
      {o.tax>0&&<TicketRow label="Tax" value={fmt(o.tax)} amount/>}
      {Math.abs(delivery)>.005&&<TicketRow label="Delivery" value={fmt(delivery)} amount/>}
      <TicketRow className="farm-ticket-total" label="TOTAL (LKR)" value={fmt(o.total)} amount/>
      {!cancelled&&<>
        <TicketRow label="Paid" value={fmt(paid)} amount/>
        {change>0&&<><TicketRow label="Cash received" value={fmt(paid+change)} amount/><TicketRow className="farm-ticket-emphasis" label="Change" value={fmt(change)} amount/></>}
        {o.total>paid&&<TicketRow className="farm-ticket-emphasis" label="Balance due" value={fmt(o.total-paid)} amount/>}
      </>}
    </section>
    <section className="farm-ticket-status">
      <TicketRow label="Payment" value={cancelled?'Cancelled':o.paymentStatus}/>
      {settings.showPaymentMethodOnReceipt!==false&&<TicketRow label="Method" value={o.paymentMethod}/>}
    </section>
    {settings.showNotesOnReceipt&&o.notes&&!/^POS Wholesale Sale \(.*\)$/.test(o.notes)&&<p className="farm-ticket-note">{o.notes}</p>}
    {settings.receiptFooter&&<footer className="farm-ticket-footer">{settings.receiptFooter}</footer>}
  </>;
}
export function FarmReceipt(){
  const a=useApp();const order=a.activeReceiptOrder;
  if(!order)return null;
  const allow=a.currentUser?.role!=='Cashier'||(a.currentUser?.permissions?a.currentUser.permissions.includes('receipts'):a.cashierPermissions.receipts);
  return <ReceiptDialog key={order.id} title="Receipt preview" settings={a.settings} close={()=>a.setActiveReceiptOrder(null)} canPrint={allow}><>{pendingReceipt(order.id)&&<p className="farm-ticket-status">OFFLINE RECEIPT — CLOUD SYNC PENDING</p>}<SaleTicket order={order} settings={a.settings}/></></ReceiptDialog>;
}
export function ShopPaymentReceipt({receipt,close}:{receipt:ShopPayment;close:()=>void}){
  const a=useApp();const settings=a.settings;
  const allow=a.currentUser?.role!=='Cashier'||(a.currentUser?.permissions?a.currentUser.permissions.includes('receipts'):a.cashierPermissions.receipts);
  return <ReceiptDialog key={receipt.id} title="Payment receipt" settings={settings} close={close} canPrint={allow}>
    <TicketHead settings={settings} title="SHOP PAYMENT RECEIPT" invoice={receipt.receiptNumber}/>
    <section className="farm-ticket-meta"><TicketRow label="Date" value={dateLabel(receipt.paymentDate)}/><TicketRow label="Shop" value={receipt.shopName}/>{settings.showCashierOnReceipt!==false&&<TicketRow label="Received by" value={receipt.receivedBy||'—'}/>}</section>
    <div className="farm-ticket-row farm-ticket-cols"><span>INVOICE</span><span>AMOUNT (LKR)</span></div>
    {receipt.allocations.map(x=><div className="farm-ticket-item" key={x.wholesaleOrderId}><TicketRow label={x.invoiceNumber} value={fmt(x.allocatedAmount)} amount/></div>)}
    <section className="farm-ticket-summary"><TicketRow className="farm-ticket-total" label="PAID (LKR)" value={fmt(receipt.paymentAmount)} amount/></section>
    <section className="farm-ticket-status">{settings.showPaymentMethodOnReceipt!==false&&<TicketRow label="Method" value={receipt.paymentMethod}/ >}{receipt.referenceNumber&&<TicketRow label="Reference" value={receipt.referenceNumber}/>}</section>
    {settings.showNotesOnReceipt&&receipt.notes&&<p className="farm-ticket-note">{receipt.notes}</p>}
    {settings.receiptFooter&&<footer className="farm-ticket-footer">{settings.receiptFooter}</footer>}
  </ReceiptDialog>;
}
