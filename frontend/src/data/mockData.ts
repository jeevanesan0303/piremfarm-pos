import { Category,Customer,Employee,Expense,NotificationItem,Order,Product,SalaryRecord,Shop,ShopPayment,StockBatch,StockMovement,StockWastage,StoreSettings,Supplier,SupplierPayment,SupplierPurchase,WholesaleOrder } from '../types';
import farmLogo from '../assets/logo.png';
const now = new Date().toISOString();
export const INITIAL_CATEGORIES: Category[] = [
 {id:'cat-eggs',name:'Eggs',description:'Eggs supplied to shops and retail customers',image:'',productsCount:0,status:'Active'},
 {id:'cat-chicken',name:'Chicken',description:'Whole poultry by type',image:'',productsCount:0,status:'Active'},
];
function item(id:string,name:string,egg:boolean,price:number,wholesalePrice:number,purchasePrice:number,stock:number):Product {
 const base=egg?'Piece':'kg';
 return {id,name,category:egg?'Eggs':'Chicken',categoryId:egg?'cat-eggs':'cat-chicken',price,wholesalePrice,purchasePrice,stock,reservedStock:0,lowStockAlert:egg?90:10,image:'',sku:id.toUpperCase(),barcode:'',tax:0,unit:base,allowedSellingUnits:egg?['Tray','Dozen','Piece']:['kg'],unitConversions:egg?[{unit:'Piece',label:'Egg',factorToBase:1},{unit:'Dozen',label:'12 eggs',factorToBase:12},{unit:'Tray',label:'30 eggs',factorToBase:30}]:[{unit:'kg',label:'Kilogram',factorToBase:1}],status:'Active',isStockItem:true,createdAt:now,updatedAt:now};
}
export const INITIAL_PRODUCTS:Product[]=[];
export const INITIAL_SHOPS:Shop[]=[];
export const INITIAL_EMPLOYEES:Employee[]=[];
export const INITIAL_ORDERS:Order[]=[];
export const INITIAL_WHOLESALE_ORDERS:WholesaleOrder[]=[];
export const INITIAL_SHOP_PAYMENTS:ShopPayment[]=[];
export const INITIAL_PURCHASES:SupplierPurchase[]=[];
export const INITIAL_SUPPLIER_PAYMENTS:SupplierPayment[]=[];
export const INITIAL_WASTAGE:StockWastage[]=[];
export const INITIAL_STOCK_BATCHES:StockBatch[]=INITIAL_PRODUCTS.map(p=>({id:'opening-'+p.id,batchNumber:'OPEN-'+p.id,productId:p.id,productName:p.name,receivedDate:now.slice(0,10),initialQuantity:p.stock,remainingQuantity:p.stock,costPerBaseUnit:p.purchasePrice,unit:p.unit,status:'Active'}));
export const INITIAL_STOCK_MOVEMENTS:StockMovement[]=[];
export const INITIAL_CUSTOMERS:Customer[]=[];
export const INITIAL_SUPPLIERS:Supplier[]=[];
export const INITIAL_EXPENSES:Expense[]=[];
export const INITIAL_SALARIES:SalaryRecord[]=[];
export const INITIAL_NOTIFICATIONS:NotificationItem[]=[];
export const DEFAULT_SETTINGS:StoreSettings={storeName:'Pirem Farm',address:'',phone:'',email:'ppirem41@gmail.com',logo:'/brand/pirem-farm-logo.webp',banner:'',currency:'LKR',taxPercentage:0,defaultDiscount:0,receiptFooter:'Thank you for choosing Pirem Farm!',enableNotifications:true,lowStockThreshold:10,printerName:'',autoPrintReceipt:false,showLogoOnReceipt:true,showAddressOnReceipt:true,showPointsOnReceipt:false,showQrCodeOnReceipt:false,showCashierOnReceipt:true,showCustomerOnReceipt:true,showNotesOnReceipt:true,showPaymentMethodOnReceipt:true,showTaxBreakdownOnReceipt:false,receiptPaperWidth:'80mm',receiptFontSize:'Standard',receiptHeaderTitle:'Pirem Farm',receiptHeaderTagline:'Chicken & Egg Supply'};
