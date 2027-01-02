import {amountWeight, saleLineAmount, supportsAmountPricing, validAmount} from '../utils/salePricing';
import {api,CloudError} from '../lib/cloudApi';
import type {ProductCreateInput} from '../services/productService';
import {changeCompletedSale, type SaleCorrection} from '../services/farmCorrections';
import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  Employee,
  Customer,
  Category,
  Product,
  Supplier,
  Expense,
  Order,
  OrderItem,
  OrderType,
  PaymentMethod,
  StoreSettings,
  NotificationItem,
  ActiveView,
  SalaryRecord,
  HeldOrder,
  InventoryItem,
  InventoryMovement,
  OrderPaymentStatus,
  OrderStatus,
  CreateSupplierInput,
  UpdateSupplierInput,
  CreateEmployeeInput,
  CreateEmployeeResult,
  UpdateEmployeeInput,
  UpdateEmployeeResult,
  CreateSalaryInput,
  UpdateSalaryInput,
  CreateExpenseInput,
  UpdateExpenseInput,
  UpdateOrderInput,
  Shop,
  WholesaleOrder,
  WholesaleOrderStatus,
  WholesaleDeliveryStatus,
  ShopPayment,
  ShopPaymentMethod,
  SupplierPurchase,
  SupplierPayment,
  StockBatch,
  StockMovement,
  StockMovementType,
  StockWastage,
  WastageReason,
  SellingUnit,
} from '../types';
import {
  INITIAL_EMPLOYEES, INITIAL_CUSTOMERS, INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS, INITIAL_EXPENSES,
  INITIAL_ORDERS, DEFAULT_SETTINGS, INITIAL_NOTIFICATIONS, INITIAL_SALARIES,
  INITIAL_SHOPS, INITIAL_WHOLESALE_ORDERS, INITIAL_SHOP_PAYMENTS,
  INITIAL_PURCHASES, INITIAL_SUPPLIER_PAYMENTS, INITIAL_WASTAGE,
  INITIAL_STOCK_BATCHES, INITIAL_STOCK_MOVEMENTS,
} from '../data/mockData';
import { clearAppStorage, generateLocalId, readLocal, writeLocal, installCloudState, startMutation, flushMutation, rollbackMutation, endMutation, syncQueuedSales, isMutating, getCloudUser, type CloudState } from '../lib/localStore';
import { cachedSession, cacheSession, clearOfflineSession, deviceInfo, getQueue, invalidateOfflineLease, actorId, readDevice, setNetworkDown, withOfflineLock, downloadPending } from '../lib/offlineStore';
import { alertError, mutationAlert, mutationError } from '../lib/alerts';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { customerService } from '../services/customerService';
import { shopService } from '../services/shopService';
import { wholesaleService } from '../services/wholesaleService';
import { shopPaymentService } from '../services/shopPaymentService';
import { purchaseService } from '../services/purchaseService';
import { supplierPaymentService } from '../services/supplierPaymentService';
import { wastageService } from '../services/wastageService';
import {
  inventoryService,
  getUnitFactorToBase,
  getUnitPrice,
  getAvailableStock,
} from '../services/inventoryService';
import {
  createOrder,
  getOrders,
  updateOrder as updateOrderLocally,
  updateOrderStatus as updateOrderStatusLocally,
  updateOrderPaymentStatus as updateOrderPaymentStatusLocally,
  deactivateOrder as deactivateOrderLocally,
  restoreOrder as restoreOrderLocally,
  permanentlyDeleteOrder as permanentlyDeleteOrderLocally,
} from '../services/orderService';
// import { OrderPaymentStatus, OrderStatus } from '../types';
import { employeeService } from '../services/employeeService';
import { salaryService } from '../services/salaryService';
import { expenseService } from '../services/expenseService';
import { settingsService } from '../services/settingsService';
import { authService } from '../services/authService';

interface AppContextType {
  currentUser: Employee | null;
  cloudBusy: boolean;
  cloudBlocked: string;
  offlineMode: boolean;
  pendingSales: number;
  offlineIssue: string;
  offlineLeaseValid: boolean;
  syncPendingSales: () => Promise<void>;
  downloadPendingSales: () => void;
  saveFarmProduct: (id:string|null,input:ProductCreateInput)=>Promise<void>;
  setCurrentUser: (user: Employee | null) => void;
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;

  // Cart / POS State
  posSaleType: 'Retail' | 'Wholesale';
  setPosSaleType: (type: 'Retail' | 'Wholesale') => void;
  selectedShop: Shop | null;
  setSelectedShop: (shop: Shop | null) => void;
  cart: OrderItem[];
  cartOrderType: OrderType;
  setCartOrderType: (type: OrderType) => void;
  cartDiscount: number;
  setCartDiscount: (discount: number) => void;
  selectedCustomer: Customer | null;
  setSelectedCustomer: (customer: Customer | null) => void;
  addToCart: (product: Product, quantity?: number, sellingUnit?: SellingUnit) => void;
  setCartAmount: (product: Product, amount: number) => void;
  updateCartQuantity: (productId: string, quantity: number, sellingUnit?: SellingUnit) => void;
  updateCartItemUnit: (productId: string, sellingUnit: SellingUnit) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;

  // Active Receipt Modal
  activeReceiptOrder: Order | null;
  setActiveReceiptOrder: (order: Order | null) => void;

  // Payment Modal
  isPaymentModalOpen: boolean;
  setIsPaymentModalOpen: (open: boolean) => void;
  processPayment: (
    method: PaymentMethod,
    notes?: string,
    paidAmount?: number
  ) => Promise<void>;

  // PIN Login Modal
  isPinModalOpen: boolean;
  setIsPinModalOpen: (open: boolean) => void;
  loginWithPin: (pin: string, employeeId?: string) => boolean;

  // Hold / Resume Orders
  heldOrders: HeldOrder[];
  holdCurrentCart: (notes?: string) => void;
  resumeHeldOrder: (id: string) => void;
  deleteHeldOrder: (id: string) => void;

  // Global Search
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Data Collections
  products: Product[];
  categories: Category[];
  orders: Order[];
  ordersLoading: boolean;
  customers: Customer[];
  shops: Shop[];
  selectedShopForDetails: Shop | null;
  setSelectedShopForDetails: (shop: Shop | null) => void;
  wholesaleOrders: WholesaleOrder[];
  shopPayments: ShopPayment[];
  purchases: SupplierPurchase[];
  supplierPayments: SupplierPayment[];
  wastageRecords: StockWastage[];
  stockBatches: StockBatch[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  employees: Employee[];
  expenses: Expense[];
  settings: StoreSettings;
  notifications: NotificationItem[];

  refreshOrders: () => Promise<void>;
  updateOrder: (id: string, updates: UpdateOrderInput) => Promise<void>;
  updateOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  updateOrderPaymentStatus: (id: string, status: OrderPaymentStatus) => Promise<void>;
  deactivateOrder: (id: string) => Promise<void>;
  restoreOrder: (id: string) => Promise<void>;
  permanentlyDeleteOrder: (id: string) => Promise<void>;

  // CRUD Actions
  addProduct: (
    product: Omit<Product, 'id'>
  ) => Promise<void>;

  updateProduct: (
    id: string,
    product: Partial<Product>
  ) => Promise<void>;

  deleteProduct: (
    id: string
  ) => Promise<void>;

  refreshProducts: () => Promise<void>;

  addCategory: (
    category: Omit<
      Category,
      'id' | 'productsCount'
    >
  ) => Promise<void>;

  updateCategory: (
    id: string,
    category: Partial<Category>
  ) => Promise<void>;

  deleteCategory: (
    id: string
  ) => Promise<void>;

  refreshCategories: () => Promise<void>;

  addCustomer: (
    customer: Omit<
      Customer,
      'id'
      | 'totalOrders'
      | 'totalSpent'
      | 'walletBalance'
      | 'createdAt'
      | 'updatedAt'
    >
  ) => Promise<void>;

  updateCustomer: (
    id: string,
    customer: Partial<Customer>
  ) => Promise<void>;

  deleteCustomer: (
    id: string
  ) => Promise<'deleted'|'archived'>;

  refreshCustomers: () => Promise<void>;

  // Registered Shops
  addShop: (shop: Omit<Shop, 'id' | 'createdAt' | 'currentOutstandingBalance' | 'totalPurchases' | 'totalPayments'>) => Promise<Shop>;
  updateShop: (id: string, patch: Partial<Shop>) => Promise<Shop>;
  removeFarmShop:(id:string)=>Promise<"deleted"|"archived">;
  correctFarmBill:(invoice:string,supply:boolean,patch:SaleCorrection|null,reason?:string)=>Promise<void>;

  // Wholesale Orders
  createWholesaleOrder: (order: Omit<WholesaleOrder, 'id' | 'invoiceNumber' | 'createdAt'>) => Promise<WholesaleOrder>;
  editEggSale: (id: string, patch: Partial<WholesaleOrder>) => Promise<WholesaleOrder>;
  deleteEggSale: (id: string) => Promise<void>;
  updateWholesaleOrder: (id: string, patch: Partial<WholesaleOrder>) => Promise<WholesaleOrder>;
  confirmWholesaleOrder: (id: string) => Promise<void>;
  deliverWholesaleOrder: (id: string) => Promise<void>;
  updateWholesaleDeliveryStatus: (id: string, status: WholesaleDeliveryStatus) => Promise<void>;
  cancelWholesaleOrder: (id: string) => Promise<void>;

  // Shop Payments
  recordShopPayment: (payment: Omit<ShopPayment, 'id' | 'receiptNumber' | 'createdAt'>) => Promise<ShopPayment>;
  editShopPayment: (id: string, payment: Omit<ShopPayment, 'id' | 'receiptNumber' | 'createdAt'>) => Promise<ShopPayment>;
  deleteShopPayment: (id: string) => Promise<void>;

  // Supplier Purchases
  createPurchase: (purchase: Omit<SupplierPurchase, 'id' | 'purchaseInvoiceNumber' | 'createdAt'>) => Promise<SupplierPurchase>;
  updatePurchase: (id: string, patch: Partial<SupplierPurchase>) => Promise<SupplierPurchase>;
  editPurchase: (id: string, patch: Partial<SupplierPurchase>) => Promise<SupplierPurchase>;
  deletePurchase: (id: string) => Promise<void>;
  receivePurchaseStock: (purchaseId: string, receivedQuantities: Record<string, number>) => Promise<void>;
  cancelPurchase: (id: string) => Promise<void>;

  // Supplier Payments
  recordSupplierPayment: (payment: Omit<SupplierPayment, 'id' | 'voucherNumber' | 'createdAt'>) => Promise<SupplierPayment>;

  editSupplierPayment: (id: string, input: Omit<SupplierPayment, 'id' | 'voucherNumber' | 'createdAt'>) => Promise<SupplierPayment>;
  deleteSupplierPayment: (id: string) => Promise<void>;

  // Stock Wastage
  recordWastage: (input: {
    productId: string;
    batchNumber?: string;
    quantity: number;
    unit: SellingUnit;
    reason: WastageReason;
    recordedDate: string;
    notes?: string;
  }) => Promise<StockWastage>;

  correctWastage: (id:string,changes:{quantity:number;reason:WastageReason;recordedDate:string;notes?:string}|null,correctionReason:string)=>Promise<void>;

  // Demo Data Reset
  resetDemoData: () => void;

  suppliersLoading: boolean;

  refreshSuppliers: () => Promise<void>;

  addSupplier: (
    supplier: CreateSupplierInput
  ) => Promise<void>;

  updateSupplier: (
    id: string,
    supplier: UpdateSupplierInput
  ) => Promise<void>;

  deleteSupplier: (
    id: string
  ) => Promise<void>;

  employeesLoading: boolean;
  refreshEmployees: () => Promise<void>;
  addEmployee: (
    employee: CreateEmployeeInput,
  ) => Promise<CreateEmployeeResult>;

  updateEmployee: (
  id: string,
  employee: UpdateEmployeeInput,
) => Promise<UpdateEmployeeResult>;

deleteEmployee: (id: string) => Promise<void>;

setEmployeeStatus: (
  id: string,
  status: Employee['status'],
) => Promise<void>;

    salaries: SalaryRecord[];
    salariesLoading: boolean;

    refreshSalaries: () => Promise<void>;

    addSalary: (
      salary: CreateSalaryInput,
    ) => Promise<SalaryRecord>;
    updateSalary: (
  id: string,
  salary: UpdateSalaryInput,
) => Promise<SalaryRecord>;

    deleteSalary: (
      id: string,
    ) => Promise<void>;
  cashierPermissions: { [key: string]: boolean };
  updateCashierPermissions: (perms: { [key: string]: boolean }) => Promise<void>;

  expensesLoading: boolean;

    refreshExpenses: () => Promise<void>;

    addExpense: (
      expense: CreateExpenseInput,
    ) => Promise<Expense>;

    updateExpense: (
      id: string,
      expense: UpdateExpenseInput,
    ) => Promise<Expense>;

    deleteExpense: (
      id: string,
    ) => Promise<void>;

  settingsLoading: boolean;

refreshSettings: () => Promise<void>;

updateSettings: (
  newSettings: StoreSettings,
) => Promise<StoreSettings>;

changeAdminPassword: (input: {
  currentPassword: string;
  newPassword: string;
}) => Promise<void>;

changeAdminEmail: (
  newEmail: string,
) => Promise<void>;

updateEmployeePermissions: (
  employeeId: string,
  permissions: string[],
) => Promise<Employee>;

  authLoading: boolean;

  loginWithCredentials: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    message?: string;
  }>;

  logout: () => Promise<void>;
  requestPasswordReset: (
    email: string
  ) => Promise<{
    success: boolean;
    message: string;
  }>;
  getProductPrice: (product: Product) => number;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  clearNotifications: () => void;

  // Unified Inventory
  inventoryItems: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  inventoryLoading: boolean;

  refreshInventory: () => Promise<void>;

