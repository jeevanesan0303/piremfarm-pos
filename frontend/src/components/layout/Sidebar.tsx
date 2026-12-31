import React, { useState } from 'react';

import {
  LayoutDashboard,
  ShoppingBag,
  ClipboardList,
  Users,
  Package,
  Layers,
  Truck,
  UserCheck,
  BarChart3,
  Receipt,
  Settings,
  LogOut,
  Wallet,
  PackageCheck,
  Store,
  Egg,
  CreditCard,
  ShoppingCart,
  Banknote,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  UserRound,
} from 'lucide-react';

import { useApp } from '../../context/AppContext';
import { ActiveView } from '../../types';

import logoImg from '../../assets/logo.png';

/* =========================================================
   NAVIGATION TYPES
   ========================================================= */

interface NavigationItem {
  id: ActiveView;
  label: string;
  icon: React.ReactNode;
}

interface NavigationGroup {
  id: string;
  title: string;
  items: NavigationItem[];
}

/* =========================================================
   NAVIGATION GROUPS
   ========================================================= */

const navGroups: NavigationGroup[] = [
  {
    id: 'main',
    title: 'Main Menu',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: <LayoutDashboard />,
      },
      {
        id: 'pos',
        label: 'Point of Sale',
        icon: <ShoppingBag />,
      },
      {
        id: 'orders',
        label: 'Sales & Orders',
        icon: <ClipboardList />,
      },
      {
        id: 'customers',
        label: 'Customers',
        icon: <Users />,
      },
    ],
  },
  {
    id: 'wholesale',
    title: 'Wholesale Management',
    items: [
      {
        id: 'shops',
        label: 'Registered Shops',
        icon: <Store />,
      },
      {
        id: 'wholesaleOrders',
        label: 'Egg Sales',
        icon: <Egg />,
      },
      {
        id: 'shopPayments',
        label: 'Shop Payments',
        icon: <CreditCard />,
      },
    ],
  },
  {
    id: 'products',
    title: 'Products & Stock',
    items: [
      {
        id: 'products',
        label: 'Products',
        icon: <Package />,
      },
      {
        id: 'categories',
        label: 'Categories',
        icon: <Layers />,
      },
      {
        id: 'inventory',
        label: 'Inventory',
        icon: <PackageCheck />,
      },
      {
        id: 'wastage',
        label: 'Stock Wastage',
        icon: <AlertTriangle />,
      },
    ],
  },
  {
    id: 'purchases',
    title: 'Purchase Management',
    items: [
      {
        id: 'suppliers',
        label: 'Suppliers',
        icon: <Truck />,
      },
      {
        id: 'purchases',
        label: 'Purchases',
        icon: <ShoppingCart />,
      },
      {
        id: 'supplierPayments',
        label: 'Supplier Payments',
        icon: <Banknote />,
      },
    ],
  },
  {
    id: 'business',
    title: 'Business Management',
    items: [
      {
        id: 'employees',
        label: 'Employees',
        icon: <UserCheck />,
      },
      {
        id: 'salary',
        label: 'Salary',
        icon: <Wallet />,
      },
      {
        id: 'expenses',
        label: 'Expenses',
        icon: <Receipt />,
      },
      {
        id: 'reports',
        label: 'Reports',
        icon: <BarChart3 />,
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings />,
      },
    ],
  },
];

/* =========================================================
   NAVIGATION PERMISSIONS
   ========================================================= */

const permissionForView: Partial<Record<ActiveView, string>> = {
  pos: 'pos',
  orders: 'orders',
  deactivatedOrders: 'pos',
  customers: 'customers',
  shops: 'shops',
  wholesaleOrders: 'wholesaleOrders',
  shopPayments: 'shopPayments',
  products: 'products',
  categories: 'categories',
  inventory: 'inventory',
  wastage: 'wastage',
  suppliers: 'suppliers',
  purchases: 'purchases',
  supplierPayments: 'supplierPayments',
  expenses: 'expenses',
  reports: 'reports',
};

const adminOnlyViews = new Set<ActiveView>([
  'dashboard',
  'deactivatedOrders',
  'employees',
  'salary',
  'settings',
]);

/* =========================================================
   SIDEBAR COMPONENT
   ========================================================= */

