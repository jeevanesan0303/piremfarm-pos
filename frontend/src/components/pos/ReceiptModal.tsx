import {saleLineAmount} from '../../utils/salePricing';
import React from 'react';
import { X, Printer, Leaf } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import logoImage from '../../assets/logo2.png';

const generateDispatchNumber = (orderId: string): number => {
  let hash = 0;

  for (let index = 0; index < orderId.length; index += 1) {
    hash = (hash * 31 + orderId.charCodeAt(index)) | 0;
  }

  return 1000 + (Math.abs(hash) % 9000);
};

export const ReceiptModal: React.FC = () => {
  const { activeReceiptOrder, setActiveReceiptOrder, settings, currentUser, cashierPermissions } = useApp();

  if (!activeReceiptOrder) return null;
  const dispatchNumber = generateDispatchNumber(activeReceiptOrder.id);
  const needsDispatchSlip =
    activeReceiptOrder.type === 'Takeaway' ||
    activeReceiptOrder.type === 'Delivery';
  const handlePrint = (): void => {
    // The @media print rules in index.css remove modal height/overflow limits,
    // so the complete receipt + dispatch slip prints as one continuous thermal bill.
    window.requestAnimationFrame(() => {
      window.print();
    });
  };

  // Email and WhatsApp receipt sharing are intentionally hidden for now.
  // They can be enabled later as additional features.


  return (
    <div className="receipt-modal-overlay fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="receipt-modal-card bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-gray-100 flex flex-col max-h-[94vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Top Control Bar */}
        <div className="receipt-controls no-print p-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
          <span className="text-xs font-bold text-gray-700">Receipt Preview</span>
          <button
            onClick={() => setActiveReceiptOrder(null)}
            className="p-1 rounded-full hover:bg-gray-200 text-gray-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Thermal Receipt Area */}
        <div
          className="receipt-preview-scroll flex-1 overflow-y-auto overflow-x-hidden bg-white"
        >
          <div
            id="printable-receipt"
            className="receipt-print-area p-5 font-mono text-gray-800 bg-white mx-auto"
            style={{
              width: (settings.receiptPaperWidth ?? '80mm') === '58mm' ? '58mm' : '80mm',
              maxWidth: '100%',
              fontSize:
                (settings.receiptFontSize ?? 'Standard') === 'Compact'
                  ? '9px'
                  : (settings.receiptFontSize ?? 'Standard') === 'Comfortable'
                    ? '13px'
                    : '11px',
              lineHeight:
                (settings.receiptFontSize ?? 'Standard') === 'Compact'
                  ? '1.2'
                  : (settings.receiptFontSize ?? 'Standard') === 'Comfortable'
                    ? '1.6'
                    : '1.4',
              ['--receipt-paper-width' as string]:
                (settings.receiptPaperWidth ?? '80mm') === '58mm' ? '58mm' : '80mm',
            }}
          >
          <div className="text-center space-y-1 pb-3 border-b border-dashed border-gray-300">
            {/* Logo */}
            {(settings.showLogoOnReceipt ?? true) && (
              <img
                src={logoImage}
                alt="Pirem Farm Logo"
               className="w-30 h-30 mx-auto mb-1 object-contain"
              />
            )}
            <h2 className="font-extrabold text-base text-gray-900 font-serif leading-tight">
              {settings.receiptHeaderTitle ?? settings.storeName}
            </h2>
            {(settings.receiptHeaderTagline) && (
              <p className="text-[9px] text-gray-400 italic font-sans">{settings.receiptHeaderTagline}</p>
            )}
            {(settings.showAddressOnReceipt ?? true) && (
              <>
                {settings.address?.trim() && (
                  <p className="text-[10px] text-gray-500 max-w-50 mx-auto font-sans leading-tight">
                    {settings.address}
                  </p>
                )}
                {settings.phone?.trim() && (
                  <p className="text-[10px] text-gray-500 font-mono">
                    Tel: {settings.phone}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="py-2.5 text-[10px] space-y-1 border-b border-dashed border-gray-300 text-gray-600">
            <p className="font-bold text-center text-xs text-gray-900 uppercase tracking-widest my-1">Receipt</p>
            <div className="text-center py-1">
              <span className="block text-[10px] font-semibold">Bill No:</span>
              <strong className="block text-gray-900 font-extrabold leading-tight wrap-break-word" style={{ fontSize: '16px' }}>
                {activeReceiptOrder.id}
              </strong>
              {needsDispatchSlip && (
                <p className="mt-1 font-extrabold text-gray-900 leading-tight" style={{ fontSize: '16px' }}>
                  Dispatch #{dispatchNumber}
                </p>
              )}
            </div>
            <div className="flex justify-end">
              <span>Date: {activeReceiptOrder.date}</span>
            </div>
            <div className="flex justify-between">
              <span>Time: {activeReceiptOrder.time}</span>
              {(settings.showCashierOnReceipt ?? true) && (
                <span>Cashier: {activeReceiptOrder.cashierName}</span>
              )}
            </div>
            <div className="flex justify-between pt-1 font-semibold text-gray-800">
              <span>Sale Type</span>
              <span>{activeReceiptOrder.type}</span>
            </div>
            {(settings.showCustomerOnReceipt ?? true) && (activeReceiptOrder.shopName || activeReceiptOrder.customerName) && (
              <div className="flex justify-between gap-2 font-semibold text-gray-800">
                <span>{activeReceiptOrder.shopName ? 'Shop' : 'Customer'}:</span>
                <span className="text-right wrap-break-word">{activeReceiptOrder.shopName || activeReceiptOrder.customerName}</span>
              </div>
            )}
          </div>

          {/* Items Table */}
         <div className="receipt-items-section py-3 border-b border-dashed border-gray-300">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 text-[10px] uppercase">
                  <th className="pb-1 font-bold">Item</th>
                  <th className="pb-1 text-center font-bold">Qty/Wt</th>
                  <th className="pb-1 text-right font-bold">Price</th>
                  <th className="pb-1 text-right font-bold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-[11px]">
                {activeReceiptOrder.items.map((item, idx) => (
                  <tr key={idx} className="text-gray-800">
                    <td className="py-1.5 font-medium">{item.product.name}</td>
                    <td className="py-1.5 text-center">
                      {item.quantity} {item.sellingUnit || item.product.unit}
                    </td>
                    <td className="py-1.5 text-right">
  {item.price.toFixed(2)}
</td>

<td className="py-1.5 text-right font-bold">
  {(saleLineAmount(item)).toFixed(2)}
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Breakdown */}
<div className="py-2.5 text-xs space-y-1.5 border-b border-dashed border-gray-300">
  <div className="receipt-subtotal-row flex justify-between text-gray-600">
    <span>Subtotal</span>
    <span>{activeReceiptOrder.subtotal.toFixed(2)}</span>
  </div>
            {activeReceiptOrder.discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount</span>
                <span>- {activeReceiptOrder.discount.toFixed(2)}</span>
              </div>
            )}
            {(settings.showTaxBreakdownOnReceipt ??
  true) &&
  activeReceiptOrder.tax > 0 && (
    <div className="flex justify-between text-gray-600">
      <span>Tax</span>

      <span>{activeReceiptOrder.tax.toFixed(2)}</span>
    </div>
  )}
  
            <div className="receipt-total-row flex justify-between font-black text-sm text-gray-900 pt-1 border-t border-gray-200">
              <span>Total</span>
              <span className="text-base text-gray-900">
                {settings.currency} {activeReceiptOrder.total.toFixed(2)}
              </span>
            </div>
            {activeReceiptOrder.paidAmount !== undefined && (
              <div className="flex justify-between text-[10px] text-gray-600">
                <span>Paid Amount</span>
                <span className="font-bold">
                  {settings.currency} {activeReceiptOrder.paidAmount.toFixed(2)}
                </span>
              </div>
            )}
            {(activeReceiptOrder.changeAmount ?? 0) > 0 && (
              <div className="flex justify-between text-[10px] text-green-700 font-bold">
                <span>Change</span>
                <span>{settings.currency} {activeReceiptOrder.changeAmount!.toFixed(2)}</span>
              </div>
            )}
            {(settings.showPaymentMethodOnReceipt ?? true) && (
              <div className="flex justify-between text-[10px] text-gray-500 pt-1">
                <span>Payment Mode</span>
                <span className="font-bold">{activeReceiptOrder.paymentMethod}</span>
              </div>
            )}
            {(settings.showPaymentMethodOnReceipt ?? true) && (
              <div className="flex justify-between text-[10px] text-gray-600">
                <span>Payment Status</span>
                <span className="font-bold">{activeReceiptOrder.paymentStatus}</span>
              </div>
            )}
            {(settings.showNotesOnReceipt ?? true) && activeReceiptOrder.notes && (
              <div className="text-[10px] text-gray-500 pt-1 border-t border-dotted border-gray-200 leading-normal">
                <span className="font-bold">Notes: </span>
                <span>{activeReceiptOrder.notes}</span>
              </div>
            )}
          </div>

          {/* QR Code & Thank You Footer */}
          <div className="pt-4 text-center space-y-2">
            {/* QR Code and Receipt Footer */}
            <div className="text-center space-y-2">


              <div className="flex items-center justify-center gap-1 text-emerald-800 font-bold text-xs pt-1 font-sans">
                <Leaf className="w-3.5 h-3.5 text-emerald-600" />

                <span>
                  {settings.receiptFooter}
                </span>
              </div>
            </div>
         
          </div>

          {/* Separate dispatch slip for takeaway and delivery orders */}
          {needsDispatchSlip && (
            <div className="kot-print-section mt-6 pt-6 border-t border-dashed border-gray-400 text-gray-800 font-mono">
              {/* Scissors cutting line */}
              <div className="kot-cut-line relative flex justify-center items-center text-[10px] text-gray-400 select-none pb-4 font-sans">
                <span className="absolute left-0 right-0 border-b border-dotted border-gray-300"></span>
                <span className="bg-white px-2 relative z-10 flex items-center gap-1 font-bold">
                  CUT HERE - PACKING / DISPATCH
                </span>
              </div>

              {/* Dispatch Header */}
             <div className="text-center space-y-1 pb-3 border-b border-dashed border-gray-300">
                <p className="text-xl font-black text-gray-950 tracking-widest">
                  Dispatch #{dispatchNumber}
                </p>

                <p className="text-[10px] text-gray-500 font-sans">
                  {activeReceiptOrder.type === 'Takeaway'
                    ? 'For Parcel / Counter Dispatch'
                    : 'For Delivery / Dispatch'}
                </p>
              </div>

              {/* Dispatch Meta Info */}
              <div className="py-2.5 text-[10px] space-y-1 border-b border-dashed border-gray-300 text-gray-600">
                <div className="flex justify-between">
                  <span>
                      Bill No:{' '}
                      <strong className="text-gray-900">
                        {activeReceiptOrder.id}
                      </strong>
                    </span>
                  <span>Date: {activeReceiptOrder.date}</span>
                </div>
                <div className="flex justify-between">
                  <span>Time: {activeReceiptOrder.time}</span>
                 <span>
                    Type:{' '}
                    <strong className="text-emerald-800 uppercase">
                      {activeReceiptOrder.type === 'Takeaway'
                        ? 'Takeaway (Parcel)'
                        : 'Delivery'}
                    </strong>
                  </span>
                </div>
                {(settings.showCustomerOnReceipt ?? true) && (activeReceiptOrder.shopName || activeReceiptOrder.customerName) && (
                  <div className="flex justify-between pt-1">
                    <span>{activeReceiptOrder.shopName ? 'Shop' : 'Customer'}: {activeReceiptOrder.shopName || activeReceiptOrder.customerName}</span>
                  </div>
                )}
              </div>

              {/* Dispatch Items List */}
              <div className="py-3 border-b border-dashed border-gray-300">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-250 text-gray-500 text-[10px] uppercase">
                      <th className="pb-1 font-bold">Item Description</th>
                      <th className="pb-1 text-center font-bold">Quantity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-[11px]">
                    {activeReceiptOrder.items.map((item, idx) => (
                      <tr key={idx} className="text-gray-900 font-bold">
                        <td className="py-1.5">{item.product.name}</td>
                        <td className="py-1.5 text-center">{item.quantity} {item.sellingUnit || item.product.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Dispatch Footer / Notes */}
              {activeReceiptOrder.notes && (
                <div className="text-[10px] text-gray-500 pt-2.5 leading-normal">
                  <span className="font-bold">Packing Instructions: </span>
                  <span className="italic">{activeReceiptOrder.notes}</span>
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Print is the only active receipt action.
            Email and WhatsApp are reserved as future additional features. */}
        <div className="receipt-actions no-print p-3 bg-gray-50 border-t border-gray-100">
          <button
            type="button"
            onClick={handlePrint}
            disabled={currentUser?.role === 'Cashier' && !cashierPermissions.receipts}
            className="w-full p-2.5 bg-[#900910] hover:bg-[#71070C] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4" />
            Print Bill
          </button>

          {/*
            Future additional features:

            <button onClick={handleEmail}>Email</button>
            <button onClick={handleWhatsApp}>WhatsApp</button>
          */}
        </div>
      </div>
    </div>
  );
};
