import {OfflineBanner} from './components/common/OfflineBanner';
import {confirmAction} from './lib/alerts';
import {ResetPasswordPage} from './components/auth/ResetPasswordPage';
import React,{useEffect,useState,lazy,Suspense} from 'react';
import { AppProvider,useApp } from './context/AppContext';
import { ThemeProvider,useTheme } from './context/ThemeContext';
import type { ActiveView } from './types';
import { LayoutDashboard,ReceiptText,History,Store,Truck,Wallet,Boxes,Package,ChartNoAxesCombined,Settings,Users,ShoppingCart,Tags,UserRound,Landmark,Contact,ChevronDown,ChevronRight,Menu,X,Bell,Moon,Sun,LogOut,Plus,AlertTriangle,Clock,MoreHorizontal,PackageMinus,Truck as TruckIcon, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { FarmDashboard } from './components/farm/FarmDashboard';
import { FarmBilling } from './components/farm/FarmBilling';
import { FarmProducts,FarmStock } from './components/farm/FarmStock';
import { FarmShops,FarmShopPayments } from './components/farm/FarmShops';
import { FarmHistory,FarmReceipt } from './components/farm/FarmHistory';
const CategoriesView=lazy(()=>import('./components/categories/CategoriesView').then(m=>({default:m.CategoriesView})));
const CustomersView=lazy(()=>import('./components/customers/CustomersView').then(m=>({default:m.CustomersView})));
const SuppliersView=lazy(()=>import('./components/suppliers/SuppliersView').then(m=>({default:m.SuppliersView})));
const PurchasesView=lazy(()=>import('./components/purchases/PurchasesView').then(m=>({default:m.PurchasesView})));
const SupplierPaymentsView=lazy(()=>import('./components/supplierPayments/SupplierPaymentsView').then(m=>({default:m.SupplierPaymentsView})));
const StockWastageView=lazy(()=>import('./components/wastage/StockWastageView').then(m=>({default:m.StockWastageView})));
const WholesaleOrdersView=lazy(()=>import('./components/wholesale/WholesaleOrdersView').then(m=>({default:m.WholesaleOrdersView})));
const EmployeesView=lazy(()=>import('./components/employees/EmployeesView').then(m=>({default:m.EmployeesView})));
const ExpensesView=lazy(()=>import('./components/expenses/ExpensesView').then(m=>({default:m.ExpensesView})));
const SalaryView=lazy(()=>import('./components/salary/SalaryView').then(m=>({default:m.SalaryView})));
const SettingsView=lazy(()=>import('./components/settings/SettingsView').then(m=>({default:m.SettingsView})));
import { getAvailableStock } from './services/inventoryService';
import { qty } from './components/farm/ui';
import { LoginPage } from './components/auth/LoginPage';
import logo from './assets/logo.png';
type Entry={view:ActiveView;label:string;Icon:typeof Store};
const groups:{label:string;entries:Entry[]}[]=[
 {label:'Workspace',entries:[{view:'dashboard',label:'Overview',Icon:LayoutDashboard},{view:'pos',label:'New bill',Icon:ReceiptText},{view:'orders',label:'Sales history',Icon:History}]},
 {label:'Egg supply',entries:[{view:'shops',label:'Registered shops',Icon:Store},{view:'wholesaleOrders',label:'Egg supply invoices',Icon:Truck},{view:'shopPayments',label:'Shop payments',Icon:Wallet}]},
 {label:'Inventory',entries:[{view:'inventory',label:'Stock management',Icon:Boxes},{view:'products',label:'Products & prices',Icon:Package}]},
];
const extras:Entry[]=[{view:'deliveryOrders',label:'Delivery planning',Icon:TruckIcon},{view:'wastage',label:'Stock wastage',Icon:PackageMinus},{view:'categories',label:'Categories',Icon:Tags},{view:'purchases',label:'Purchases',Icon:ShoppingCart},{view:'suppliers',label:'Suppliers',Icon:Truck},{view:'supplierPayments',label:'Supplier payments',Icon:Landmark},{view:'customers',label:'Retail customers',Icon:Contact},{view:'expenses',label:'Expenses',Icon:Wallet},{view:'employees',label:'Staff',Icon:Users},{view:'salary',label:'Salaries',Icon:Wallet}];

const bottom:Entry[]=[{view:'reports',label:'Sales reports',Icon:ChartNoAxesCombined},{view:'settings',label:'Settings',Icon:Settings}];
const all=[...groups.flatMap(g=>g.entries),...bottom,...extras];
function AppContent(){
 const a=useApp();const {theme,toggleTheme}=useTheme();const [mobile,setMobile]=useState(false);const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem('piremfarm_sidebar_collapsed')==='true'}catch{return false}});useEffect(()=>{try{localStorage.setItem('piremfarm_sidebar_collapsed',String(collapsed))}catch{}},[collapsed]);const [more,setMore]=useState(false);const [popover,setPopover]=useState<'alerts'|'profile'|null>(null);const [now,setNow]=useState(new Date());useEffect(()=>{const id=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(id)},[]);
 const user=a.currentUser;
 const can=(view:ActiveView)=>{if(!user)return false;if(a.offlineMode&&view!=='pos')return false;if(user.role==='Admin')return true;if(view==='dashboard')return user.role==='Manager';if(['settings','employees','salary','deactivatedOrders'].includes(view))return false;const key=view==='deliveryOrders'?'wholesaleOrders':view;const has=(k:string)=>user.permissions?user.permissions.includes(k):!!a.cashierPermissions[k];return has(key)||view==='orders'&&has('pos')};
 const available=all.filter(x=>can(x.view));const view=can(a.activeView)?a.activeView:available[0]?.view;
 const go=(v:ActiveView)=>{if(!can(v))return;a.setActiveView(v);setMobile(false);setPopover(null)};
 useEffect(()=>{if(extras.some(e=>e.view===view))setMore(true)},[view]);
 if(a.authLoading)return <div className="pf-loading"><img src={logo} alt="Pirem Farm"/><p>Loading workspace…</p></div>;
 if(!user)return <LoginPage/>;
 if(!view)return <div className="pf-loading"><h2>No module access</h2><button className="pf-btn primary" onClick={()=>a.logout()}>Sign out</button></div>;
 const current=all.find(e=>e.view===view);
 const signOut=async()=>{if(a.cart.length&&!(await confirmAction('Sign out and clear the current unsaved bill?')))return;await a.logout();};
 const low=a.products.filter(p=>p.status==='Active'&&!p.linkedStockProductId&&getAvailableStock(p,a.products)<=p.lowStockAlert);
 const viewContent=()=>{switch(view){
  case 'dashboard':return <FarmDashboard/>;
  case 'pos':return <FarmBilling/>;
  case 'orders':return <FarmHistory key="retail"/>;
  case 'wholesaleOrders':return <FarmHistory key="egg" wholesaleOnly/>;
  case 'shops':return <FarmShops/>;
  case 'shopPayments':return <FarmShopPayments/>;
  case 'inventory':return <FarmStock/>;
  case 'products':return <FarmProducts/>;
  case 'reports':return <FarmHistory key="reports" report/>;
  case 'deliveryOrders':return <WholesaleOrdersView/>;
  case 'wastage':return <StockWastageView/>;
  case 'categories':return <CategoriesView/>;
  case 'purchases':return <PurchasesView/>;
  case 'suppliers':return <SuppliersView/>;
  case 'supplierPayments':return <SupplierPaymentsView/>;
  case 'customers':return <CustomersView/>;
  case 'expenses':return <ExpensesView/>;
  case 'employees':return <EmployeesView/>;
  case 'salary':return <SalaryView/>;
  case 'settings':return <SettingsView/>;
  default:return <FarmDashboard/>;
 }};
 const nav=(entry:Entry)=><button key={entry.view} onClick={()=>go(entry.view)} className={'pf-nav-item '+(view===entry.view?'active':'')} title={entry.label} aria-label={entry.label} aria-current={view===entry.view?'page':undefined}><entry.Icon size={19}/><span>{entry.label}</span>{view===entry.view&&<span className="pf-active-dot"/>}</button>;
 return <div className={'app-shell pf-shell '+(collapsed?'pf-collapsed':'')}>
  {mobile&&<button className="pf-mobile-shade" aria-label="Close menu" onClick={()=>setMobile(false)}/>}
  <aside className={'pf-sidebar '+(mobile?'mobile-open':'')}><div className="pf-brand"><img src={a.settings.logo||logo} alt="Pirem Farm"/><div><strong>{a.settings.storeName||'Pirem Farm'}</strong><span>Chicken & Egg Supply</span></div><button className="pf-icon pf-close-mobile" onClick={()=>setMobile(false)} aria-label="Close menu"><X size={20}/></button></div>
   <nav className="pf-navigation" aria-label="Main navigation">{groups.map(g=>{const entries=g.entries.filter(x=>can(x.view));return entries.length>0&&<div className="pf-nav-section" key={g.label}><h3>{g.label}</h3>{entries.map(nav)}</div>})}{bottom.filter(x=>can(x.view)).length>0&&<div className="pf-nav-section"><h3>Business</h3>{bottom.filter(x=>can(x.view)).map(nav)}</div>}
   {extras.some(x=>can(x.view))&&<div className="pf-nav-section pf-extra"><button className="pf-nav-item" title="More tools" aria-label="More tools" onClick={()=>setMore(!more)} aria-expanded={more}><MoreHorizontal size={20}/><span>More tools</span><ChevronDown size={17} className={more?'pf-rotated':''}/></button>{more&&<div className="pf-extra-items">{extras.filter(x=>can(x.view)).map(nav)}</div>}</div>}</nav>
   <div className="pf-side-foot"><div className="pf-local-status"><span className={a.offlineMode?"pf-offline-dot":"pf-online-dot"}/> {a.pendingSales>0?"Sync pending":a.offlineMode?"Offline workspace":"Cloud workspace"}<small>{a.pendingSales?a.pendingSales+" pending bill(s)":a.cloudBusy?"Saving…":a.offlineMode?"Device storage":"Supabase database"}</small></div><button className="pf-nav-item pf-logout" title="Sign out" aria-label="Sign out" onClick={()=>void signOut()}><LogOut size={18}/><span>Sign out</span></button></div>
  </aside>
  <div className="pf-main"><header className="pf-topbar"><div className="pf-top-left"><button className="pf-icon pf-desktop-toggle" title={collapsed?'Expand sidebar':'Collapse sidebar'} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?<PanelLeftOpen size={21}/>:<PanelLeftClose size={21}/>}</button><button className="pf-icon pf-mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Menu size={22}/></button><div className="pf-breadcrumb"><span>Pirem Farm</span><ChevronRight size={15}/><strong>{current?.label||'Workspace'}</strong></div></div><div className="pf-top-actions"><span className="pf-top-date"><Clock size={16}/>{now.toLocaleTimeString('en-LK',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Colombo'})}</span>{can('pos')&&view!=='pos'&&<button className="pf-btn primary pf-header-new" onClick={()=>go('pos')}><Plus size={18}/> New bill</button>}<button className="pf-icon" aria-label={theme==='light'?'Switch to dark mode':'Switch to light mode'} onClick={toggleTheme}>{theme==='light'?<Moon size={20}/>:<Sun size={20}/>}</button>{(can('inventory')||user.role==='Manager')&&<div className="pf-popover-anchor"><button className="pf-icon pf-notif-button" aria-label="Stock alerts" aria-expanded={popover==='alerts'} onClick={()=>setPopover(popover==='alerts'?null:'alerts')}><Bell size={20}/>{low.length>0&&<span>{low.length}</span>}</button>{popover==='alerts'&&<div className="pf-popover"><div className="pf-pop-head"><strong>Stock alerts</strong><button className="pf-icon plain" onClick={()=>setPopover(null)} aria-label="Close alerts"><X size={17}/></button></div>{low.length?low.map(p=><button className="pf-alert-item" key={p.id} onClick={()=>go('inventory')}><AlertTriangle size={18}/><span><strong>{p.name}</strong><small>{qty(getAvailableStock(p,a.products))} {p.unit} available · min {p.lowStockAlert}</small></span></button>):<p className="pf-pop-empty">Stock levels are healthy.</p>}</div>}</div>}<div className="pf-popover-anchor"><button className="pf-profile" onClick={()=>setPopover(popover==='profile'?null:'profile')} aria-expanded={popover==='profile'}><span className="pf-avatar">{user.name.charAt(0).toUpperCase()}</span><span className="pf-profile-text"><strong>{user.name}</strong><small>{user.role}</small></span><ChevronDown size={16}/></button>{popover==='profile'&&<div className="pf-popover profile"><div className="pf-pop-head"><strong>{user.email}</strong></div>{can('settings')&&<button className="pf-alert-item" onClick={()=>go('settings')}><Settings size={18}/> Settings</button>}<button className="pf-alert-item" onClick={()=>void signOut()}><LogOut size={18}/> Sign out</button></div>}</div></div></header>
  <main className={'pf-content '+(extras.some(x=>x.view===view)||view==='settings'?'pf-legacy-content':'')} key={view}><OfflineBanner/><Suspense fallback={<div className="pf-page">Loading…</div>}>{viewContent()}</Suspense></main></div><FarmReceipt/>{a.cloudBusy&&<div className="pf-cloud-overlay" role="status"><div>Saving securely…</div></div>}{a.cloudBlocked&&<div className="pf-cloud-overlay" role="alert"><div><strong>{a.cloudBlocked}</strong><button className="pf-btn primary" onClick={()=>location.reload()}>Reload workspace</button></div></div>}
 </div>
}
export default function App(){if(new URLSearchParams(location.hash.slice(1)).get("type")==="recovery")return <ResetPasswordPage/>;return <ThemeProvider><AppProvider><AppContent/></AppProvider></ThemeProvider>}