export const Sidebar: React.FC = () => {
  const {
    currentUser,
    activeView,
    setActiveView,
    cashierPermissions,
    logout,
  } = useApp();

  /* =======================================================
     COLLAPSIBLE NAVIGATION GROUPS
     ======================================================= */

  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  /* =======================================================
     STAFF PERMISSIONS
     ======================================================= */

  const assignedPermissions = new Set<string>(
    Array.isArray(currentUser?.permissions)
      ? currentUser.permissions
      : [],
  );

  const hasPermission = (permission: string): boolean => {
    // Individual staff permissions have priority.
    if (currentUser?.permissions !== undefined) {
      return assignedPermissions.has(permission);
    }

    // Fall back to general cashier permissions.
    return Boolean(
      cashierPermissions?.[
        permission as keyof typeof cashierPermissions
      ],
    );
  };

  const canSeeItem = (item: NavigationItem): boolean => {
    if (!currentUser) {
      return false;
    }

    // Admin has access to all navigation items.
    if (currentUser.role === 'Admin') {
      return true;
    }

    // Restrict administrative pages.
    if (adminOnlyViews.has(item.id)) {
      // Managers can also access the dashboard.
      if (
        item.id === 'dashboard' &&
        currentUser.role === 'Manager'
      ) {
        return true;
      }

      return false;
    }

    const requiredPermission = permissionForView[item.id];

    if (!requiredPermission) {
      return false;
    }

    // Staff with POS access can also view sales orders.
    if (item.id === 'orders' && hasPermission('pos')) {
      return true;
    }

    return hasPermission(requiredPermission);
  };

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(canSeeItem),
    }))
    .filter((group) => group.items.length > 0);

  /* =======================================================
     USER INFORMATION
     ======================================================= */

  const userName = currentUser?.name || 'Staff';

  const userRole =
    currentUser?.role === 'Admin'
      ? 'Administrator'
      : currentUser?.role || 'Staff';

  /* =======================================================
     SIDEBAR LAYOUT
     ======================================================= */

  return (
    <aside
      aria-label="Application sidebar"
      className="
        relative
        flex
        flex-col
        w-60
        h-dvh
        shrink-0
        select-none
        overflow-x-hidden
        overflow-y-auto
        bg-brand-900
        border-r
        border-white/15
        shadow-sm
        scrollbar-none
        [-ms-overflow-style:none]
        [&::-webkit-scrollbar]:hidden
      "
    >
      {/* =================================================
          BRAND AND NAVIGATION
          ================================================= */}

      <div className="shrink-0">
        {/* BRAND HEADER */}

        <div
          className="
            px-4
            py-5
            flex
            items-center
            justify-center
            border-b
            border-gold-400/20
            bg-black/10
          "
        >
          <div className="flex items-center gap-3">
            {/* PIREM FARM LOGO */}

            <div
              className="
                w-12
                h-12
                shrink-0
                rounded-full
                flex
                items-center
                justify-center
                bg-[#280103]
                border
                border-gold-400/40
                shadow-md
              "
            >
              <img
                src={logoImg}
                alt="Pirem Farm"
                draggable={false}
                className="
                  w-full
                  h-full
                  rounded-full
                  object-contain
                  p-0.5
                "
              />
            </div>

            {/* BUSINESS NAME */}

            <div className="flex flex-col min-w-0">
              <span
                className="
                  font-serif
                  font-bold
                  text-[15px]
                  leading-tight
                  tracking-tight
                  text-[#FFF6E7]
                "
              >
                Pirem Farm
              </span>

              <span
                className="
                  mt-1
                  text-[9px]
                  font-medium
                  tracking-[0.16em]
                  uppercase
                  text-gold-400
                "
              >
                Poultry &amp; Meat POS
              </span>
            </div>
          </div>
        </div>

        {/* =================================================
            NAVIGATION SECTION
            ================================================= */}

        <div className="px-3 py-3 space-y-3">
          {visibleGroups.map((group) => {
            const isCollapsed = Boolean(
              collapsedGroups[group.id],
            );

            return (
              <div
                key={group.id}
                className="space-y-1"
              >
                {/* NAVIGATION GROUP HEADER */}

                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  aria-controls={`sidebar-group-${group.id}`}
                  onClick={() => toggleGroup(group.id)}
                  className="
                    w-full
                    flex
                    items-center
                    justify-between
                    gap-2
                    px-3
                    py-1.5
                    text-[10px]
                    font-bold
                    tracking-[0.14em]
                    uppercase
                    text-gold-400
                    hover:text-yellow-200
                    transition-colors
                    duration-150
                    cursor-pointer
                  "
                >
                  <span className="text-left">
                    {group.title}
                  </span>

                  {isCollapsed ? (
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0"
                    />
                  ) : (
                    <ChevronDown
                      className="w-3.5 h-3.5 shrink-0"
                    />
                  )}
                </button>

                {/* NAVIGATION GROUP ITEMS */}

                {!isCollapsed && (
                  <nav
                    id={`sidebar-group-${group.id}`}
                    aria-label={group.title}
                    className="space-y-0.5"
                  >
                    {group.items.map((item) => {
                      const isActive =
                        activeView === item.id ||
                        (
                          item.id === 'orders' &&
                          activeView === 'deactivatedOrders'
                        );

                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={
                            isActive ? 'page' : undefined
                          }
                          onClick={() =>
                            setActiveView(item.id)
                          }
                          className={`
                            group
                            relative
                            flex
                            items-center
                            w-full
                            gap-2.5
                            px-3
                            py-2
                            rounded-xl
                            text-xs
                            text-left
                            cursor-pointer
                            transition-colors
                            duration-150
                            focus-visible:outline-2
                            focus-visible:outline-gold-400
                            ${
                              isActive
                                ? 'bg-gold-400 text-brand-900 font-bold shadow-sm'
                                : 'text-white/90 font-medium hover:bg-white/10 hover:text-white'
                            }
                          `}
                        >
                          {/* NAVIGATION ICON */}

                          <span
                            className={`
                              flex
                              items-center
                              justify-center
                              shrink-0
                              [&>svg]:w-4
                              [&>svg]:h-4
                              [&>svg]:stroke-[1.9]
                              ${
                                isActive
                                  ? 'text-brand-900'
                                  : 'text-gold-400'
                              }
                            `}
                          >
                            {item.icon}
                          </span>

                          {/* NAVIGATION LABEL */}

                          <span className="flex-1 truncate">
                            {item.label}
                          </span>

                          {/* ACTIVE INDICATOR */}

                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="
                                w-1.5
                                h-1.5
                                shrink-0
                                rounded-full
                                bg-brand-900
                              "
                            />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SPACER */}

      <div className="flex-1" />

      {/* =================================================
          BOTTOM ACTIONS AND USER PROFILE
          ================================================= */}

      <div
        className="
          mt-auto
          shrink-0
          px-3
          pt-2
          pb-4
          space-y-2
        "
      >
        {/* SEPARATOR */}

        <div className="h-px bg-gold-400/25 mb-2" />

        {/* LOGOUT BUTTON */}

        <button
          type="button"
          onClick={logout}
          className="
            group
            w-full
            flex
            items-center
            gap-3
            px-3.5
            py-2.5
            rounded-xl
            text-xs
            font-semibold
            text-[#F4E1D5]
            hover:bg-white/10
            hover:text-white
            transition-all
            duration-200
            cursor-pointer
            focus-visible:outline-2
            focus-visible:outline-gold-400
          "
        >
          <LogOut
            className="
              w-4.25
              h-4.25
              shrink-0
              text-gold-400
              transition-transform
              duration-200
              group-hover:-translate-x-0.5
              motion-reduce:transform-none
            "
          />

          <span>Logout</span>
        </button>

        {/* =================================================
            USER PROFILE CARD
            ================================================= */}

        <div
          className="
            flex
            items-center
            gap-3
            p-2.5
            rounded-xl
            bg-white/5
            border
            border-gold-400/20
            transition-colors
            duration-200
            hover:bg-white/10
          "
        >
          {/* USER AVATAR */}

          <div
            className="
              w-9
              h-9
              shrink-0
              rounded-full
              flex
              items-center
              justify-center
              overflow-hidden
              bg-gold-400
              ring-2
              ring-[#FACC15]/30
            "
          >
            {currentUser?.photo ? (
              <img
                src={currentUser.photo}
                alt={userName}
                draggable={false}
                className="
                  w-full
                  h-full
                  rounded-full
                  object-cover
                "
              />
            ) : (
              <UserRound
                className="
                  w-5
                  h-5
                  text-brand-900
                "
              />
            )}
          </div>

          {/* USER DETAILS */}

          <div className="flex-1 min-w-0">
            <p
              className="
                text-xs
                font-bold
                text-[#FFF6E7]
                truncate
                font-sans
              "
            >
              {userName}
            </p>

            <p
              className="
                mt-0.5
                text-[10px]
                font-medium
                text-gold-400
                truncate
              "
            >
              {userRole}
            </p>
          </div>

          {/* PROFILE STATUS INDICATOR */}

          {currentUser && (
            <span
              aria-hidden="true"
              className="
                w-2
                h-2
                shrink-0
                rounded-full
                bg-gold-400
              "
            />
          )}
        </div>
      </div>
    </aside>
  );
};