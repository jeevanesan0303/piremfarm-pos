import {saleLineAmount} from '../../utils/salePricing';
import React, { useEffect, useState } from 'react';
import {
  X,
  CreditCard,
  Banknote,
  Landmark,
  Check,
  Receipt,
  Loader2,
  AlertCircle,
  FileText,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PaymentMethod } from '../../types';

export const PaymentModal: React.FC = () => {
  const {
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    cart,
    cartDiscount,
    posSaleType,
    selectedShop,
    processPayment,
    settings,
  } = useApp();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const subtotal = Math.round(
    cart.reduce((sum, item) => sum + saleLineAmount(item), 0) * 100,
  ) / 100;
  const total = Math.max(0, Math.round((subtotal - cartDiscount) * 100) / 100);

  useEffect(() => {
    if (isPaymentModalOpen) {
      setPaymentMethod('Cash');
      setCashAmount(total);
      setNotes('');
      setError('');
      setIsProcessing(false);
    }
  }, [isPaymentModalOpen, total]);

  if (!isPaymentModalOpen) return null;

  const retailMethods: { id: PaymentMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'Cash', label: 'Cash', icon: <Banknote className="w-4 h-4" /> },
    { id: 'Card', label: 'Card', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'Bank Transfer', label: 'Bank Transfer', icon: <Landmark className="w-4 h-4" /> },
  ];

  const wholesaleMethods: { id: PaymentMethod; label: string; icon: React.ReactNode }[] = [
    ...retailMethods,
    { id: 'Cheque', label: 'Cheque', icon: <FileText className="w-4 h-4" /> },
    { id: 'Partial Payment', label: 'Partial Payment', icon: <Receipt className="w-4 h-4" /> },
    { id: 'Credit', label: 'Credit Sale', icon: <Clock className="w-4 h-4" /> },
  ];

  const methods = posSaleType === 'Wholesale' ? wholesaleMethods : retailMethods;

  const changeDue =
    paymentMethod === 'Cash' && cashAmount > total
      ? Math.round((cashAmount - total) * 100) / 100
      : 0;

  const handleConfirm = async () => {
    setError('');
    if (posSaleType === 'Retail' && paymentMethod === 'Cash' && cashAmount < total) {
      setError('Cash received is less than total amount.');
      return;
    }
    if (paymentMethod === 'Partial Payment' && (cashAmount <= 0 || cashAmount >= total)) {
      setError('Enter a partial payment amount greater than 0 and less than total.');
      return;
    }

    setIsProcessing(true);
    try {
      const paid =
        paymentMethod === 'Credit'
          ? 0
          : paymentMethod === 'Partial Payment' || paymentMethod === 'Cash'
          ? cashAmount
          : total;
      await processPayment(paymentMethod, notes, paid);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 bg-brand-900 text-white flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base">
              {posSaleType === 'Wholesale' ? 'Wholesale Checkout' : 'Retail Payment'}
            </h3>
            {posSaleType === 'Wholesale' && selectedShop && (
              <p className="text-xs text-gold-400 font-medium">{selectedShop.shopName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => !isProcessing && setIsPaymentModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-amber-200 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-600 uppercase">Total Payable</span>
            <span className="text-xl font-extrabold text-brand-700 font-mono">
              {settings.currency} {total.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700 block">Payment Method</label>
            <div className="grid grid-cols-3 gap-2">
              {methods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(m.id);
                    setError('');
                    if (m.id === 'Credit') setCashAmount(0);
                    else if (m.id === 'Partial Payment') setCashAmount(Math.round(total / 2));
                    else setCashAmount(total);
                  }}
                  className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    paymentMethod === m.id
                      ? 'bg-brand-700 text-white border-brand-700'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-red-50'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          {(paymentMethod === 'Cash' || paymentMethod === 'Partial Payment') && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-700 block">
                {paymentMethod === 'Partial Payment' ? 'Initial Payment Amount' : 'Cash Received'}
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={cashAmount}
                onChange={(e) => setCashAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-[#B91C1C]"
              />
              {paymentMethod === 'Cash' && changeDue > 0 && (
                <p className="text-xs font-bold text-green-700">
                  Change Due: {settings.currency} {changeDue.toFixed(2)}
                </p>
              )}
              {paymentMethod === 'Partial Payment' && (
                <p className="text-xs font-bold text-amber-700">
                  Remaining Balance to Shop Account: {settings.currency}{' '}
                  {Math.max(0, total - cashAmount).toFixed(2)}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-gray-700 block mb-1">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reference number or delivery note..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isProcessing}
            onClick={handleConfirm}
            className="w-full py-3 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            Complete {posSaleType} Sale
          </button>
        </div>
      </div>
    </div>
  );
};
