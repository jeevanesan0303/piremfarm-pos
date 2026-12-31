import {useState} from 'react';
import { WifiOff, RefreshCw, Download, ReceiptText, Printer } from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {getQueue} from '../../lib/offlineStore';
import {Dialog,money} from '../farm/ui';
export function OfflineBanner(){
 const a=useApp();const [show,setShow]=useState(false);
 if(!a.offlineMode&&!a.pendingSales&&!a.offlineIssue)return null;
 const pending=a.pendingSales?getQueue():[];
 return <><section className="pf-offline-banner" role="status">
  <WifiOff size={22}/><div><strong>{a.pendingSales?a.pendingSales+' bill(s) saved on this device — sync pending':'Offline billing'}</strong>
  <p>{a.offlineIssue||(!a.offlineLeaseValid?'Reconnect and sign in before making another bill.':'Retail cash billing only. Keep this browser signed in; do not clear site data.')}</p></div>
  <div className="pf-button-row"><button className="pf-btn secondary mini" onClick={()=>void a.syncPendingSales()}><RefreshCw size={15}/> Retry sync</button>{a.pendingSales>0&&<><button className="pf-btn secondary mini" onClick={()=>setShow(true)}><ReceiptText size={15}/> Pending bills</button><button className="pf-btn secondary mini" onClick={a.downloadPendingSales}><Download size={15}/> Pending backup</button></>}</div>
 </section>{show&&<Dialog title="Pending offline bills" wide close={()=>setShow(false)}><div className="pf-table-wrap"><table className="pf-table"><thead><tr><th>Receipt</th><th>Date</th><th>Total</th><th>Receipt</th></tr></thead><tbody>{pending.map(p=><tr key={p.mutationId}><td>{p.order.id}</td><td>{p.order.date}</td><td>{money(p.order.total)}</td><td><button className="pf-btn secondary mini" onClick={()=>{setShow(false);a.setActiveReceiptOrder(p.order)}}><Printer size={15}/> Receipt</button></td></tr>)}</tbody></table>{!pending.length&&<p>No pending bills.</p>}</div></Dialog>}</>
}
