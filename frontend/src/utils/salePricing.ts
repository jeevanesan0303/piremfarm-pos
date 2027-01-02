import type {OrderItem, Product, SellingUnit} from '../types';

export const saleLineAmount = (line: {quantity:number;price:number;fixedAmount?:number}) =>
  line.fixedAmount ?? line.quantity * line.price;

export const amountWeight = (amount:number,rate:number) =>
  Math.round(amount / rate * 1000) / 1000;

export const supportsAmountPricing = (product:Product,unit:SellingUnit) =>
  product.unit === 'kg' && unit === 'kg' &&
  !/\beggs?\b/i.test(product.category+' '+product.name) &&
  (product.unitConversions?.find(v=>v.unit==='kg')?.factorToBase ?? 1) === 1;

export const validAmount = (amount:number) =>
  Number.isFinite(amount) && amount>0 && Math.abs(Math.round(amount*100)/100-amount)<1e-8;

// Metadata-only corrections preserve the original exact amount.
// Changing the weight or rate deliberately returns the line to weight pricing.
export const correctedFixedAmount = (original:Pick<OrderItem,'quantity'|'price'|'fixedAmount'>,quantity:number,price:number) =>
  original.quantity===quantity && original.price===price ? original.fixedAmount : undefined;