  recordStockAdjustment: (params: {
    productId: string;
    movementType: StockMovementType;
    quantity: number;
    reason?: string;
    batchNumber?: string;
    expiryDate?: string;
  }) => Promise<void>;

}
const requestPasswordReset = async (email:string):Promise<{success:boolean;message:string}> => {
 try {await api('/auth/reset','POST',{email:email.trim().toLowerCase()});return {success:true,message:'If the email is registered, a password reset link will be sent.'};}
 catch(e){return {success:false,message:e instanceof Error?e.message:'Unable to request password reset.'};}
};
// Migrate legacy branding without resetting other restaurant settings.
const migrateRestaurantSettings = (
  stored: Partial<StoreSettings> | null,
): StoreSettings => {
  const migrated: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...stored,
  };

  const oldRestaurantNames = [
    'Kaanthaaram TEA',
    'காந்தாரம் TEA',
    'à®•à®¾à®¨à¯à®¤à®¾à®°à®®à¯ TEA',
    'Amma Family Resturant',
    'Amma Family Restaurant',
    "Amma's Family Restaurant",
    'Amma’s Family Restaurant',
  ];

  if (!migrated.storeName || oldRestaurantNames.includes(migrated.storeName)) {
    migrated.storeName = DEFAULT_SETTINGS.storeName;
  }

  if (!migrated.receiptHeaderTitle || oldRestaurantNames.includes(migrated.receiptHeaderTitle)) {
    migrated.receiptHeaderTitle = DEFAULT_SETTINGS.receiptHeaderTitle;
  }

  if (!migrated.logo || migrated.logo.includes('photo-1576092768241-dec231879fc3')) {
    migrated.logo = DEFAULT_SETTINGS.logo;
  }

  if (migrated.banner?.includes('photo-1597481499750-3e6b22637e12')) {
    migrated.banner = DEFAULT_SETTINGS.banner;
  }

  if (migrated.address === '123, Tea Garden Road, Mulannar, Sri Lanka') {
    migrated.address = DEFAULT_SETTINGS.address;
  }

  if (migrated.phone === '+94 9876543210') {
    migrated.phone = DEFAULT_SETTINGS.phone;
  }

  if (migrated.email === 'info@ammafamilyresturant.com') {
    migrated.email = DEFAULT_SETTINGS.email;
  }

  if (!migrated.receiptHeaderTagline || migrated.receiptHeaderTagline === 'Pure Spiced Cardamom Chai') {
    migrated.receiptHeaderTagline = DEFAULT_SETTINGS.receiptHeaderTagline;
  }

  if (!migrated.receiptFooter || migrated.receiptFooter === 'Thank You! Visit Again') {
    migrated.receiptFooter = DEFAULT_SETTINGS.receiptFooter;
  }

  return migrated;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const getStored = <T,>(key:string,fallback:T):T => readLocal(key,fallback);
  const [cloudBusy,setCloudBusy]=useState(false);
  const [cloudBlocked,setCloudBlocked]=useState('');
  const [offlineInfo,setOfflineInfo]=useState(deviceInfo);
  const syncLock=React.useRef(false);
  const mutationLock=React.useRef(false);
  useEffect(()=>{
    const update=()=>setOfflineInfo(deviceInfo());
    const offline=()=>{setNetworkDown(true);update()};
    window.addEventListener('pirem-offline-change',update);
    window.addEventListener('storage',update);
    window.addEventListener('online',update);
    window.addEventListener('offline',offline);
    return()=>{window.removeEventListener('pirem-offline-change',update);window.removeEventListener('storage',update);window.removeEventListener('online',update);window.removeEventListener('offline',offline)};
  },[]);
  // State
  const [currentUser, setCurrentUser] =
    useState<Employee | null>(null);

  const [authLoading, setAuthLoading] =
    useState<boolean>(true);
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    const user = getStored<Employee | null>('user', null);
    return user?.role === 'Admin' ? 'dashboard' : 'pos';
  });
  
  const [
  settingsLoading,
  setSettingsLoading,
] = useState<boolean>(false);


  const [products, setProducts] = useState<Product[]>([]);
  const [stockBatches, setStockBatches] = useState<StockBatch[]>(() =>
    readLocal<StockBatch[]>('stock_batches', INITIAL_STOCK_BATCHES)
  );
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() =>
    readLocal<StockMovement[]>('stock_movements', INITIAL_STOCK_MOVEMENTS)
  );
  const [inventoryLoading, setInventoryLoading] = useState<boolean>(false);

  const inventoryItems: InventoryItem[] = React.useMemo(
    () =>
      products
        .filter((p) => !p.linkedStockProductId)
        .map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          stock: p.stock,
          reservedStock: p.reservedStock || 0,
          lowStockAlert: p.lowStockAlert,
          unit: p.unit,
          sku: p.sku,
          price: p.purchasePrice,
          status: p.status,
          expiryDate: p.expiryDate,
          supplier: p.supplier,
          createdAt: p.createdAt || new Date().toISOString(),
          updatedAt: p.updatedAt || new Date().toISOString(),
        })),
    [products]
  );
  const inventoryMovements = stockMovements;

  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [shops, setShops] = useState<Shop[]>(() => shopService.getAll());
  const [selectedShopForDetails, setSelectedShopForDetails] = useState<Shop | null>(null);
  const [wholesaleOrders, setWholesaleOrders] = useState<WholesaleOrder[]>(() =>
    wholesaleService.getAll()
  );
  const [shopPayments, setShopPayments] = useState<ShopPayment[]>(() =>
    shopPaymentService.getAll()
  );
  const [purchases, setPurchases] = useState<SupplierPurchase[]>(() =>
    purchaseService.getAll()
  );
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>(() =>
    supplierPaymentService.getAll()
  );
  const [wastageRecords, setWastageRecords] = useState<StockWastage[]>(() =>
    wastageService.getAll()
  );
  const [suppliers, setSuppliers] =
    useState<Supplier[]>([]);

  const [
    suppliersLoading,
    setSuppliersLoading
  ] = useState<boolean>(false);

  const [employees, setEmployees] =
  useState<Employee[]>([]);

const [employeesLoading, setEmployeesLoading] =
  useState<boolean>(false);
  const [expenses, setExpenses] =
      useState<Expense[]>([]);

    const [
      expensesLoading,
      setExpensesLoading,
    ] = useState<boolean>(false);
  const [salaries, setSalaries] =
  useState<SalaryRecord[]>([]);

const [
  salariesLoading,
  setSalariesLoading,
] = useState<boolean>(false);
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const stored = getStored<StoreSettings | null>('store_settings', null);
    return migrateRestaurantSettings(stored);
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => getStored('notifications', INITIAL_NOTIFICATIONS));
  const [cashierPermissions, setCashierPermissions] = useState<{ [key: string]: boolean }>(() => {
    return {
      pos: true,
      discounts: false,
      holdBills: true,
      products: true,
      categories: true,
      customers: true,
      shops: false,
      wholesaleOrders: false,
      shopPayments: false,
      inventory: false,
      wastage: false,
      purchases: false,
      supplierPayments: false,
      receipts: true,
      reports: false,
      suppliers: false,
      expenses: false
    };
  });

  // Cart & POS
  const [posSaleType, setPosSaleType] = useState<'Retail' | 'Wholesale'>('Retail');
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartOrderType, setCartOrderType] = useState<OrderType>('Retail Sale');
  const [cartDiscount, setCartDiscount] = useState<number>(0.00);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Modals
  const [activeReceiptOrder, setActiveReceiptOrder] = useState<Order | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => getStored('held_orders', []));

  const refreshCategories = async (): Promise<void> => {
    try {
      const loadedCategories =
        await categoryService.getAll();

      setCategories(loadedCategories);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to load categories.';

      console.error(
        'Category loading error:',
        message
      );

      throw new Error(message);
    }
  };

  useEffect(() => {
    if (currentUser) {
      void refreshCategories().catch(
        (error) => {
          console.error(error);
        }
      );
    } else {
      setCategories([]);
    }
  }, [currentUser?.id]);


  const refreshProducts =
    async (): Promise<void> => {
      try {
        const loadedProducts =
          await productService.getAll();

        setProducts(loadedProducts);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load products.';

        console.error(
          'Product loading error:',
          message
        );

        throw new Error(message);
      }
    };
  useEffect(() => {
    if (currentUser) {
      void refreshProducts().catch(
        (error) => {
          console.error(error);
        }
      );
    } else {
      setProducts([]);
    }
  }, [currentUser?.id]);

  const refreshCustomers =
    async (): Promise<void> => {
      try {
        const loadedCustomers =
          await customerService.getAll();

        setCustomers(loadedCustomers);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load Customers.';

        console.error(
          'Customer loading error:',
          message
        );

        throw new Error(message);
      }
    };
  useEffect(() => {
    if (currentUser) {
      void refreshCustomers().catch(
        (error) => {
          console.error(error);
        }
      );
    } else {
      setCustomers([]);
    }
  }, [currentUser?.id]);

  const refreshEmployees =
  async (): Promise<void> => {
    setEmployeesLoading(true);

    try {
      const loadedEmployees =
        await employeeService.getAll();

      setEmployees(loadedEmployees);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to load staff members.';

      console.error(
        'Employee loading error:',
        message,
      );

      throw new Error(message);
    } finally {
      setEmployeesLoading(false);
    }
  };

