import type { StaffPasswordVerifier } from './services/staffCredentials';

export type UserRole =
  | 'Admin'
  | 'Manager'
  | 'Cashier'
  | 'Stock Keeper'
  | 'Delivery Staff'
  | 'Worker';

export type EmployeeUserType = 'Normal' | 'POS Access';

export interface Employee {
  id: string;
  authUserId?: string;
  userType: EmployeeUserType;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  pin: string;
  passwordVerifier?: StaffPasswordVerifier;
  photo: string;
  salary: number;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  workingType?: 'Full-time' | 'Part-time';
  attendance: string;
  status: 'Active' | 'Inactive';
  permissions?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreateEmployeeInput {
  userType: EmployeeUserType;
  name: string;
  email?: string;
  password?: string;
  phone: string;
  role: UserRole;
  photo?: string;
  salary?: number;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other';
  workingType: 'Full-time' | 'Part-time';
  permissions?: string[];
}

export interface CreateEmployeeResult {
  employee: Employee;
  emailSent: boolean;
  emailWarning?: string;
}

export interface UpdateEmployeeInput {
  name: string;
  email?: string;
  newPassword?: string;
  phone: string;
  role: UserRole;
  photo?: string;
  salary?: number;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other';
  workingType: 'Full-time' | 'Part-time';
  permissions?: string[];
  status: 'Active' | 'Inactive';
}

export interface UpdateEmployeeResult {
  employee: Employee;
  emailSent: boolean;
  emailWarning?: string;
}

export interface UpdateEmployeePermissionsResult {
  employee: Employee;
}

export interface SetEmployeeStatusResult {
  employee: Employee;
}

export type SellingUnit = 'kg' | 'g' | 'Piece' | 'Dozen' | 'Tray' | 'Pack';

export interface ProductUnitConversion {
  unit: SellingUnit;
  label: string;
  factorToBase: number; // e.g., 1 Tray = 30 Pieces, 1 Dozen = 12 Pieces, 1 kg = 1000 g
  retailPrice?: number;
  wholesalePrice?: number;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  image: string;
  productsCount: number;
  status: 'Active' | 'Inactive';
  iconName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  categoryId?: string;
  price: number; // retail selling price per base unit
  wholesalePrice: number; // wholesale selling price per base unit
  purchasePrice: number; // weighted average / latest purchase cost per base unit
  stock: number; // physical stock in base unit (kg for chicken, Piece for eggs)
  reservedStock?: number; // reserved for confirmed wholesale orders
  lowStockAlert: number;
  image: string;
  barcode: string;
  sku: string;
  description?: string;
  tax: number; // percentage
  supplier?: string; // preferred supplier name or ID
  preferredSupplierId?: string;
  unit: SellingUnit; // base inventory unit ('kg' or 'Piece' or 'Pack')
  linkedStockProductId?: string; // e.g., Egg Tray shares base stock with Fresh Eggs
  allowedSellingUnits?: SellingUnit[];
  unitConversions?: ProductUnitConversion[];
  expiryTracking?: boolean;
  expiryDate?: string;
  status: 'Active' | 'Inactive';
  isStockItem?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// =========================================================
// RETAIL CUSTOMERS (Individual Customers)
// =========================================================

export interface Customer {
  id: string;
  photo?: string;
  name: string;
  mobile: string;
  email: string;
  dob?: string;
  gender?: string;
  address: string;
  walletBalance: number;
  totalOrders: number;
  totalSpent: number;
  lastPurchaseDate?: string;
  status: 'Active' | 'Inactive';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

// =========================================================
// REGISTERED SHOPS (Wholesale B2B Customers)
// =========================================================

export type ShopType =
  | 'Grocery Shop'
  | 'Supermarket'
  | 'Retail Shop'
  | 'Bakery'
  | 'Hotel'
  | 'Restaurant'
  | 'Distributor'
  | 'Other';

export type PaymentTerms =
  | 'Immediate Payment'
  | '7 Days'
  | '14 Days'
  | '30 Days'
  | 'Custom';

export interface Shop {
  id: string;
  shopName: string;
  shopType: ShopType;
  ownerName: string;
  contactPerson: string;
  primaryPhone: string;
  secondaryPhone?: string;
  email?: string;
  address: string;
  city: string;
  registrationDate: string;
  creditLimit: number;
  paymentTerms: PaymentTerms;
  customPaymentDays?: number;
  openingOutstandingBalance: number;
  currentOutstandingBalance: number;
  totalPurchases: number;
  totalPayments: number;
  deliveryInfo?: string;
  notes?: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt?: string;
}

// =========================================================
// WHOLESALE ORDERS
// =========================================================

export type WholesaleOrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type WholesalePaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';

export type WholesaleDeliveryStatus =
  | 'Pending'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export interface WholesaleOrderItem {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  quantity: number; // in sellingUnit
  sellingUnit: SellingUnit;
  baseQuantity: number; // converted to base unit (kg or Piece)
  baseUnit: SellingUnit;
  wholesaleUnitPrice: number; // price per sellingUnit
  costPricePerBase: number; // COGS reference
  lineTotal: number;
}

export interface WholesaleOrder {
  posOrderId?: string;
  id: string;
  invoiceNumber: string;
  shopId: string;
  shopName: string;
  ownerName?: string;
  shopPhone?: string;
  shopAddress?: string;
  orderDate: string;
  dueDate: string;
  expectedDeliveryDate: string;
  items: WholesaleOrderItem[];
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  grandTotal: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: WholesalePaymentStatus;
  orderStatus: WholesaleOrderStatus;
  deliveryStatus: WholesaleDeliveryStatus;
  stockReserved?: boolean;
  stockDeducted?: boolean;
  createdBy: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

// =========================================================
// SHOP PAYMENTS (Accounts Receivable)
// =========================================================

export type ShopPaymentMethod = 'Cash' | 'Card' | 'Bank Transfer' | 'Cheque';

export interface ShopPaymentAllocation {
  wholesaleOrderId: string;
  invoiceNumber: string;
  allocatedAmount: number;
}

export interface ShopPayment {
  id: string;
  receiptNumber: string;
  shopId: string;
  shopName: string;
  allocations: ShopPaymentAllocation[];
  paymentDate: string;
  paymentAmount: number;
  paymentMethod: ShopPaymentMethod;
  referenceNumber?: string;
  receivedBy: string;
  notes?: string;
  createdAt: string;
}

// =========================================================
// SUPPLIERS (Chicken & Egg Farms / Distributors)
// =========================================================

export type SupplierType =
  | 'Chicken Farm'
  | 'Egg Farm'
  | 'Poultry Distributor'
  | 'Frozen Meat Supplier'
  | 'Other';

export type SupplierPaymentType = 'Paid' | 'Bank Transfer' | 'Pending';

export interface Supplier {
  id: string;
  supplierName: string;
  companyName: string;
  owner: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  supplierType: SupplierType;
  products: string;
  quantitySupplied: string;
  buyingPrice: number;
  paymentTerms: PaymentTerms;
  creditLimit?: number;
  openingOutstandingBalance: number;
  totalPurchases: number;
  totalPayments: number;
  currentOutstandingBalance: number;
  paymentType: SupplierPaymentType;
  registrationDate: string;
  notes?: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierInput {
  supplierName?: string;
  companyName: string;
  owner: string;
  contactPerson?: string;
  phone: string;
  email: string;
  address: string;
  supplierType?: SupplierType;
  products: string;
  quantitySupplied: string;
  buyingPrice: number;
  paymentTerms?: PaymentTerms;
  creditLimit?: number;
  openingOutstandingBalance?: number;
  paymentType: SupplierPaymentType;
  notes?: string;
  status?: 'Active' | 'Inactive';
}

export type UpdateSupplierInput = Partial<CreateSupplierInput>;

// =========================================================
// SUPPLIER PURCHASES
// =========================================================

export type PurchaseStatus =
  | 'Draft'
  | 'Ordered'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export type PurchasePaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';

export interface PurchaseItem {
  id: string;
  productId: string;
  productName: string;
  batchNumber: string;
  purchasedQuantity: number;
  receivedQuantity: number;
  purchaseUnit: SellingUnit;
  baseQuantity: number; // total expected in base unit
  receivedBaseQuantity: number; // already received into inventory
  baseUnit: SellingUnit;
  purchasePrice: number; // per purchaseUnit
  lineTotal: number;
  packingDate?: string;
  expiryDate?: string;
}

export interface SupplierPurchase {
  id: string;
  purchaseInvoiceNumber: string;
  supplierInvoiceNumber?: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  dueDate: string;
  receivedDate?: string;
  items: PurchaseItem[];
  transportCharge: number;
  additionalCharges: number;
  subtotal: number;
  grandTotal: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentMethod: ShopPaymentMethod;
  paymentStatus: PurchasePaymentStatus;
  purchaseStatus: PurchaseStatus;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

// =========================================================
// SUPPLIER PAYMENTS (Accounts Payable)
// =========================================================

export interface SupplierPaymentAllocation {
  purchaseId: string;
  purchaseInvoiceNumber: string;
  allocatedAmount: number;
}

export interface SupplierPayment {
  id: string;
  voucherNumber: string;
  supplierId: string;
  supplierName: string;
  allocations: SupplierPaymentAllocation[];
  paymentDate: string;
  paymentAmount: number;
  paymentMethod: ShopPaymentMethod;
  referenceNumber?: string;
  paidBy: string;
  notes?: string;
  createdAt: string;
}

// =========================================================
// UNIFIED INVENTORY, BATCHES & MOVEMENTS
// =========================================================

export type InventoryStatus = 'Active' | 'Inactive';

export type StockStatusLabel =
  | 'In Stock'
  | 'Low Stock'
  | 'Out of Stock'
  | 'Expiring Soon'
  | 'Expired';

export type StockMovementType =
  | 'Supplier Purchase'
  | 'Retail Sale'
  | 'Wholesale Sale'
  | 'Customer Return'
  | 'Supplier Return'
  | 'Stock Adjustment'
  | 'Wastage';

export interface StockBatch {
  id: string;
  batchNumber: string;
  productId: string;
  productName: string;
  supplierId?: string;
  supplierName?: string;
  purchaseId?: string;
  receivedDate: string;
  expiryDate?: string;
  initialQuantity: number; // in base unit
  remainingQuantity: number; // in base unit
  costPerBaseUnit: number;
  unit: SellingUnit;
  status: 'Active' | 'Depleted' | 'Expired';
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  batchNumber?: string;
  movementType: StockMovementType;
  quantity: number; // positive or negative delta in base unit
  unit: SellingUnit;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  reason?: string;
  performedBy: string;
  createdAt: string;
}

// Legacy alias kept for Header/Inventory compatibility
export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  stock: number;
  reservedStock?: number;
  lowStockAlert: number;
  unit: string;
  sku?: string;
  price: number;
  status: InventoryStatus;
  expiryDate?: string;
  batchNumber?: string;
  supplier?: string;
  createdAt: string;
  updatedAt: string;
}

export type InventoryMovement = StockMovement;

// =========================================================
// STOCK WASTAGE
// =========================================================

export type WastageReason =
  | 'Broken Eggs'
  | 'Expired Chicken'
  | 'Spoiled Chicken'
  | 'Damaged Packaging'
  | 'Storage Damage'
  | 'Handling Damage'
  | 'Weight Loss'
  | 'Other';

export interface StockWastage {
  id: string;
  productId: string;
  productName: string;
  category: string;
  batchNumber?: string;
  quantity: number; // in wastageUnit
  unit: SellingUnit;
  baseQuantity: number; // in base unit
  baseUnit: SellingUnit;
  reason: WastageReason;
  purchaseCost: number; // cost per base unit
  totalLossValue: number;
  recordedDate: string;
  recordedBy: string;
  notes?: string;
  createdAt: string;
}

// =========================================================
// RETAIL POS ORDERS
// =========================================================

export type OrderStatus =
  | 'Completed'
  | 'Preparing'
  | 'Ready'
  | 'On the way'
  | 'Cancelled';

export type OrderPaymentStatus = 'Paid' | 'Pending' | 'Refunded';

export type OrderType = 'Retail Sale' | 'Wholesale Sale' | 'Takeaway' | 'Delivery';

export type PaymentMethod =
  | 'Cash'
  | 'Card'
  | 'Bank Transfer'
  | 'Cheque'
  | 'Credit'
  | 'Partial Payment'
  | 'QR'
  | 'Split Payment';

export type PaymentStatus = 'Paid' | 'Pending' | 'Partially Paid' | 'Refunded';

export interface OrderItem {
  itemId?: string;
  productId?: string | null;
  product: Product;
  quantity: number; // in sellingUnit (supports decimals for kg)
  sellingUnit?: SellingUnit;
  baseQuantity?: number; // converted to base unit
  price: number; // unit price for sellingUnit
  fixedAmount?: number; // exact requested LKR amount for a retail kg line
  discount?: number; // optional manual line discount
  notes?: string;
}

export interface Order {
  id: string;
  saleType?: 'Retail' | 'Wholesale';
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  shopId?: string | null;
  shopName?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paidAmount?: number;
  changeAmount?: number;
  type: OrderType;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  time: string;
  date: string;
  createdAt: string;
  cashierName: string;
  notes?: string;
  qrCodeUrl?: string;
}

export interface CreateOrderInput {
  cashierName?: string;
  saleType?: 'Retail' | 'Wholesale';
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  shopId?: string;
  shopName?: string;
  items: OrderItem[];
  discount: number;
  taxPercentage: number;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAmount?: number;
  changeAmount?: number;
  notes?: string;
}

export interface OrderEditLine {
  itemId?: string;
  productId: string | null;
  name: string;
  quantity: number;
  price: number;
  notes?: string;
}

export interface UpdateOrderInput {
  items?: OrderEditLine[];
  discount?: number;
  original?: Order;
  requestId?: string;
  customerName: string;
  customerPhone?: string;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  notes?: string;
}

export interface HeldOrder {
  id: string;
  saleType?: 'Retail' | 'Wholesale';
  customer: Customer | null;
  shop?: Shop | null;
  items: OrderItem[];
  discount: number;
  orderType: OrderType;
  time: string;
  date: string;
  notes?: string;
}

// =========================================================
// EXPENSES, SALARIES, SETTINGS, NOTIFICATIONS
// =========================================================

export interface Expense {
  id: string;
  category: string;
  amount: number;
  date: string;
  notes: string;
  receiptImage?: string;
  addedBy: string;
  addedById?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateExpenseInput {
  category: string;
  amount: number;
  date: string;
  notes?: string;
  receiptImage?: string;
  addedBy: string;
}

export interface UpdateExpenseInput {
  category: string;
  amount: number;
  date: string;
  notes?: string;
  receiptImage?: string;
}

export interface SalaryRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  date: string;
  notes?: string;
  createdBy?: string;
  createdAt: string;
}

export interface CreateSalaryInput {
  employeeId: string;
  employeeName: string;
  amount: number;
  date: string;
  notes?: string;
}

export interface UpdateSalaryInput {
  amount: number;
  date: string;
  notes?: string;
}

export interface StoreSettings {
  storeName: string;
  address: string;
  phone: string;
  email: string;
  logo: string;
  banner: string;
  currency: string;
  taxPercentage: number;
  defaultDiscount: number;
  receiptFooter: string;
  enableNotifications: boolean;
  lowStockThreshold: number;
  printerName: string;
  autoPrintReceipt: boolean;
  showLogoOnReceipt?: boolean;
  showAddressOnReceipt?: boolean;
  showPointsOnReceipt?: boolean;
  showQrCodeOnReceipt?: boolean;
  showCashierOnReceipt?: boolean;
  showCustomerOnReceipt?: boolean;
  showNotesOnReceipt?: boolean;
  showPaymentMethodOnReceipt?: boolean;
  showTaxBreakdownOnReceipt?: boolean;
  receiptPaperWidth?: '80mm' | '58mm';
  receiptFontSize?: 'Compact' | 'Standard' | 'Comfortable';
  receiptHeaderTitle?: string;
  receiptHeaderTagline?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'order' | 'stock' | 'customer' | 'employee' | 'system' | 'wholesale' | 'purchase';
  time: string;
  read: boolean;
}

export interface DashboardMetrics {
  todayTotalSales: number;
  todayRetailSales: number;
  todayWholesaleSales: number;
  todayPurchases: number;
  todayGrossProfit: number;
  totalRegisteredShops: number;
  shopOutstandingBalance: number;
  supplierOutstandingBalance: number;
  chickenStockKg: number;
  eggStockPieces: number;
  lowStockProductsCount: number;
  todayExpenses: number;
}

export interface DashboardData {
  metrics: DashboardMetrics;
  generatedAt: string;
}

export type ActiveView =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'deactivatedOrders'
  | 'customers'
  | 'shops'
  | 'wholesaleOrders'
  | 'deliveryOrders'
  | 'shopPayments'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'wastage'
  | 'suppliers'
  | 'purchases'
  | 'supplierPayments'
  | 'employees'
  | 'salary'
  | 'expenses'
  | 'reports'
  | 'settings';