useEffect(() => {
  void refreshEmployees().catch((error) => {
    console.error(error);
  });
}, [currentUser?.id, currentUser?.role]);
  const restoreData = () => {
    setProducts(readLocal('products',INITIAL_PRODUCTS));
    setCategories(readLocal('categories',[] as Category[]));
    setOrders(readLocal('orders',INITIAL_ORDERS));
    setCustomers(readLocal('customers',INITIAL_CUSTOMERS));
    setShops(shopService.getAll());
    setWholesaleOrders(wholesaleService.getAll());
    setShopPayments(shopPaymentService.getAll());
    setPurchases(purchaseService.getAll());
    setSupplierPayments(supplierPaymentService.getAll());
    setWastageRecords(wastageService.getAll());
    setStockBatches(inventoryService.getBatches());setStockMovements(inventoryService.getMovements());
    setSuppliers(readLocal('suppliers',INITIAL_SUPPLIERS));
    setEmployees(readLocal('employees',INITIAL_EMPLOYEES));
    setExpenses(readLocal('expenses',INITIAL_EXPENSES));
    setSalaries(readLocal('salaries',INITIAL_SALARIES));
    setSettings(migrateRestaurantSettings(readLocal('store_settings',DEFAULT_SETTINGS)));
    setNotifications(readLocal('notifications',INITIAL_NOTIFICATIONS));
    setHeldOrders(readLocal('held_orders',[] as HeldOrder[]));
    setCashierPermissions(readLocal('cashier_permissions',{}));
  };
  const hydrate=(state:CloudState)=>{
    const pending=readDevice();
    if(pending?.queue.length){
      if(pending.actor!==actorId(state.user))throw new Error('Pending bills belong to another staff login. Use the original account to sync.');
      cacheSession(state);
      const projected=cachedSession(state.user);
      if(!projected)throw new Error('Pending bill storage could not be opened.');
      installCloudState(projected,false);restoreData();setCurrentUser(state.user);setActiveView('pos');
    }else{
      installCloudState(state);restoreData();setCurrentUser(state.user);setNetworkDown(false);
      setActiveView(state.user.role==='Admin'?'dashboard':'pos');
    }
  };
  useEffect(() => {
    let active=true;
    (async()=>{
      try{const state=await api<CloudState>('/session');if(active)await withOfflineLock(async()=>hydrate(state));}
      catch(e){
        if(!active)return;
        // A denied/expired online session never unlocks a local copy.
        if(e instanceof CloudError&&(e.status===0||e.status>=500)){
          try{const state=cachedSession();if(state){installCloudState(state,false);restoreData();setCurrentUser(state.user);setActiveView('pos');setNetworkDown(true);return;}}catch{}
        }
        if(e instanceof CloudError&&(e.status===401||e.status===403)){try{invalidateOfflineLease()}catch{}}
        clearAppStorage();
      }finally{if(active)setAuthLoading(false)}
    })();
    return()=>{active=false};
  },[]);
  const syncPendingSales=async()=>{
    if(!currentUser||syncLock.current||mutationLock.current||isMutating()||!navigator.onLine)return;
    syncLock.current=true;
    try{
      await withOfflineLock(async()=>{
        if(isMutating())return;
        if(getQueue().length){
          const ok=await syncQueuedSales();
          if(ok){restoreData();setCurrentUser(getCloudUser());setCloudBlocked('');}
        }else if(deviceInfo().offline){
          const state=await api<CloudState>('/session');
          if(actorId(state.user)!==actorId(currentUser))throw new Error('Session changed. Reload and sign in again.');
          installCloudState(state);restoreData();setCurrentUser(state.user);setNetworkDown(false);
        }
      });
    }catch(e){
      if(e instanceof CloudError&&(e.status===0||e.status>=500))setNetworkDown(true);
      else setNetworkDown(true,e instanceof Error?e.message:'Sync unavailable. Reload to sign in again.');
    }finally{syncLock.current=false;setOfflineInfo(deviceInfo())}
  };
  useEffect(()=>{
    if(!currentUser)return;
    const sync=()=>{
      const info=deviceInfo();
      if(!navigator.onLine || !info.offline) return;
      if(info.issue?.startsWith('Sign-in or POS permission required:')) return;
      if(info.pending>0 || !info.issue) void syncPendingSales();
    };
    const timer=window.setInterval(sync,15000);
    window.addEventListener('online',sync);
    sync();
    return()=>{clearInterval(timer);window.removeEventListener('online',sync)};
  },[currentUser?.id]);
  const mutate = <Args extends unknown[],T>(action:string,fn:(...args:Args)=>T|Promise<T>) => async (...args:Args):Promise<T> => {
    // These screens already supply their own SweetAlert success and error dialogs.
    const ownAlert=/^(add|update|delete)(Category|Customer|Employee|Salary)$/.test(action)||action==='setEmployeeStatus'||action==='updateEmployeePermissions';
    if(!currentUser)throw new Error('Sign in before saving.');
    if(cloudBlocked)throw new Error(cloudBlocked);
    if(mutationLock.current||syncLock.current)throw new Error('A save or sync is in progress. Please wait.');
    mutationLock.current=true;setCloudBusy(true);
    try{
      return await withOfflineLock(async()=>{
        startMutation(action);
        try{
          const result=await fn(...args);await flushMutation();
          // The server may have rebased a pending sale against a newer stock snapshot.
          if(action==='processPayment'&&!deviceInfo().pending)restoreData();
          setOfflineInfo(deviceInfo());
          if(!ownAlert&&!/Notification|clearNotifications|resumeHeldOrder/.test(action))void mutationAlert(action,action==='processPayment'&&!!deviceInfo().pending);
          return result;
        }catch(e){
          rollbackMutation();restoreData();
          if(e instanceof CloudError&&[0,401,403,409,502,503].includes(e.status)){
            const msg=e.status===409?'Another device changed the database. Reload before entering this transaction again.':e.status===0||e.status>=500?'Save could not be confirmed. Reload and check sales history before retrying.':'Your session or permissions changed. Reload and sign in again.';
            setCloudBlocked(msg);
          }
          throw e;
        }finally{endMutation();}
      });
    }catch(e){if(!ownAlert)void mutationError(e);throw e;}
    finally{mutationLock.current=false;setCloudBusy(false);setOfflineInfo(deviceInfo());}
  };
  const handleSetPosSaleType = (saleType: 'Retail' | 'Wholesale') => {
    setPosSaleType(saleType);
    setCartOrderType(saleType === 'Wholesale' ? 'Wholesale Sale' : 'Retail Sale');
    setCart((prev) =>
      prev.map((item) => {
        const unit = item.sellingUnit || item.product.unit;
        const unitPrice = getUnitPrice(item.product, unit, saleType);
        return { ...item, price: unitPrice, fixedAmount: undefined };
      }),
    );
  };

  // Cart actions
  const addToCart = (
    product: Product,
    quantity = 1,
    sellingUnit?: SellingUnit,
  ) => {
    const unit: SellingUnit = sellingUnit || product.allowedSellingUnits?.[0] || product.unit;
    const factor = getUnitFactorToBase(product, unit);
    const unitPrice = getUnitPrice(product, unit, posSaleType);

    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.product.id === product.id && (item.sellingUnit || item.product.unit) === unit,
      );
      if (existingIndex > -1) {
        const updated = [...prev];
        const nextQty = Math.round((updated[existingIndex].quantity + quantity) * 1000) / 1000;
        updated[existingIndex] = {
          ...updated[existingIndex],
          fixedAmount: undefined,
          quantity: nextQty,
          baseQuantity: Math.round(nextQty * factor * 1000) / 1000,
          price: unitPrice,
        };
        return updated;
      }
      return [
        ...prev,
        {
          product,
          quantity,
          sellingUnit: unit,
          baseQuantity: Math.round(quantity * factor * 1000) / 1000,
          price: unitPrice,
        },
      ];
    });
  };

  const setCartAmount = (product: Product, amount: number) => {
    const current=products.find(p=>p.id===product.id);
    if(posSaleType!=='Retail'||!current||current.status!=='Active'||!supportsAmountPricing(current,'kg')||!(current.allowedSellingUnits||[current.unit]).includes('kg'))throw new Error('Amount billing is available for active retail kg products only.');
    const price=getUnitPrice(current,'kg','Retail');
    const quantity=amountWeight(amount,price);
    if(!validAmount(amount)||!Number.isFinite(price)||price<=0||!Number.isFinite(quantity)||quantity<=0)throw new Error('Enter a valid amount for at least 1 gram.');
    const canonical=current.linkedStockProductId||current.id;
    const other=cart.filter(i=>i.product.id!==current.id&&(i.product.linkedStockProductId||i.product.id)===canonical).reduce((sum,i)=>sum+(i.baseQuantity??i.quantity*getUnitFactorToBase(i.product,i.sellingUnit||i.product.unit)),0);
    if(quantity+other>getAvailableStock(current,products)+0.0000001)throw new Error('Not enough stock for '+current.name+'.');
    const line:OrderItem={product:current,quantity,sellingUnit:'kg',baseQuantity:quantity,price,fixedAmount:amount};
    setCart(prev=>[...prev.filter(i=>i.product.id!==current.id),line]);
  };

  const updateCartQuantity = (
    productId: string,
    quantity: number,
    sellingUnit?: SellingUnit,
  ) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        if (sellingUnit && (item.sellingUnit || item.product.unit) !== sellingUnit) return item;
        const unit = item.sellingUnit || item.product.unit;
        const factor = getUnitFactorToBase(item.product, unit);
        const roundedQty = Math.round(quantity * 1000) / 1000;
        return {
          ...item,
          fixedAmount: undefined,
          quantity: roundedQty,
          baseQuantity: Math.round(roundedQty * factor * 1000) / 1000,
        };
      }),
    );
  };

  const updateCartItemUnit = (productId: string, sellingUnit: SellingUnit) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const factor = getUnitFactorToBase(item.product, sellingUnit);
        const unitPrice = getUnitPrice(item.product, sellingUnit, posSaleType);
        return {
          ...item,
          fixedAmount: undefined,
          sellingUnit,
          baseQuantity: Math.round(item.quantity * factor * 1000) / 1000,
          price: unitPrice,
        };
      }),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setCartDiscount(0.00);
    setSelectedCustomer(null);
    setSelectedShop(null);
  };

  // Process payment, validate & deduct stock, and save order/wholesale records locally.
  const processPayment = async (
    paymentMethod: PaymentMethod,
    notes?: string,
    paidAmountInput?: number,
  ): Promise<void> => {
    if(deviceInfo().offline&&(posSaleType!=='Retail'||paymentMethod!=='Cash'||selectedCustomer))throw new Error('Offline mode supports walk-in retail cash bills only.');
    if(deviceInfo().offline&&!deviceInfo().leaseValid)throw new Error('Offline session expired. Reconnect and sign in.');
    if (cart.length === 0) {
      throw new Error('The cart is empty.');
    }
    if (posSaleType === 'Wholesale' && !selectedShop) {
      throw new Error('Please select a Registered Shop for wholesale sales.');
    }

    if (posSaleType === 'Wholesale' && cart.some(line => !/\beggs?\b/i.test(line.product.category + ' ' + line.product.name))) {
      throw new Error('Shop supply bills are for eggs only.');
    }
    if (cart.some(line => !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.price) || line.price <= 0 || (line.product.unit === 'Piece' && !Number.isInteger(line.quantity)))) {
      throw new Error('Enter a valid quantity and price for every item.');
    }
    // 1. Validate sufficient available stock before deducting
    const requestedByCanonical = new Map<string, { name: string; unit: SellingUnit; qty: number; available: number }>();
    for (const item of cart) {
      const unit = item.sellingUnit || item.product.unit;
      if(item.fixedAmount!==undefined){
        const current=products.find(p=>p.id===item.product.id);
        if(posSaleType!=='Retail'||!current||current.status!=='Active'||!supportsAmountPricing(current,unit)||!validAmount(item.fixedAmount)||item.price!==getUnitPrice(current,'kg','Retail')||item.quantity!==amountWeight(item.fixedAmount,item.price)||item.baseQuantity!==item.quantity)throw new Error('Amount or product price changed. Re-enter the requested amount.');
      }
      const baseQty = item.baseQuantity ?? item.quantity * getUnitFactorToBase(item.product, unit);
      const canonicalId = item.product.linkedStockProductId || item.product.id;
      const canonicalProd = products.find((p) => p.id === canonicalId) || item.product;
      const available = getAvailableStock(canonicalProd, products);
      const existing = requestedByCanonical.get(canonicalId);
      if (existing) {
        existing.qty = Math.round((existing.qty + baseQty) * 1000) / 1000;
      } else {
        requestedByCanonical.set(canonicalId, {
          name: canonicalProd.name,
          unit: canonicalProd.unit,
          qty: Math.round(baseQty * 1000) / 1000,
          available,
        });
      }
    }

    for (const [, info] of requestedByCanonical) {
      if (info.qty > info.available) {
        throw new Error(`Insufficient stock for ${info.name}. Available: ${info.available} ${info.unit}, Requested: ${info.qty} ${info.unit}.`);
      }
    }

    try {
      const subtotal = Math.round(
        cart.reduce((sum, item) => sum + saleLineAmount(item), 0) * 100,
      ) / 100;
      const discount = Math.round((Number(cartDiscount) || 0) * 100) / 100;
      const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
      const creditSale=posSaleType==='Wholesale'&&paymentMethod==='Credit';
      if(!Number.isFinite(total)||total<=0)throw new Error('Bill total must be greater than zero.');
      if(creditSale){
        if(paidAmountInput!==0)throw new Error('A credit invoice must have zero initial payment.');
      }else{
        if(paidAmountInput===undefined||!Number.isFinite(paidAmountInput)||paidAmountInput<=0||Math.abs(Math.round(paidAmountInput*100)/100-paidAmountInput)>1e-8)throw new Error('Enter a valid payment amount before saving.');
        if(paymentMethod==='Credit')throw new Error('Credit is available for wholesale shop invoices only.');
        if(posSaleType==='Retail'&&paidAmountInput<total)throw new Error('Retail bills must be paid in full.');
        if(paymentMethod!=='Cash'&&paidAmountInput>total)throw new Error('Only cash payments may exceed the bill total.');
      }
      const paidAmount=creditSale?0:Math.min(total,Math.round(paidAmountInput!*100)/100);
      const paymentStatus: Order['paymentStatus'] =
        paidAmount >= total ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Pending';
      const changeAmount =
        paidAmountInput !== undefined && paidAmountInput > total
          ? Math.round((paidAmountInput - total) * 100) / 100
          : 0;

      const savedOrder = await createOrder(
        {
          saleType: posSaleType,
          cashierName: currentUser?.name || 'Staff',
          customerId: posSaleType === 'Retail' ? selectedCustomer?.id : undefined,
          customerName:
            posSaleType === 'Wholesale'
              ? selectedShop!.shopName
              : selectedCustomer?.name ?? 'Walk-in Customer',
          customerPhone:
            posSaleType === 'Wholesale'
              ? selectedShop!.primaryPhone
              : selectedCustomer?.mobile ?? '',
          shopId: posSaleType === 'Wholesale' ? selectedShop!.id : undefined,
          shopName: posSaleType === 'Wholesale' ? selectedShop!.shopName : undefined,
          items: cart,
          discount,
          taxPercentage: 0,
          orderType: posSaleType === 'Wholesale' ? 'Wholesale Sale' : 'Retail Sale',
          paymentMethod,
          paymentStatus,
          paidAmount,
          changeAmount,
          notes,
        },
        products,
      );

      let receiptOrder = savedOrder;
      // 2. Deduct stock from unified inventory
      let latestProducts = products;
      let latestBatches = stockBatches;
      let latestMovements = stockMovements;
      const performer = currentUser?.name || 'Staff';

      for (const item of cart) {
        const unit = item.sellingUnit || item.product.unit;
        const baseQty = item.baseQuantity ?? item.quantity * getUnitFactorToBase(item.product, unit);
        const res = inventoryService.adjustStock({
          productId: item.product.id,
          deltaBaseQty: -baseQty,
          movementType: posSaleType === 'Wholesale' ? 'Wholesale Sale' : 'Retail Sale',
          referenceId: savedOrder.id,
          reason: `${posSaleType} POS Sale (${item.quantity} ${unit})`,
          performedBy: performer,
        });
        latestProducts = res.products;
        latestBatches = res.batches;
        latestMovements = res.movements;
      }

      setProducts(latestProducts);
      setStockBatches(latestBatches);
      setStockMovements(latestMovements);

      // 3. If Wholesale POS sale, also create WholesaleOrder & update Shop balances
      if (posSaleType === 'Wholesale' && selectedShop) {
        const dueDays =
          selectedShop.paymentTerms === '7 Days'
            ? 7
            : selectedShop.paymentTerms === '14 Days'
            ? 14
            : selectedShop.paymentTerms === '30 Days'
            ? 30
            : selectedShop.paymentTerms === 'Custom'
            ? selectedShop.customPaymentDays || 14
            : 0;
        const todayStr = new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'});
        const dueDateObj = new Date();
        dueDateObj.setDate(dueDateObj.getDate() + dueDays);
        const dueDateStr = dueDateObj.toLocaleDateString('en-CA', {timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'});
        const outstanding = Math.max(0, Math.round((total - paidAmount) * 100) / 100);

        const wsOrder = wholesaleService.create({
          posOrderId: savedOrder.id,
          shopId: selectedShop.id,
          shopName: selectedShop.shopName,
          ownerName: selectedShop.ownerName,
          shopPhone: selectedShop.primaryPhone,
          shopAddress: `${selectedShop.address}, ${selectedShop.city}`,
          orderDate: todayStr,
          dueDate: dueDateStr,
          expectedDeliveryDate: todayStr,
          items: cart.map((c, i) => {
            const unit = c.sellingUnit || c.product.unit;
            const baseQty = c.baseQuantity ?? c.quantity * getUnitFactorToBase(c.product, unit);
            return {
              id: `wsi-${Date.now()}-${i}`,
              productId: c.product.id,
              productName: c.product.name,
              sku: c.product.sku,
              quantity: c.quantity,
              sellingUnit: unit,
              baseQuantity: baseQty,
              baseUnit: c.product.unit,
              wholesaleUnitPrice: c.price,
              costPricePerBase: c.product.purchasePrice,
              lineTotal: Math.round(c.price * c.quantity * 100) / 100,
            };
          }),
          subtotal,
          discount,
          deliveryCharge: 0,
          grandTotal: total,
          paidAmount,
          outstandingAmount: outstanding,
          paymentStatus:
            outstanding <= 0 ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Unpaid',
          orderStatus: 'Delivered',
          deliveryStatus: 'Delivered',
          stockReserved: false,
          stockDeducted: true,
          createdBy: performer,
          notes: notes || `POS Wholesale Sale (${savedOrder.id})`,
        });

        setWholesaleOrders((prev) => [wsOrder, ...prev]);
        receiptOrder = {...savedOrder, id: wsOrder.invoiceNumber};

        if (paidAmount > 0) {
          const spay = shopPaymentService.create({
            shopId: selectedShop.id,
            shopName: selectedShop.shopName,
            allocations: [
              {
                wholesaleOrderId: wsOrder.id,
                invoiceNumber: wsOrder.invoiceNumber,
                allocatedAmount: paidAmount,
              },
            ],
            paymentDate: todayStr,
            paymentAmount: paidAmount,
            paymentMethod:
              paymentMethod === 'Card' ||
              paymentMethod === 'Bank Transfer' ||
              paymentMethod === 'Cheque'
                ? paymentMethod
                : 'Cash',
            receivedBy: performer,
            notes: `POS Wholesale payment (${wsOrder.invoiceNumber})`,
          });
          setShopPayments((prev) => [spay, ...prev]);
        }

        const updatedShop = shopService.update(selectedShop.id, {
          totalPurchases: Math.round((selectedShop.totalPurchases + total) * 100) / 100,
          totalPayments: Math.round((selectedShop.totalPayments + paidAmount) * 100) / 100,
          currentOutstandingBalance:
            Math.round((selectedShop.currentOutstandingBalance + outstanding) * 100) / 100,
        });
        setShops((prev) => prev.map((s) => (s.id === updatedShop.id ? updatedShop : s)));
      }

      // 4. Update Retail Customer stats if selected
      if (posSaleType === 'Retail' && selectedCustomer) {
        const updatedCust = {
          ...selectedCustomer,
          totalOrders: (selectedCustomer.totalOrders || 0) + 1,
          totalSpent: Math.round(((selectedCustomer.totalSpent || 0) + total) * 100) / 100,
          lastPurchaseDate: new Date().toISOString().slice(0, 10),
        };
        await customerService.update(selectedCustomer.id, updatedCust);
        setCustomers((prev) =>
          prev.map((c) => (c.id === selectedCustomer.id ? updatedCust : c)),
        );
      }

      setOrders((previous) => [savedOrder, ...previous]);
      await flushMutation();
      setActiveReceiptOrder(receiptOrder);
      setIsPaymentModalOpen(false);
      clearCart();
    } catch (error) {
      console.error('Payment/order save failed:', error);
      throw error;
    }
  };

  // Supabase Auth via backend; no local password or PIN fallback.
  const loginWithCredentials=async(email:string,password:string)=>{
    try{const state=await api<CloudState>('/auth/login','POST',{email:email.trim().toLowerCase(),password});await withOfflineLock(async()=>hydrate(state));setCloudBlocked('');if(deviceInfo().pending)void syncPendingSales();return {success:true};}
    catch(e){return {success:false,message:e instanceof Error?e.message:'Unable to sign in.'};}
  };
  const loginWithPin=(_pin:string,_employeeId?:string):boolean=>false;
  const logout=async()=>{
    if(cloudBusy||syncLock.current)return;
    if(deviceInfo().pending){void alertError('Sync all pending bills before signing out. Keep this browser data.');return;}
    try{await withOfflineLock(async()=>{if(deviceInfo().pending)throw new Error('Sync pending bills before signing out.');await api('/auth/logout','POST');clearOfflineSession();});}catch(e){void alertError(e instanceof Error?e.message:'Unable to sign out securely. Check the connection.');return;}
    clearAppStorage();setCurrentUser(null);restoreData();setActiveView('pos');setCloudBlocked('');clearCart();
  };

  const holdCurrentCart = (notes?: string) => {
    if (cart.length === 0) return;
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    const newHeldOrder: HeldOrder = {
      id: `HOLD-${Date.now()}`,
      customer: selectedCustomer,
      items: [...cart],
      discount: cartDiscount,
      orderType: cartOrderType,
      time: timeStr,
      date: dateStr,
      notes: notes || `Held Order #${heldOrders.length + 1}`
    };
    const next=[newHeldOrder,...heldOrders];writeLocal('held_orders',next);
    setHeldOrders(next);
    clearCart();
  };

  const resumeHeldOrder = (id: string) => {
    const found = heldOrders.find(h => h.id === id);
    if (!found) return;

    setCart(found.items);
    setSelectedCustomer(found.customer);
    setCartDiscount(found.discount);
    setCartOrderType(found.orderType);

    const next=heldOrders.filter(h=>h.id!==id);writeLocal('held_orders',next);setHeldOrders(next);
  };

  const deleteHeldOrder = (id: string) => {
    const next=heldOrders.filter(h=>h.id!==id);writeLocal('held_orders',next);setHeldOrders(next);
  };

  const getProductPrice = (product: Product): number => {
    return posSaleType === 'Wholesale'
      ? Number(product.wholesalePrice ?? product.price)
      : Number(product.price);
  };

  // CRUD Implementations
  const saveFarmProduct=async(id:string|null,input:ProductCreateInput)=>{
    if(id)await productService.update(id,input);else await productService.create({...input,stock:0});
    await refreshProducts();
  };
  const addProduct = async (
    product: Omit<Product, 'id'>
  ): Promise<void> => {
    const selectedCategory =
      categories.find(
        (category) =>
          category.name.toLowerCase() ===
          product.category.toLowerCase()
      );

    if (!selectedCategory) {
      throw new Error(
        'Please select a valid category.'
      );
    }

    const createdProduct =
      await productService.create({
        name: product.name,
        categoryId: selectedCategory.id,
        description:
          product.description || '',
        price: product.price,
        image: product.image
      });

    setProducts((previousProducts) => [
      createdProduct,
      ...previousProducts
    ]);
  };

  const updateProduct = async (
    id: string,
    updatedProduct: Partial<Product>
  ): Promise<void> => {
    const currentProduct =
      products.find(
        (product) => product.id === id
      );

    if (!currentProduct) {
      throw new Error(
        'The selected Product was not found.'
      );
    }

    let selectedCategoryId:
      | string
      | undefined;

    if (updatedProduct.category) {
      const selectedCategory =
        categories.find(
          (category) =>
            category.name.toLowerCase() ===
            updatedProduct.category!
              .toLowerCase()
        );

      if (!selectedCategory) {
        throw new Error(
          'Please select a valid category.'
        );
      }

      selectedCategoryId =
        selectedCategory.id;
    }

    const savedProduct =
      await productService.update(id, {
        name: updatedProduct.name,
        categoryId: selectedCategoryId,
        description:
          updatedProduct.description,
        price: updatedProduct.price,
        status: updatedProduct.status,
        image: updatedProduct.image
      });

    setProducts((previousProducts) =>
      previousProducts.map((product) =>
        product.id === id
          ? {
            ...product,
            ...savedProduct
          }
          : product
      )
    );
  };
  const deleteProduct = async (
    id: string
  ): Promise<void> => {
    if(currentUser?.role!=='Admin')throw new Error('Only an administrator can delete products.');
    const product=products.find(p=>p.id===id);
    if(!product)throw new Error('Product not found.');
    if(product.stock>0||Number(product.reservedStock||0)>0)throw new Error('Stock remains. Correct or transfer stock before deleting this product.');
    const historical=orders.some(o=>o.items.some(i=>i.product.id===id))||wholesaleOrders.some(o=>o.items.some(i=>i.productId===id))||purchases.some(o=>o.items.some(i=>i.productId===id))||stockMovements.some(m=>m.productId===id)||stockBatches.some(b=>b.productId===id)||wastageRecords.some(w=>w.productId===id)||products.some(x=>x.linkedStockProductId===id);
    if(historical){await updateProduct(id,{status:'Inactive'});return;}
    await productService.remove(id);

    setProducts((previousProducts) =>
      previousProducts.filter(
        (product) => product.id !== id
      )
    );
  };

  const addCategory = async (
    category: Omit<
      Category,
      'id' | 'productsCount'
    >
  ): Promise<void> => {
    const createdCategory =
      await categoryService.create({
        name: category.name,
        description: category.description,
        image: category.image
      });

    setCategories((previousCategories) =>
      [
        ...previousCategories,
        createdCategory
      ].sort((firstCategory, secondCategory) =>
        firstCategory.name.localeCompare(
          secondCategory.name
        )
      )
    );
  };
  const updateCategory = async (
    id: string,
    updatedCategory: Partial<Category>
  ): Promise<void> => {
    const existingCategory =
      categories.find(
        (category) => category.id === id
      );

    if (!existingCategory) {
      throw new Error(
        'The selected category was not found.'
      );
    }

    const savedCategory =
      await categoryService.update(id, {
        name: updatedCategory.name,
        description:
          updatedCategory.description,
        image: updatedCategory.image
      });

    setCategories((previousCategories) =>
      previousCategories.map((category) =>
        category.id === id
          ? {
            ...category,
            ...savedCategory
          }
          : category
      )
    );

    // Update the category name inside existing
    // local frontend products.

    if (
      updatedCategory.name &&
      existingCategory.name !==
      updatedCategory.name
    ) {
      const updated=readLocal<Product[]>('products',INITIAL_PRODUCTS).map(product=>product.categoryId===id?{...product,category:updatedCategory.name!}:product);
      writeLocal('products',updated);setProducts(updated);
    }
  };
const deleteCategory = async (
  id: string
): Promise<void> => {
  try {
    if(products.some(p=>p.categoryId===id))throw new Error('Move products to another category before deleting it.');
    await categoryService.remove(id);

    setCategories((previousCategories) =>
      previousCategories.filter(
        (category) => category.id !== id
      )
    );

    // Reload remaining products without clearing all products.
    await refreshProducts();
  } catch (error) {
    console.error(
      'Unable to delete category:',
      error
    );

    throw new Error(
      error instanceof Error
        ? error.message
        : 'Unable to delete category.'
    );
  }
};

  const addCustomer = async (
    customer: Omit<
      Customer,
      'id'
      | 'totalOrders'
      | 'totalSpent'
      | 'walletBalance'
      | 'createdAt'
      | 'updatedAt'
    >
  ): Promise<void> => {
    const createdCustomer =
      await customerService.create({
        name: customer.name,
        mobile: customer.mobile,
        email: customer.email,
        dob: customer.dob,
        gender: customer.gender,
        address: customer.address,
        photo: customer.photo,
        status: customer.status,
        notes: customer.notes
      });

    setCustomers((previousCustomers) => [
      createdCustomer,
      ...previousCustomers
    ]);

    setSelectedCustomer(createdCustomer);
  };


  const updateCustomer = async (
    id: string,
    updatedCustomer: Partial<Customer>
  ): Promise<void> => {
    const savedCustomer =
      await customerService.update(
        id,
        updatedCustomer
      );

    setCustomers((previousCustomers) =>
      previousCustomers.map(
        (customerItem) =>
          customerItem.id === id
            ? savedCustomer
            : customerItem
      )
    );

    setSelectedCustomer(
      (currentSelectedCustomer) =>
        currentSelectedCustomer?.id === id
          ? savedCustomer
          : currentSelectedCustomer
    );
  };


  const deleteCustomer = async (
    id: string
  ): Promise<'deleted'|'archived'> => {
    if(currentUser?.role!=='Admin')throw new Error('Only an administrator can delete customers.');
    const customer=customers.find(c=>c.id===id);
    if(!customer)throw new Error('Customer not found.');
    if(orders.some(o=>o.customerId===id||(!!customer.mobile&&o.customerPhone===customer.mobile))){
      await updateCustomer(id,{status:'Inactive'});
      setSelectedCustomer(prev=>prev?.id===id?null:prev);
      return 'archived';
    }
    await customerService.remove(id);

    setCustomers((previousCustomers) =>
      previousCustomers.filter(
        (customerItem) =>
          customerItem.id !== id
      )
    );

    setSelectedCustomer(
      (currentSelectedCustomer) =>
        currentSelectedCustomer?.id === id
          ? null
          : currentSelectedCustomer
    );
    return 'deleted';
  };

  const refreshOrders = async (): Promise<void> => {
    try {
      setOrdersLoading(true);
      setOrders(await getOrders(products));
    } catch (error) {
      console.error('Load orders error:', error);
      throw new Error(
        error instanceof Error ? error.message : 'Unable to load orders.'
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && products.length > 0) {
      void refreshOrders().catch(console.error);
    } else if (!currentUser) {
      setOrders([]);
    }
  }, [currentUser?.id, products.length]);

  const updateOrder = async (
    orderNumber: string,
    updates: UpdateOrderInput
  ): Promise<void> => {
    const savedOrder = await updateOrderLocally(orderNumber, updates, products);
    setOrders(previous => previous.map(order => order.id === orderNumber ? savedOrder : order));
    setActiveReceiptOrder(previous => previous?.id === orderNumber ? savedOrder : previous);
    // The transaction has committed. A failed refresh must not be reported as a failed save.
    const results = await Promise.allSettled([productService.getAll(), customerService.getAll()]);
    if (results[0].status === 'fulfilled') setProducts(results[0].value);
    if (results[1].status === 'fulfilled') {
      const refreshed = results[1].value;
      setCustomers(refreshed);
      setSelectedCustomer(previous => previous ? refreshed.find(c => c.id === previous.id) ?? null : null);
    }
    if (results.some(result => result.status === 'rejected')) {
      void alertError('Order saved. Stock/customer refresh failed; refresh the page before the next sale. Do not save the edit again.');
    }
  };

  const updateOrderStatus = async (
    id: string,
    status: OrderStatus
  ): Promise<void> => {
    await updateOrderStatusLocally(id, status);
    setOrders(previous => previous.map(order =>
      order.id === id ? { ...order, status } : order
    ));
  };

  const updateOrderPaymentStatus = async (
    id: string,
    status: OrderPaymentStatus
  ): Promise<void> => {
    await updateOrderPaymentStatusLocally(id, status);
    setOrders(previous => previous.map(order =>
      order.id === id ? { ...order, paymentStatus: status } : order
    ));
  };

  const deactivateOrder = async (id: string): Promise<void> => {
    await deactivateOrderLocally(id);
    setOrders(previous => previous.map(order =>
      order.id === id ? { ...order, status: 'Cancelled' } : order
    ));
    setActiveReceiptOrder(previous => previous?.id === id ? null : previous);
  };

  const restoreOrder = async (id: string): Promise<void> => {
    await restoreOrderLocally(id);
    setOrders(previous => previous.map(order =>
      order.id === id ? { ...order, status: 'Completed' } : order
    ));
  };

  const permanentlyDeleteOrder = async (id: string): Promise<void> => {
    await permanentlyDeleteOrderLocally(id);
    setOrders(previous => previous.filter(order => order.id !== id));
    setActiveReceiptOrder(previous => previous?.id === id ? null : previous);
  };

  const refreshSuppliers = async (): Promise<void> => {
    setSuppliersLoading(true);
    try {
      setSuppliers(readLocal<Supplier[]>('suppliers', INITIAL_SUPPLIERS));
    } finally {
      setSuppliersLoading(false);
    }
  };

  const addSupplier = async (
    supplier: CreateSupplierInput
  ): Promise<void> => {
    if (!supplier.companyName.trim()) {
      throw new Error('Company name is required.');
    }
    if (supplier.buyingPrice < 0) {
      throw new Error('Buying price cannot be negative.');
    }

    const now = new Date().toISOString();
    const openingBalance = supplier.openingOutstandingBalance ?? 0;
    const creditLimit = supplier.creditLimit ?? 0;
    if (!Number.isFinite(openingBalance) || openingBalance < 0 ||
        !Number.isFinite(creditLimit) || creditLimit < 0 ||
        !Number.isFinite(supplier.buyingPrice)) {
      throw new Error('Supplier balances, credit limit and buying price must be valid non-negative numbers.');
    }

    const createdSupplier: Supplier = {
      id: generateLocalId('sup'),
      supplierName: supplier.supplierName?.trim() || supplier.companyName.trim(),
      companyName: supplier.companyName.trim(),
      owner: supplier.owner.trim(),
      contactPerson: supplier.contactPerson?.trim() || supplier.owner.trim(),
      phone: supplier.phone.trim(),
      email: supplier.email.trim(),
      address: supplier.address.trim(),
      supplierType: supplier.supplierType ?? 'Other',
      products: supplier.products.trim(),
      quantitySupplied: supplier.quantitySupplied.trim(),
      buyingPrice: supplier.buyingPrice,
      paymentTerms: supplier.paymentTerms ?? '14 Days',
      creditLimit,
      openingOutstandingBalance: openingBalance,
      totalPurchases: 0,
      totalPayments: 0,
      currentOutstandingBalance: openingBalance,
      paymentType: supplier.paymentType,
      registrationDate: now.slice(0, 10),
      notes: supplier.notes?.trim() || '',
      status: supplier.status ?? 'Active',
      createdAt: now,
      updatedAt: now,
    };

    const nextSuppliers = [createdSupplier, ...readLocal<Supplier[]>('suppliers', INITIAL_SUPPLIERS)];
    writeLocal('suppliers', nextSuppliers);
    setSuppliers(nextSuppliers);
  };

  const updateSupplier = async (
    id: string,
    supplier: UpdateSupplierInput
  ): Promise<void> => {
    const currentSuppliers = readLocal<Supplier[]>('suppliers', INITIAL_SUPPLIERS);
    const current = currentSuppliers.find(s => s.id === id);
    if (!current) throw new Error('Supplier not found.');

    const companyName = supplier.companyName?.trim() ?? current.companyName;
    if (!companyName) throw new Error('Company name is required.');

    const buyingPrice = supplier.buyingPrice ?? current.buyingPrice;
    const creditLimit = supplier.creditLimit ?? current.creditLimit ?? 0;
    const previousOpening = current.openingOutstandingBalance ?? 0;
    const openingBalance = supplier.openingOutstandingBalance ?? previousOpening;
    if ([buyingPrice, creditLimit, openingBalance].some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error('Supplier balances, credit limit and buying price must be valid non-negative numbers.');
    }

    const updated: Supplier = {
      ...current,
      supplierName: supplier.supplierName?.trim() || current.supplierName || companyName,
      companyName,
      owner: supplier.owner?.trim() ?? current.owner,
      contactPerson: supplier.contactPerson?.trim() ?? current.contactPerson,
      phone: supplier.phone?.trim() ?? current.phone,
      email: supplier.email?.trim() ?? current.email,
      address: supplier.address?.trim() ?? current.address,
      products: supplier.products?.trim() ?? current.products,
      quantitySupplied: supplier.quantitySupplied?.trim() ?? current.quantitySupplied,
      supplierType: supplier.supplierType ?? current.supplierType,
      buyingPrice,
      paymentTerms: supplier.paymentTerms ?? current.paymentTerms,
      creditLimit,
      openingOutstandingBalance: openingBalance,
      currentOutstandingBalance: Math.round(((current.currentOutstandingBalance ?? previousOpening) + openingBalance - previousOpening) * 100) / 100,
      paymentType: supplier.paymentType ?? current.paymentType,
      notes: supplier.notes?.trim() ?? current.notes,
      status: supplier.status ?? current.status,
      updatedAt: new Date().toISOString(),
    };
    const nextSuppliers = currentSuppliers.map(s => s.id === id ? updated : s);
    writeLocal('suppliers', nextSuppliers);
    setSuppliers(nextSuppliers);
  };

  const deleteSupplier = async (id: string): Promise<void> => {
    if(currentUser?.role!=='Admin')throw new Error('Only an administrator can delete suppliers.');
    const supplier=suppliers.find(s=>s.id===id);
    if(!supplier)throw new Error('Supplier not found.');
    if(purchases.some(p=>p.supplierId===id)||supplierPayments.some(p=>p.supplierId===id)||stockBatches.some(b=>b.supplierId===id)||products.some(p=>p.preferredSupplierId===id||p.supplier===id)||Number(supplier.currentOutstandingBalance||0)!==0){
      await updateSupplier(id,{status:'Inactive'});return;
    }
    const nextSuppliers = readLocal<Supplier[]>('suppliers', INITIAL_SUPPLIERS)
      .filter(supplier => supplier.id !== id);
    writeLocal('suppliers', nextSuppliers);
    setSuppliers(nextSuppliers);
  };
  useEffect(() => {
    if (currentUser) {
      void refreshSuppliers().catch(error => {
        console.error(error);
      });
    } else {
      setSuppliers([]);
    }
  }, [currentUser?.id]);

  const addEmployee = async (
  employee: CreateEmployeeInput,
): Promise<CreateEmployeeResult> => {
  const result =
    await employeeService.create(employee);

  setEmployees((previous) => [
    result.employee,
    ...previous,
  ]);

  return result;
};

  const updateEmployee = async (
  id: string,
  employee: UpdateEmployeeInput,
): Promise<UpdateEmployeeResult> => {
  const result = await employeeService.update(
    id,
    employee,
  );

  setEmployees((previousEmployees) =>
    previousEmployees.map((currentEmployee) =>
      currentEmployee.id === id
        ? result.employee
        : currentEmployee,
    ),
  );

  setCurrentUser((currentEmployee) =>
    currentEmployee?.id === id
      ? result.employee
      : currentEmployee,
  );

  return result;
};

const deleteEmployee = async (id: string): Promise<void> => {
  if (!currentUser || currentUser.role !== 'Admin') throw new Error('Only an administrator can delete staff.');
  if (id === currentUser.id) throw new Error('You cannot delete your own account.');
  if (salaries.some(record => record.employeeId === id)) {
    throw new Error('This employee has salary history. Deactivate the account instead to preserve payroll records.');
  }
  await employeeService.delete(id, currentUser.id);
  setEmployees(previous => previous.filter(employee => employee.id !== id));
};

const setEmployeeStatus = async (
  id: string,
  status: Employee['status'],
): Promise<void> => {
  const result =
    await employeeService.setStatus(
      id,
      status,
    );

  setEmployees((previousEmployees) =>
    previousEmployees.map((employee) =>
      employee.id === id
        ? result.employee
        : employee,
    ),
  );

  setCurrentUser((currentEmployee) =>
    currentEmployee?.id === id
      ? result.employee
      : currentEmployee,
  );
};

  const refreshSalaries =
  async (): Promise<void> => {
    setSalariesLoading(true);

    try {
      const loadedSalaries =
        await salaryService.getAll();

      setSalaries(loadedSalaries);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to load salary history.';

      console.error(
        'Salary loading error:',
        message,
      );

      throw new Error(message);
    } finally {
      setSalariesLoading(false);
    }
  };

const addSalary = async (
  salary: CreateSalaryInput,
): Promise<SalaryRecord> => {
  const createdSalary =
    await salaryService.create(salary);

  setSalaries((previous) => [
    createdSalary,
    ...previous,
  ]);

  return createdSalary;
};

const updateSalary = async (
  id: string,
  salary: UpdateSalaryInput,
): Promise<SalaryRecord> => {
  const updatedSalary =
    await salaryService.update(id, salary);

  setSalaries((previousSalaries) =>
    previousSalaries.map((currentSalary) =>
      currentSalary.id === id
        ? updatedSalary
        : currentSalary,
    ),
  );

  return updatedSalary;
};

const deleteSalary = async (
  id: string,
): Promise<void> => {
  await salaryService.remove(id);

  setSalaries((previous) =>
    previous.filter(
      (salary) => salary.id !== id,
    ),
  );
};

useEffect(() => {
  if (
    currentUser &&
    currentUser.role === 'Admin'
  ) {
    void refreshSalaries().catch(
      (error) => {
        console.error(error);
      },
    );
  } else {
    setSalaries([]);
  }
}, [currentUser?.id, currentUser?.role]);

  const refreshExpenses =
  async (): Promise<void> => {
    setExpensesLoading(true);

    try {
      const loadedExpenses =
        await expenseService.getAll();

      setExpenses(loadedExpenses);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to load expenses.';

      console.error(
        'Expense loading error:',
        message,
      );

      throw new Error(message);
    } finally {
      setExpensesLoading(false);
    }
  };

const addExpense = async (
  expense: CreateExpenseInput,
): Promise<Expense> => {
  const createdExpense =
    await expenseService.create(expense);

  setExpenses((previousExpenses) => [
    createdExpense,
    ...previousExpenses,
  ]);

  return createdExpense;
};

const updateExpense = async (
  id: string,
  expense: UpdateExpenseInput,
): Promise<Expense> => {
  const updatedExpense =
    await expenseService.update(
      id,
      expense,
    );

  setExpenses((previousExpenses) =>
    previousExpenses.map(
      (currentExpense) =>
        currentExpense.id === id
          ? updatedExpense
          : currentExpense,
    ),
  );

  return updatedExpense;
};

const deleteExpense = async (
  id: string,
): Promise<void> => {
  await expenseService.remove(id);

  setExpenses((previousExpenses) =>
    previousExpenses.filter(
      (expense) => expense.id !== id,
    ),
  );
};

useEffect(() => {
  if (
    currentUser &&
    currentUser.role === 'Admin'
  ) {
    void refreshExpenses().catch(
      (error) => {
        console.error(error);
      },
    );
  } else {
    setExpenses([]);
  }
}, [currentUser?.id, currentUser?.role]);

  const refreshSettings =
  async (): Promise<void> => {
    setSettingsLoading(true);

    try {
      const loadedSettings =
        await settingsService.get();

      setSettings(migrateRestaurantSettings(loadedSettings));
    } catch (error) {
      console.error(
        'Settings loading error:',
        error,
      );

      throw error;
    } finally {
      setSettingsLoading(false);
    }
  };

const updateSettings = async (
  newSettings: StoreSettings,
): Promise<StoreSettings> => {
  const savedSettings =
    await settingsService.update(
      migrateRestaurantSettings(newSettings),
    );

  const migratedSettings = migrateRestaurantSettings(savedSettings);
  setSettings(migratedSettings);

  return migratedSettings;
};

const changeAdminPassword = async (
  input: {
    currentPassword: string;
    newPassword: string;
  },
): Promise<void> => {
  await authService.changePassword(input);
};

const changeAdminEmail = async (
  newEmail: string,
): Promise<void> => {
  await authService.changeEmail(newEmail);
};

const updateEmployeePermissions = async (
  employeeId: string,
  permissions: string[],
): Promise<Employee> => {
  const result =
    await employeeService.updatePermissions(
      employeeId,
      permissions,
    );

  setEmployees((previousEmployees) =>
    previousEmployees.map((employee) =>
      employee.id === employeeId
        ? result.employee
        : employee,
    ),
  );

  setCurrentUser((currentEmployee) =>
    currentEmployee?.id === employeeId
      ? result.employee
      : currentEmployee,
  );

  return result.employee;
};

useEffect(() => {
  if (currentUser) {
    void refreshSettings().catch(
      console.error,
    );
  }
}, [currentUser?.id]);

  const markNotificationAsRead = (id: string) => {
    const next=notifications.map(n=>n.id===id?{...n,read:true}:n);writeLocal('notifications',next);setNotifications(next);
  };

  const markAllNotificationsAsRead = () => {
    const next=notifications.map(n=>({...n,read:true}));writeLocal('notifications',next);setNotifications(next);
  };

  const clearNotifications = () => {
    writeLocal('notifications',[]);setNotifications([]);
  };

  const updateCashierPermissions = (perms: { [key: string]: boolean }) => {
    writeLocal('cashier_permissions',perms);setCashierPermissions(perms);
  };

  const resolvedCashierPermissions =
  React.useMemo(() => {
    if (!currentUser) {
      return cashierPermissions;
    }

    if (currentUser.role === 'Admin') {
      return cashierPermissions;
    }

    const modules = [
      'pos',
      'discounts',
      'holdBills',
      'orders',
      'customers',
      'shops',
      'wholesaleOrders',
      'shopPayments',
      'products',
      'categories',
      'inventory',
      'wastage',
      'suppliers',
      'purchases',
      'supplierPayments',
      'expenses',
      'receipts',
      'reports',
    ];

    const permissionMap: {
      [key: string]: boolean;
    } = {};

    const assignedPermissions =
      Array.isArray(
        currentUser.permissions,
      )
        ? currentUser.permissions
        : [];

    modules.forEach((module) => {
      permissionMap[module] =
        assignedPermissions.includes(
          module,
        );
    });

    return permissionMap;
  }, [
    currentUser,
    cashierPermissions,
  ]);

  const refreshInventory = async (): Promise<void> => {
    try {
      setInventoryLoading(true);
      setStockBatches(inventoryService.getBatches());
      setStockMovements(inventoryService.getMovements());
      await refreshProducts();
    } finally {
      setInventoryLoading(false);
    }
  };

  const recordStockAdjustment = async (params: {
    productId: string;
    movementType: StockMovementType;
    quantity: number;
    reason?: string;
    batchNumber?: string;
    expiryDate?: string;
  }): Promise<void> => {
    const delta =
      params.movementType === 'Supplier Purchase' || params.movementType === 'Customer Return'
        ? Math.abs(params.quantity)
        : params.movementType === 'Stock Adjustment'
        ? params.quantity
        : -Math.abs(params.quantity);

    const res = inventoryService.adjustStock({
      productId: params.productId,
      deltaBaseQty: delta,
      movementType: params.movementType,
      reason: params.reason,
      batchNumber: params.batchNumber,
      expiryDate: params.expiryDate,
      performedBy: currentUser?.name || 'Staff',
    });
    setProducts(res.products);
    setStockBatches(res.batches);
    setStockMovements(res.movements);
  };

  // =========================================================
  // REGISTERED SHOPS
  // =========================================================
  const addShop = async (
    shop: Omit<Shop, 'id' | 'createdAt' | 'currentOutstandingBalance' | 'totalPurchases' | 'totalPayments'>,
  ): Promise<Shop> => {
    const created = shopService.create(shop);
    setShops((prev) => [created, ...prev]);
    return created;
  };

  const removeFarmShop=async(id:string):Promise<'deleted'|'archived'>=>{
    if(currentUser?.role!=='Admin')throw new Error('Only administrators can delete shops.');
    const shop=shopService.getAll().find(s=>s.id===id);if(!shop)throw new Error('Shop not found.');
    const hasHistory=wholesaleService.getAll().some(o=>o.shopId===id)||shopPaymentService.getAll().some(p=>p.shopId===id)||shop.totalPurchases!==0||shop.totalPayments!==0||shop.currentOutstandingBalance!==0;
    if(hasHistory){shopService.update(id,{status:'Inactive'});setShops(shopService.getAll());return 'archived';}
    shopService.saveAll(shopService.getAll().filter(s=>s.id!==id));setShops(shopService.getAll());return 'deleted';
  };
  const correctFarmBill=async(invoice:string,supply:boolean,patch:SaleCorrection|null,reason?:string)=>{
    if(currentUser?.role!=='Admin')throw new Error('Only administrators can correct completed invoices.');
    const result=changeCompletedSale(invoice,supply,patch,currentUser.name,reason);
    setOrders(result.orders);setProducts(result.products);setStockBatches(result.batches);setStockMovements(result.movements);setShops(result.shops);setWholesaleOrders(result.wholesales);setShopPayments(result.payments);setCustomers(result.customers);setActiveReceiptOrder(null);
    setSelectedShop(prev=>prev?result.shops.find(s=>s.id===prev.id)||null:null);
    setSelectedCustomer(prev=>prev?result.customers.find(c=>c.id===prev.id)||null:null);
  };
  const updateShop = async (id: string, patch: Partial<Shop>): Promise<Shop> => {
    const updated = shopService.update(id, patch);
    setShops((prev) => prev.map((s) => (s.id === id ? updated : s)));
    if (selectedShopForDetails?.id === id) {
      setSelectedShopForDetails(updated);
    }
    return updated;
  };

  // =========================================================
  // WHOLESALE ORDERS (Reserve on Confirm, Deduct on Deliver)
  // =========================================================
  const createWholesaleOrder = async (
    order: Omit<WholesaleOrder, 'id' | 'invoiceNumber' | 'createdAt'>,
  ): Promise<WholesaleOrder> => {
    const created = wholesaleService.create(order);
    setWholesaleOrders((prev) => [created, ...prev]);

    // Update shop totals if order is already confirmed/delivered
    const shop = shops.find((s) => s.id === created.shopId);
    if (shop && created.orderStatus !== 'Cancelled') {
      const updatedShop = shopService.update(shop.id, {
        totalPurchases: Math.round((shop.totalPurchases + created.grandTotal) * 100) / 100,
        totalPayments: Math.round((shop.totalPayments + created.paidAmount) * 100) / 100,
        currentOutstandingBalance:
          Math.round((shop.currentOutstandingBalance + created.outstandingAmount) * 100) / 100,
      });
      setShops((prev) => prev.map((s) => (s.id === updatedShop.id ? updatedShop : s)));
    }
    return created;
  };

  const updateWholesaleOrder = async (
    id: string,
    patch: Partial<WholesaleOrder>,
  ): Promise<WholesaleOrder> => {
    const updated = wholesaleService.update(id, patch);
    setWholesaleOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
    return updated;
  };

  const roundShopMoney = (v: number) => Math.round(v * 100) / 100;
  const hasShopPayment = (order: WholesaleOrder) =>
    order.paidAmount > 0 || shopPaymentService.getAll().some(p =>
      p.allocations.some(a => a.wholesaleOrderId === order.id));

  const applyShopLedger = (shop: Shop, purchasesDelta: number, paymentsDelta: number, outstandingDelta: number) => {
    const values = {
      totalPurchases: roundShopMoney(shop.totalPurchases + purchasesDelta),
      totalPayments: roundShopMoney(shop.totalPayments + paymentsDelta),
      currentOutstandingBalance: roundShopMoney(shop.currentOutstandingBalance + outstandingDelta),
    };
    if (Object.values(values).some(v => !Number.isFinite(v) || v < 0)) {
      throw new Error('Shop ledger does not match the transaction. Reconcile the account first.');
    }
    return values;
  };
  const saveShopLedger = (shop: Shop, patch: Partial<Shop>) => {
    const updated = shopService.update(shop.id, patch);
    setShops(prev => prev.map(s => s.id === updated.id ? updated : s));
    if (selectedShopForDetails?.id === updated.id) setSelectedShopForDetails(updated);
  };

  const editEggSale = async (id: string, patch: Partial<WholesaleOrder>): Promise<WholesaleOrder> => {
    const order = wholesaleService.getAll().find(o => o.id === id);
    if (!order || order.orderStatus === 'Cancelled') throw new Error('Sale is missing or cancelled.');
    const metadata = { notes: patch.notes?.trim() || undefined,
      expectedDeliveryDate: patch.expectedDeliveryDate || order.expectedDeliveryDate,
      dueDate: patch.dueDate || order.dueDate };
    if (metadata.dueDate < order.orderDate) throw new Error('Due date cannot precede sale date.');
    // A completed or paid invoice must keep its original stock and financial history.
    if (order.stockDeducted || order.orderStatus === 'Delivered' || hasShopPayment(order)) {
      return updateWholesaleOrder(id, metadata);
    }
    const shop = shops.find(s => s.id === order.shopId);
    if (!shop || patch.shopId !== undefined && patch.shopId !== order.shopId) throw new Error('Existing sale must remain with its original shop.');
    const lines = patch.items ?? order.items;
    const discount = Number(patch.discount ?? order.discount);
    const deliveryCharge = Number(patch.deliveryCharge ?? order.deliveryCharge);
    if (!lines.length || ![discount, deliveryCharge].every(v => Number.isFinite(v) && v >= 0)) throw new Error('Invalid items or charges.');
    const totals = (items: WholesaleOrder['items']) => {
      const result = new Map<string, number>();
      for (const item of items) {
        const prod = products.find(p => p.id === item.productId);
        if (!prod || !Number.isFinite(item.baseQuantity) || item.baseQuantity <= 0) throw new Error('Invalid stock item.');
        const canonicalId = prod.linkedStockProductId || prod.id;
        result.set(canonicalId, (result.get(canonicalId) ?? 0) + item.baseQuantity);
      }
      return result;
    };
    const normalized = lines.map(item => {
      const prod = products.find(p => p.id === item.productId);
      if (!prod || prod.status !== 'Active' || !/\beggs?\b/i.test(prod.category + ' ' + prod.name) ||
        !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
        !Number.isFinite(item.wholesaleUnitPrice) || item.wholesaleUnitPrice <= 0) throw new Error('Select valid egg quantities and prices.');
      const expected = item.quantity * getUnitFactorToBase(prod, item.sellingUnit);
      if (!Number.isFinite(expected) || expected <= 0 || Math.abs(expected - item.baseQuantity) > 0.001) throw new Error('Invalid unit conversion.');
      return { ...item, lineTotal: roundShopMoney(item.wholesaleUnitPrice * item.quantity) };
    });
    const previous = order.stockReserved ? totals(order.items) : new Map<string, number>();
    const needed = totals(normalized);
    const ids = new Set([...previous.keys(), ...needed.keys()]);
    const changes = [...ids].map(productId => ({
      productId, delta: (needed.get(productId) ?? 0) - (previous.get(productId) ?? 0),
    }));
    for (const c of changes) {
      const prod = products.find(p => p.id === c.productId);
      if (!prod || c.delta > getAvailableStock(prod, products) + 0.0001 ||
        (order.stockReserved && (previous.get(c.productId) ?? 0) > (prod.reservedStock ?? 0))) {
        throw new Error('Insufficient or inconsistent reserved egg stock.');
      }
    }
    const subtotal = roundShopMoney(normalized.reduce((sum, i) => sum + i.lineTotal, 0));
    if (discount > subtotal + deliveryCharge) throw new Error('Discount cannot exceed the invoice total.');
    const grandTotal = roundShopMoney(subtotal + deliveryCharge - discount);
    const delta = roundShopMoney(grandTotal - order.grandTotal);
    const ledger = applyShopLedger(shop, delta, 0, delta);
    if (order.stockReserved) {
      let next = products;
      for (const c of changes.filter(c => c.delta < 0)) next = inventoryService.releaseReservedStock(c.productId, -c.delta);
      for (const c of changes.filter(c => c.delta > 0)) next = inventoryService.reserveStock(c.productId, c.delta);
      setProducts(next);
    }
    const updated = await updateWholesaleOrder(id, { ...metadata, items: normalized, subtotal, discount,
      deliveryCharge, grandTotal, outstandingAmount: grandTotal, paidAmount: 0,
      paymentStatus: grandTotal === 0 ? 'Paid' : 'Unpaid' });
    saveShopLedger(shop, ledger);
    return updated;
  };

  const deleteEggSale = async (id: string): Promise<void> => {
    const order = wholesaleService.getAll().find(o => o.id === id);
    if (!order) throw new Error('Sale not found.');
    if (order.stockDeducted || order.orderStatus === 'Delivered') {
      throw new Error('Delivered sales cannot be deleted directly. A stock return and credit adjustment are required.');
    }
    if (hasShopPayment(order)) throw new Error('Remove or correct linked shop payments before deleting this sale.');
    if (order.orderStatus !== 'Cancelled') await cancelWholesaleOrder(id);
    else if (order.stockReserved) throw new Error('Cancelled sale still has reserved stock. Reconcile it before deletion.');
    const next = wholesaleService.getAll().filter(o => o.id !== id);
    wholesaleService.saveAll(next);
    setWholesaleOrders(next);
  };

  const confirmWholesaleOrder = async (id: string): Promise<void> => {
    const order = wholesaleOrders.find((o) => o.id === id);
    if (!order) throw new Error('Wholesale order not found.');
    if (order.stockReserved || order.stockDeducted) {
      await updateWholesaleOrder(id, { orderStatus: 'Confirmed' });
      return;
    }

    let nextProducts = products;
    for (const item of order.items) {
      nextProducts = inventoryService.reserveStock(item.productId, item.baseQuantity);
    }
    setProducts(nextProducts);
    await updateWholesaleOrder(id, {
      orderStatus: 'Confirmed',
      stockReserved: true,
    });
  };

  const deliverWholesaleOrder = async (id: string): Promise<void> => {
    const order = wholesaleOrders.find((o) => o.id === id);
    if (!order) throw new Error('Wholesale order not found.');
    if (order.stockDeducted) {
      await updateWholesaleOrder(id, {
        orderStatus: 'Delivered',
        deliveryStatus: 'Delivered',
      });
      return;
    }

    const performer = currentUser?.name || 'Staff';
    let latestProducts = products;
    let latestBatches = stockBatches;
    let latestMovements = stockMovements;

    for (const item of order.items) {
      if (order.stockReserved) {
        latestProducts = inventoryService.releaseReservedStock(item.productId, item.baseQuantity);
      }
      const res = inventoryService.adjustStock({
        productId: item.productId,
        deltaBaseQty: -item.baseQuantity,
        movementType: 'Wholesale Sale',
        referenceId: order.invoiceNumber,
        reason: `Wholesale delivery to ${order.shopName}`,
        performedBy: performer,
      });
      latestProducts = res.products;
      latestBatches = res.batches;
      latestMovements = res.movements;
    }

    setProducts(latestProducts);
    setStockBatches(latestBatches);
    setStockMovements(latestMovements);

    await updateWholesaleOrder(id, {
      orderStatus: 'Delivered',
      deliveryStatus: 'Delivered',
      stockReserved: false,
      stockDeducted: true,
    });
  };

  const updateWholesaleDeliveryStatus = async (
    id: string,
    status: WholesaleDeliveryStatus,
  ): Promise<void> => {
    if (status === 'Cancelled') {
      await cancelWholesaleOrder(id);
      return;
    }
    if (status === 'Delivered') {
      await deliverWholesaleOrder(id);
      return;
    }
    const orderStatus: WholesaleOrderStatus =
      status === 'Out for Delivery'
        ? 'Ready for Delivery'
        : 'Confirmed';
    await updateWholesaleOrder(id, { deliveryStatus: status, orderStatus });
  };

  const cancelWholesaleOrder = async (id: string): Promise<void> => {
    const order = wholesaleService.getAll().find(o => o.id === id);
    if (!order) throw new Error('Wholesale order not found.');
    if (order.orderStatus === 'Cancelled') return;
    if (order.orderStatus === 'Delivered' || order.stockDeducted) throw new Error('Delivered orders cannot be cancelled directly.');
    if (hasShopPayment(order)) throw new Error('Remove or correct linked shop payments before cancelling.');
    const shop = shops.find(s => s.id === order.shopId);
    if (!shop) throw new Error('Shop not found.');
    const ledger = applyShopLedger(shop, -order.grandTotal, 0, -order.outstandingAmount);
    if (order.stockReserved) {
      const grouped = new Map<string, number>();
      for (const item of order.items) {
        const product = products.find(p => p.id === item.productId);
        if (!product) throw new Error('Reserved egg product is missing.');
        const key = product.linkedStockProductId || product.id;
        grouped.set(key, (grouped.get(key) ?? 0) + item.baseQuantity);
      }
      for (const [key, qty] of grouped) {
        const product = products.find(p => p.id === key);
        if (!product || (product.reservedStock ?? 0) < qty) throw new Error('Reserved stock cannot be verified.');
      }
      let nextProducts = products;
      for (const [key, qty] of grouped) nextProducts = inventoryService.releaseReservedStock(key, qty);
      setProducts(nextProducts);
    }
    saveShopLedger(shop, ledger);
    await updateWholesaleOrder(id, { orderStatus: 'Cancelled', deliveryStatus: 'Cancelled', outstandingAmount: 0, stockReserved: false });
  };

  // =========================================================
  // SHOP PAYMENTS (Accounts Receivable)
  // =========================================================
  type ShopPaymentInput = Omit<ShopPayment, 'id' | 'receiptNumber' | 'createdAt'>;
  const prepareShopPaymentChange = (old: ShopPayment | undefined, next: ShopPaymentInput | undefined) => {
    if (old?.notes?.startsWith('POS Wholesale payment (')) throw new Error('POS-generated payments must be corrected through the original POS transaction.');
    const shopId = next?.shopId ?? old?.shopId;
    const shop = shops.find(s => s.id === shopId);
    if (!shop || (old && next && old.shopId !== next.shopId)) throw new Error('Invalid shop.');
    const rows = wholesaleService.getAll();
    const collect = (payment?: ShopPaymentInput) => {
      const amounts = new Map<string, number>();
      for (const a of payment?.allocations ?? []) {
        const order = rows.find(o => o.id === a.wholesaleOrderId && o.shopId === shopId && o.orderStatus !== 'Cancelled');
        if (!order || !Number.isFinite(a.allocatedAmount) || a.allocatedAmount <= 0) throw new Error('Invalid or missing invoice.');
        amounts.set(order.id, roundShopMoney((amounts.get(order.id) ?? 0) + a.allocatedAmount));
      }
      const sum = roundShopMoney([...amounts.values()].reduce((a,b) => a+b, 0));
      if (payment && (!Number.isFinite(payment.paymentAmount) || sum <= 0 || sum !== roundShopMoney(payment.paymentAmount))) {
        throw new Error('Payment must equal its invoice allocations.');
      }
      return amounts;
    };
    const before = collect(old);
    const after = collect(next);
    const nextOrders = rows.map(o => {
      if (!before.has(o.id) && !after.has(o.id)) return o;
      const original = before.get(o.id) ?? 0;
      const paid = roundShopMoney(o.paidAmount - original + (after.get(o.id) ?? 0));
      if (o.paidAmount < original - 0.005 || paid < 0 || paid > o.grandTotal + 0.005) throw new Error('Invalid payment balance for ' + o.invoiceNumber);
      const outstanding = Math.max(0, roundShopMoney(o.grandTotal - paid));
      return { ...o, paidAmount: paid, outstandingAmount: outstanding,
        paymentStatus: (outstanding <= 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid') as WholesaleOrder['paymentStatus'],
        updatedAt: new Date().toISOString() };
    });
    const delta = roundShopMoney((next?.paymentAmount ?? 0) - (old?.paymentAmount ?? 0));
    const ledger = applyShopLedger(shop, 0, delta, -delta);
    return { shop, ledger, nextOrders };
  };
  const persistShopPayment = (change: ReturnType<typeof prepareShopPaymentChange>) => {
    wholesaleService.saveAll(change.nextOrders);
    setWholesaleOrders(change.nextOrders);
    saveShopLedger(change.shop, change.ledger);
  };
  const recordShopPayment = async (payment: ShopPaymentInput): Promise<ShopPayment> => {
    const change = prepareShopPaymentChange(undefined, payment);
    const created = shopPaymentService.create(payment);
    persistShopPayment(change);
    setShopPayments(shopPaymentService.getAll());
    return created;
  };
  const editShopPayment = async (id: string, payment: ShopPaymentInput): Promise<ShopPayment> => {
    const old = shopPaymentService.getAll().find(p => p.id === id);
    if (!old) throw new Error('Payment not found.');
    const change = prepareShopPaymentChange(old, payment);
    const updated = shopPaymentService.update(id, { ...payment, receivedBy: old.receivedBy });
    persistShopPayment(change);
    setShopPayments(shopPaymentService.getAll());
    return updated;
  };
  const deleteShopPayment = async (id: string): Promise<void> => {
    const rows = shopPaymentService.getAll();
    const old = rows.find(p => p.id === id);
    if (!old) throw new Error('Payment not found.');
    const change = prepareShopPaymentChange(old, undefined);
    const next = rows.filter(p => p.id !== id);
    shopPaymentService.saveAll(next);
    persistShopPayment(change);
    setShopPayments(next);
  };

  // =========================================================
  // SUPPLIER PURCHASES
  // =========================================================
  const createPurchase = async (
    purchase: Omit<SupplierPurchase, 'id' | 'purchaseInvoiceNumber' | 'createdAt'>,
  ): Promise<SupplierPurchase> => {
    const created = purchaseService.create({
      ...purchase,
      items: purchase.items.map(i => ({
        ...i,
        receivedQuantity: purchase.purchaseStatus === 'Received' ? i.purchasedQuantity : 0,
        receivedBaseQuantity: purchase.purchaseStatus === 'Received' ? i.baseQuantity : 0,
      })),
    });
    setPurchases((prev) => [created, ...prev]);

    // If created directly as Received, receive stock into inventory
    if (created.purchaseStatus === 'Received') {
      const performer = currentUser?.name || 'Staff';
      let latestProducts = products;
      let latestBatches = stockBatches;
      let latestMovements = stockMovements;
      for (const item of created.items) {
        const factor = item.baseQuantity / item.purchasedQuantity;
        const costPerBase = item.purchasePrice / factor;
        const res = inventoryService.adjustStock({
          productId: item.productId,
          deltaBaseQty: item.baseQuantity,
          movementType: 'Supplier Purchase',
          referenceId: created.purchaseInvoiceNumber,
          reason: `Purchase from ${created.supplierName}`,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          supplierId: created.supplierId,
          supplierName: created.supplierName,
          purchaseId: created.id,
          newCostPerBaseUnit: costPerBase,
          performedBy: performer,
        });
        latestProducts = res.products;
        latestBatches = res.batches;
        latestMovements = res.movements;
      }
      setProducts(latestProducts);
      setStockBatches(latestBatches);
      setStockMovements(latestMovements);

      // Update supplier balance
      const sup = suppliers.find((s) => s.id === created.supplierId);
      if (sup) {
        const nextSuppliers = suppliers.map((s) =>
          s.id === sup.id
            ? {
                ...s,
                totalPurchases: Math.round((s.totalPurchases + created.grandTotal) * 100) / 100,
                totalPayments: Math.round((s.totalPayments + created.paidAmount) * 100) / 100,
                currentOutstandingBalance:
                  Math.round((s.currentOutstandingBalance + created.outstandingAmount) * 100) / 100,
              }
            : s,
        );
        writeLocal('suppliers', nextSuppliers);
        setSuppliers(nextSuppliers);
      }
    }
    return created;
  };

  const updatePurchase = async (
    id: string,
    patch: Partial<SupplierPurchase>,
  ): Promise<SupplierPurchase> => {
    const updated = purchaseService.update(id, patch);
    setPurchases((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  };

  const purchaseHasPayments = (purchase: SupplierPurchase) =>
    purchase.paidAmount > 0 || supplierPaymentService.getAll().some(payment =>
      payment.allocations.some(a => a.purchaseId === purchase.id));

  // Never modify previously posted quantities or accounting values through the edit form.
  const editPurchase = async (id: string, patch: Partial<SupplierPurchase>): Promise<SupplierPurchase> => {
    const purchase = purchaseService.getAll().find(p => p.id === id);
    if (!purchase) throw new Error('Purchase not found.');
    const metadata = {
      supplierInvoiceNumber: patch.supplierInvoiceNumber?.trim() || undefined,
      notes: patch.notes?.trim() || undefined,
      dueDate: patch.dueDate || purchase.dueDate,
    };
    if (purchase.purchaseStatus === 'Cancelled') throw new Error('Cancelled purchases cannot be edited.');
    const unreceived = (purchase.purchaseStatus === 'Draft' || purchase.purchaseStatus === 'Ordered') &&
      !purchase.items.some(i => i.receivedQuantity > 0 || i.receivedBaseQuantity > 0);
    if (!unreceived || purchaseHasPayments(purchase)) return updatePurchase(id, metadata);

    const supplier = suppliers.find(s => s.id === patch.supplierId);
    if (!supplier) throw new Error('Select a supplier.');
    const items = patch.items || purchase.items;
    const transport = Number(patch.transportCharge ?? purchase.transportCharge);
    const additional = Number(patch.additionalCharges ?? purchase.additionalCharges);
    if (!items.length || items.some(i => !Number.isFinite(i.purchasedQuantity) || i.purchasedQuantity <= 0 ||
      !Number.isFinite(i.baseQuantity) || i.baseQuantity <= 0 ||
      !Number.isFinite(i.purchasePrice) || i.purchasePrice < 0 || !products.some(p => p.id === i.productId))) {
      throw new Error('Add valid purchase items and quantities.');
    }
    if (![transport, additional].every(x => Number.isFinite(x) && x >= 0)) throw new Error('Charges must be non-negative.');
    const status = patch.purchaseStatus ?? purchase.purchaseStatus;
    if (status !== 'Draft' && status !== 'Ordered') throw new Error('Use Receive to post stock.');
    const normalized = items.map(i => ({ ...i, receivedQuantity: 0, receivedBaseQuantity: 0,
      lineTotal: Math.round(i.purchasedQuantity * i.purchasePrice * 100) / 100 }));
    const subtotal = Math.round(normalized.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
    const grandTotal = Math.round((subtotal + transport + additional) * 100) / 100;
    return updatePurchase(id, {
      ...metadata, supplierId: supplier.id, supplierName: supplier.companyName,
      purchaseDate: patch.purchaseDate || purchase.purchaseDate, purchaseStatus: status,
      paymentMethod: patch.paymentMethod ?? purchase.paymentMethod,
      items: normalized, transportCharge: transport, additionalCharges: additional, subtotal, grandTotal,
      paidAmount: 0, outstandingAmount: grandTotal, paymentStatus: 'Unpaid',
    });
  };

  const deletePurchase = async (id: string): Promise<void> => {
    const rows = purchaseService.getAll();
    const purchase = rows.find(p => p.id === id);
    if (!purchase) throw new Error('Purchase not found.');
    if (purchaseHasPayments(purchase)) throw new Error('Delete or correct linked supplier payments first.');
    const posted = purchase.purchaseStatus === 'Received' || purchase.purchaseStatus === 'Partially Received' ||
      purchase.items.some(i => i.receivedQuantity > 0 || i.receivedBaseQuantity > 0);
    if (posted) {
      const supplier = suppliers.find(s => s.id === purchase.supplierId);
      if (!supplier || supplier.totalPurchases < purchase.grandTotal - 0.005 ||
        supplier.currentOutstandingBalance < purchase.outstandingAmount - 0.005) {
        throw new Error('Supplier balances do not match this purchase. Deletion blocked.');
      }
      // This validates all affected batches before changing any inventory.
      const result = inventoryService.reverseUnusedPurchase(purchase, currentUser?.name || 'Staff');
      const nextSuppliers = suppliers.map(s => s.id === supplier.id ? {
        ...s,
        totalPurchases: Math.max(0, Math.round((s.totalPurchases - purchase.grandTotal) * 100) / 100),
        currentOutstandingBalance: Math.max(0, Math.round((s.currentOutstandingBalance - purchase.outstandingAmount) * 100) / 100),
      } : s);
      writeLocal('suppliers', nextSuppliers);
      setSuppliers(nextSuppliers);
      setProducts(result.products);
      setStockBatches(result.batches);
      setStockMovements(result.movements);
    }
    const next = rows.filter(p => p.id !== id);
    purchaseService.saveAll(next);
    setPurchases(next);
  };

  const receivePurchaseStock = async (
    purchaseId: string,
    receivedQuantities: Record<string, number>,
  ): Promise<void> => {
    const purchase = purchases.find((p) => p.id === purchaseId);
    if (!purchase) throw new Error('Purchase not found.');
    if (purchase.purchaseStatus === 'Received' || purchase.purchaseStatus === 'Cancelled') {
      throw new Error('This purchase cannot receive additional stock.');
    }

    const performer = currentUser?.name || 'Staff';
    let latestProducts = products;
    let latestBatches = stockBatches;
    let latestMovements = stockMovements;
    const wasDraftOrOrdered =
      purchase.purchaseStatus === 'Draft' || purchase.purchaseStatus === 'Ordered';

    const updatedItems = purchase.items.map((item) => {
      const addQty = Math.max(0, Number(receivedQuantities[item.id] ?? 0));
      const remainingToReceive = Math.max(0, item.purchasedQuantity - item.receivedQuantity);
      const actualAdd = Math.min(addQty, remainingToReceive);
      if (actualAdd <= 0) return item;

      const factor = item.baseQuantity / item.purchasedQuantity;
      const addBase = Math.round(actualAdd * factor * 1000) / 1000;
      const costPerBase = item.purchasePrice / factor;

      const res = inventoryService.adjustStock({
        productId: item.productId,
        deltaBaseQty: addBase,
        movementType: 'Supplier Purchase',
        referenceId: purchase.purchaseInvoiceNumber,
        reason: `Stock received from ${purchase.supplierName}`,
        batchNumber: item.batchNumber,
        expiryDate: item.expiryDate,
        supplierId: purchase.supplierId,
        supplierName: purchase.supplierName,
        purchaseId: purchase.id,
        newCostPerBaseUnit: costPerBase,
        performedBy: performer,
      });
      latestProducts = res.products;
      latestBatches = res.batches;
      latestMovements = res.movements;

      return {
        ...item,
        receivedQuantity: Math.round((item.receivedQuantity + actualAdd) * 1000) / 1000,
        receivedBaseQuantity: Math.round((item.receivedBaseQuantity + addBase) * 1000) / 1000,
      };
    });

    setProducts(latestProducts);
    setStockBatches(latestBatches);
    setStockMovements(latestMovements);

    const allReceived = updatedItems.every((i) => i.receivedQuantity >= i.purchasedQuantity);
    const anyReceived = updatedItems.some((i) => i.receivedQuantity > 0);
    const nextStatus: SupplierPurchase['purchaseStatus'] = allReceived
      ? 'Received'
      : anyReceived
      ? 'Partially Received'
      : purchase.purchaseStatus;

    await updatePurchase(purchaseId, {
      items: updatedItems,
      purchaseStatus: nextStatus,
      receivedDate: new Date().toISOString().slice(0, 10),
    });

    if (wasDraftOrOrdered && anyReceived) {
      const sup = suppliers.find((s) => s.id === purchase.supplierId);
      if (sup) {
        const nextSuppliers = suppliers.map((s) =>
          s.id === sup.id
            ? {
                ...s,
                totalPurchases: Math.round((s.totalPurchases + purchase.grandTotal) * 100) / 100,
                currentOutstandingBalance:
                  Math.round((s.currentOutstandingBalance + purchase.outstandingAmount) * 100) / 100,
              }
            : s,
        );
        writeLocal('suppliers', nextSuppliers);
        setSuppliers(nextSuppliers);
      }
    }
  };

  const cancelPurchase = async (id: string): Promise<void> => {
    const purchase = purchases.find((p) => p.id === id);
    if (!purchase) throw new Error('Purchase not found.');
    if (purchase.purchaseStatus === 'Received' || purchase.purchaseStatus === 'Partially Received' ||
      purchase.items.some(i => i.receivedQuantity > 0 || i.receivedBaseQuantity > 0)) {
      throw new Error('Purchases with received stock cannot be cancelled.');
    }
    if (purchaseHasPayments(purchase)) throw new Error('Remove linked payments before cancelling.');
    await updatePurchase(id, {
      purchaseStatus: 'Cancelled',
      outstandingAmount: 0,
    });
  };

  // =========================================================
  // SUPPLIER PAYMENTS (Accounts Payable)
  // =========================================================
  type SupplierPaymentInput = Omit<SupplierPayment, 'id' | 'voucherNumber' | 'createdAt'>;
  const money = (value: number) => Math.round(value * 100) / 100;

  // Build and validate the entire payment change before persisting anything.
  const preparePaymentChange = (previous: SupplierPayment | undefined, next: SupplierPaymentInput | undefined) => {
    const supplierId = next?.supplierId ?? previous?.supplierId;
    const supplier = suppliers.find(s => s.id === supplierId);
    if (!supplier) throw new Error('Supplier not found.');
    if (previous && next && previous.supplierId !== next.supplierId) throw new Error('Cannot change the supplier of an existing voucher.');
    const rows = purchaseService.getAll();
    const oldAlloc = new Map<string, number>();
    const newAlloc = new Map<string, number>();
    for (const a of previous?.allocations ?? []) {
      if (!Number.isFinite(a.allocatedAmount) || a.allocatedAmount <= 0) throw new Error('Existing voucher contains an invalid allocation.');
      const purchase = rows.find(p => p.id === a.purchaseId && p.supplierId === supplierId);
      if (!purchase || purchase.purchaseStatus === 'Cancelled') throw new Error('An original invoice is missing or cancelled.');
      oldAlloc.set(a.purchaseId, money((oldAlloc.get(a.purchaseId) ?? 0) + a.allocatedAmount));
    }
    for (const a of next?.allocations ?? []) {
      if (!Number.isFinite(a.allocatedAmount) || a.allocatedAmount <= 0 || newAlloc.has(a.purchaseId)) throw new Error('Invalid or duplicate payment allocation.');
      const purchase = rows.find(p => p.id === a.purchaseId && p.supplierId === supplierId);
      if (!purchase || purchase.purchaseStatus === 'Cancelled') throw new Error('Invalid purchase invoice.');
      if (purchase.purchaseStatus !== 'Received' && purchase.purchaseStatus !== 'Partially Received' &&
        money(a.allocatedAmount) > (oldAlloc.get(a.purchaseId) ?? 0)) throw new Error('Receive stock before making a payment for this purchase.');
      newAlloc.set(a.purchaseId, money(a.allocatedAmount));
    }
    const sum = [...newAlloc.values()].reduce((a, b) => money(a + b), 0);
    const priorSum = [...oldAlloc.values()].reduce((a, b) => money(a + b), 0);
    if (previous && priorSum !== money(previous.paymentAmount)) throw new Error('Original voucher allocations do not match its amount.');
    if (next && (!Number.isFinite(next.paymentAmount) || sum <= 0 || sum !== money(next.paymentAmount))) throw new Error('Payment amount must match the invoice allocations.');

    const nextPurchases = rows.map(p => {
      if (!oldAlloc.has(p.id) && !newAlloc.has(p.id)) return p;
      const original = oldAlloc.get(p.id) ?? 0;
      const newAmount = newAlloc.get(p.id) ?? 0;
      const paid = money(p.paidAmount - original + newAmount);
      if (p.paidAmount < original - 0.005 || paid < 0 || paid > p.grandTotal + 0.005) throw new Error('Invalid payment balance for ' + p.purchaseInvoiceNumber);
      const outstanding = Math.max(0, money(p.grandTotal - paid));
      return {
        ...p, paidAmount: paid, outstandingAmount: outstanding,
        paymentStatus: (outstanding === 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid') as SupplierPurchase['paymentStatus'],
        updatedAt: new Date().toISOString(),
      };
    });
    const delta = money((next?.paymentAmount ?? 0) - (previous?.paymentAmount ?? 0));
    const totalPayments = money(supplier.totalPayments + delta);
    const outstanding = money(supplier.currentOutstandingBalance - delta);
    if (totalPayments < 0 || outstanding < 0) throw new Error('Supplier ledger does not have sufficient balance for this change.');
    const nextSuppliers = suppliers.map(s => s.id === supplierId ? {
      ...s, totalPayments, currentOutstandingBalance: outstanding,
    } : s);
    return { nextPurchases, nextSuppliers };
  };

  const persistPaymentChange = (change: ReturnType<typeof preparePaymentChange>) => {
    purchaseService.saveAll(change.nextPurchases);
    writeLocal('suppliers', change.nextSuppliers);
    setPurchases(change.nextPurchases);
    setSuppliers(change.nextSuppliers);
  };

  const recordSupplierPayment = async (payment: SupplierPaymentInput): Promise<SupplierPayment> => {
    const change = preparePaymentChange(undefined, payment);
    const created = supplierPaymentService.create(payment);
    persistPaymentChange(change);
    setSupplierPayments(supplierPaymentService.getAll());
    return created;
  };

  const editSupplierPayment = async (id: string, input: SupplierPaymentInput): Promise<SupplierPayment> => {
    const previous = supplierPaymentService.getAll().find(p => p.id === id);
    if (!previous) throw new Error('Payment not found.');
    const change = preparePaymentChange(previous, input);
    const updated = supplierPaymentService.update(id, { ...input, paidBy: previous.paidBy });
    persistPaymentChange(change);
    setSupplierPayments(supplierPaymentService.getAll());
    return updated;
  };

  const deleteSupplierPayment = async (id: string): Promise<void> => {
    const rows = supplierPaymentService.getAll();
    const previous = rows.find(p => p.id === id);
    if (!previous) throw new Error('Payment not found.');
    const change = preparePaymentChange(previous, undefined);
    const next = rows.filter(p => p.id !== id);
    supplierPaymentService.saveAll(next);
    persistPaymentChange(change);
    setSupplierPayments(next);
  };

  // =========================================================
  // STOCK WASTAGE
  // =========================================================
  const recordWastage = async (input: {
    productId: string;
    batchNumber?: string;
    quantity: number;
    unit: SellingUnit;
    reason: WastageReason;
    recordedDate: string;
    notes?: string;
  }): Promise<StockWastage> => {
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) throw new Error('Product not found.');
    if(!Number.isFinite(input.quantity)||input.quantity<=0||!(prod.allowedSellingUnits||[prod.unit]).includes(input.unit))throw new Error('Enter a valid wastage quantity and selling unit.');
    const factor = getUnitFactorToBase(prod, input.unit);
    const baseQuantity = Math.round(input.quantity * factor * 1000) / 1000;
    if(baseQuantity<=0||(prod.unit==='Piece'&&!Number.isInteger(baseQuantity)))throw new Error('Invalid base stock quantity.');
    if(input.batchNumber&&stockBatches.filter(b=>b.productId===prod.id&&b.batchNumber===input.batchNumber).reduce((n,b)=>n+b.remainingQuantity,0)<baseQuantity)throw new Error('Wastage exceeds the selected batch stock.');
    const performer = currentUser?.name || 'Staff';

    const res = inventoryService.adjustStock({
      productId: prod.id,
      deltaBaseQty: -baseQuantity,
      movementType: 'Wastage',
      batchNumber: input.batchNumber,
      reason: `${input.reason}${input.notes ? `: ${input.notes}` : ''}`,
      performedBy: performer,
    });
    setProducts(res.products);
    setStockBatches(res.batches);
    setStockMovements(res.movements);

    const totalLossValue = Math.round(baseQuantity * prod.purchasePrice * 100) / 100;
    const created = wastageService.create({
      productId: prod.linkedStockProductId || prod.id,
      productName: prod.name,
      category: prod.category,
      batchNumber: input.batchNumber,
      quantity: input.quantity,
      unit: input.unit,
      baseQuantity,
      baseUnit: prod.unit,
      reason: input.reason,
      purchaseCost: prod.purchasePrice,
      totalLossValue,
      recordedDate: input.recordedDate,
      recordedBy: performer,
      notes: input.notes,
    });
    setWastageRecords((prev) => [created, ...prev]);
    return created;
  };

  const correctWastage=async(id:string,patch:{quantity:number;reason:WastageReason;recordedDate:string;notes?:string}|null,correctionReason:string)=>{
    if(currentUser?.role!=='Admin')throw new Error('Only an administrator can correct recorded wastage.');
    if(!correctionReason.trim())throw new Error('Enter a correction reason.');
    const records=wastageService.getAll(),old=records.find(w=>w.id===id);
    if(!old)throw new Error('Wastage record not found.');
    const prod=products.find(p=>p.id===old.productId);
    if(!prod)throw new Error('Original stock product no longer exists.');
    const nextQuantity=patch?patch.quantity:0;
    const factor=getUnitFactorToBase(prod,old.unit);
    const nextBase=Math.round(nextQuantity*factor*1000)/1000;
    if(patch&&(!Number.isFinite(nextQuantity)||nextQuantity<=0||nextBase<=0||prod.unit==='Piece'&&!Number.isInteger(nextBase)||!patch.recordedDate))throw new Error('Enter a valid wastage quantity and date.');
    const delta=Math.round((old.baseQuantity-nextBase)*1000)/1000;
    if(delta<0&&old.batchNumber&&stockBatches.filter(b=>b.productId===prod.id&&b.batchNumber===old.batchNumber).reduce((n,b)=>n+b.remainingQuantity,0)<-delta)throw new Error('Insufficient stock in the original batch for this correction.');
    const audit='Wastage '+(patch?'correction':'reversal')+' '+old.id+' ('+old.quantity+' '+old.unit+' → '+nextQuantity+' '+old.unit+'): '+correctionReason.trim();
    if(delta!==0){
      const result=inventoryService.adjustStock({productId:prod.id,deltaBaseQty:delta,movementType:'Stock Adjustment',referenceId:old.id,reason:audit,performedBy:currentUser.name,batchNumber:delta<0?old.batchNumber:undefined});
      setProducts(result.products);setStockBatches(result.batches);setStockMovements(result.movements);
    }else{
      // Metadata-only correction: retain an audit entry without changing quantities.
      const entry:StockMovement={id:generateLocalId('mov'),productId:prod.id,productName:prod.name,movementType:'Stock Adjustment',quantity:0,unit:prod.unit,previousStock:prod.stock,newStock:prod.stock,referenceId:old.id,reason:audit,performedBy:currentUser.name,createdAt:new Date().toISOString()};
      const list=[entry,...inventoryService.getMovements()];inventoryService.saveMovements(list);setStockMovements(list);
    }
    const revised=patch?records.map(w=>w.id===id?{...w,...patch,baseQuantity:nextBase,totalLossValue:Math.round(nextBase*w.purchaseCost*100)/100}:w):records.filter(w=>w.id!==id);
    wastageService.saveAll(revised);setWastageRecords(revised);
  };

  // =========================================================
  // RESET DEMO DATA
  // =========================================================
  const resetDemoData = () => { throw new Error('Production data reset is disabled.'); };

  useEffect(() => {
    if (currentUser) {
      setStockBatches(inventoryService.getBatches());
      setStockMovements(inventoryService.getMovements());
    } else {
      setStockBatches([]);
      setStockMovements([]);
    }
  }, [currentUser?.id]);

  return (
    <AppContext.Provider value={{
      currentUser,
      cloudBusy,cloudBlocked,
      offlineMode:offlineInfo.offline,pendingSales:offlineInfo.pending,offlineIssue:offlineInfo.issue,offlineLeaseValid:offlineInfo.leaseValid,syncPendingSales,downloadPendingSales:downloadPending,
      saveFarmProduct: mutate('saveFarmProduct',saveFarmProduct),
      setCurrentUser,
      authLoading,

      // Navigation
      activeView,
      setActiveView,

      // Cart and POS
      posSaleType,
      setPosSaleType: handleSetPosSaleType,
      selectedShop,
      setSelectedShop,
      cart,
      cartOrderType,
      setCartOrderType,
      cartDiscount,
      setCartDiscount,
      selectedCustomer,
      setSelectedCustomer,
      addToCart,
      setCartAmount,
      updateCartQuantity,
      updateCartItemUnit,
      removeFromCart,
      clearCart,

      // Receipt
      activeReceiptOrder,
      setActiveReceiptOrder,

      // Payment modal
      isPaymentModalOpen,
      setIsPaymentModalOpen,
      processPayment: mutate('processPayment',processPayment),
      // PIN modal
      isPinModalOpen,
      setIsPinModalOpen,
      loginWithPin,

      // Search
      isSearchOpen,
      setIsSearchOpen,
      searchQuery,
      setSearchQuery,

      // Held orders
      heldOrders,
      holdCurrentCart: mutate('holdCurrentCart',holdCurrentCart),
      resumeHeldOrder: mutate('resumeHeldOrder',resumeHeldOrder),
      deleteHeldOrder: mutate('deleteHeldOrder',deleteHeldOrder),
      // Main data
      products,
      categories,
      orders,
      ordersLoading,
      customers,
      shops,
      selectedShopForDetails,
      setSelectedShopForDetails,
      wholesaleOrders,
      shopPayments,
      purchases,
      supplierPayments,
      wastageRecords,
      stockBatches,
      stockMovements,
      expenses,
      settings,
      notifications,

      // Inventory management
      inventoryItems,
      inventoryMovements,
      inventoryLoading,
      refreshInventory,
      recordStockAdjustment: mutate('recordStockAdjustment',recordStockAdjustment),
      // Registered Shops
      addShop: mutate('addShop',addShop),
      updateShop: mutate('updateShop',updateShop),
      removeFarmShop: mutate('removeFarmShop',removeFarmShop),
      correctFarmBill: mutate('correctFarmBill',correctFarmBill),
      // Wholesale Orders
      createWholesaleOrder: mutate('createWholesaleOrder',createWholesaleOrder),
      updateWholesaleOrder: mutate('updateWholesaleOrder',updateWholesaleOrder),
      editEggSale: mutate('editEggSale',editEggSale),
      deleteEggSale: mutate('deleteEggSale',deleteEggSale),
      confirmWholesaleOrder: mutate('confirmWholesaleOrder',confirmWholesaleOrder),
      deliverWholesaleOrder: mutate('deliverWholesaleOrder',deliverWholesaleOrder),
      updateWholesaleDeliveryStatus: mutate('updateWholesaleDeliveryStatus',updateWholesaleDeliveryStatus),
      cancelWholesaleOrder: mutate('cancelWholesaleOrder',cancelWholesaleOrder),
      // Shop Payments
      recordShopPayment: mutate('recordShopPayment',recordShopPayment),
      editShopPayment: mutate('editShopPayment',editShopPayment),
      deleteShopPayment: mutate('deleteShopPayment',deleteShopPayment),
      // Supplier Purchases
      createPurchase: mutate('createPurchase',createPurchase),
      updatePurchase: mutate('updatePurchase',updatePurchase),
      editPurchase: mutate('editPurchase',editPurchase),
      deletePurchase: mutate('deletePurchase',deletePurchase),
      receivePurchaseStock: mutate('receivePurchaseStock',receivePurchaseStock),
      cancelPurchase: mutate('cancelPurchase',cancelPurchase),
      // Supplier Payments
      recordSupplierPayment: mutate('recordSupplierPayment',recordSupplierPayment),
      editSupplierPayment: mutate('editSupplierPayment',editSupplierPayment),
      deleteSupplierPayment: mutate('deleteSupplierPayment',deleteSupplierPayment),
      // Stock Wastage
      recordWastage: mutate('recordWastage',recordWastage),
      correctWastage: mutate('correctWastage',correctWastage),
      // Demo Data Reset
      resetDemoData,

      // Order management
      refreshOrders,
      updateOrder: mutate('updateOrder',updateOrder),
      updateOrderStatus: mutate('updateOrderStatus',updateOrderStatus),
      updateOrderPaymentStatus: mutate('updateOrderPaymentStatus',updateOrderPaymentStatus),
      deactivateOrder: mutate('deactivateOrder',deactivateOrder),
      restoreOrder: mutate('restoreOrder',restoreOrder),
      permanentlyDeleteOrder: mutate('permanentlyDeleteOrder',permanentlyDeleteOrder),
      // Product management
      addProduct: mutate('addProduct',addProduct),
      updateProduct: mutate('updateProduct',updateProduct),
      deleteProduct: mutate('deleteProduct',deleteProduct),
      refreshProducts,

      // Category management
      addCategory: mutate('addCategory',addCategory),
      updateCategory: mutate('updateCategory',updateCategory),
      deleteCategory: mutate('deleteCategory',deleteCategory),
      refreshCategories,

      // Customer management
      addCustomer: mutate('addCustomer',addCustomer),
      updateCustomer: mutate('updateCustomer',updateCustomer),
      deleteCustomer: mutate('deleteCustomer',deleteCustomer),
      refreshCustomers,

      // Supplier management
      suppliers,
      suppliersLoading,
      refreshSuppliers,
      addSupplier: mutate('addSupplier',addSupplier),
      updateSupplier: mutate('updateSupplier',updateSupplier),
      deleteSupplier: mutate('deleteSupplier',deleteSupplier),
      // Employee functions
      employees,
      employeesLoading,
      refreshEmployees,
      addEmployee: mutate('addEmployee',addEmployee),
      updateEmployee: mutate('updateEmployee',updateEmployee),
      setEmployeeStatus: mutate('setEmployeeStatus',setEmployeeStatus),
      deleteEmployee: mutate('deleteEmployee',deleteEmployee),
      // Expense functions
expensesLoading,
refreshExpenses,
addExpense: mutate('addExpense',addExpense),
updateExpense: mutate('updateExpense',updateExpense),
deleteExpense: mutate('deleteExpense',deleteExpense),
      // Settings
settingsLoading,
refreshSettings,
updateSettings: mutate('updateSettings',updateSettings),
changeAdminPassword,
changeAdminEmail,
updateEmployeePermissions: mutate('updateEmployeePermissions',updateEmployeePermissions),
      // Authentication functions
      loginWithCredentials,
      requestPasswordReset,
      logout,

      // Product price
      getProductPrice,

      // Notifications
      markNotificationAsRead: mutate('markNotificationAsRead',markNotificationAsRead),
      markAllNotificationsAsRead: mutate('markAllNotificationsAsRead',markAllNotificationsAsRead),
      clearNotifications: mutate('clearNotifications',clearNotifications),
      // Salary
      // Salary functions
      // Salary functions
salaries,
salariesLoading,
refreshSalaries,
addSalary: mutate('addSalary',addSalary),
updateSalary: mutate('updateSalary',updateSalary),
deleteSalary: mutate('deleteSalary',deleteSalary),
      // Permissions
      cashierPermissions:
        resolvedCashierPermissions,

      updateCashierPermissions: mutate('updateCashierPermissions',updateCashierPermissions),
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};