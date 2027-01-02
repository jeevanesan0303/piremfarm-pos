// Validate amount-based retail kg sales against the current catalog.
// The entered currency amount is exact; physical weight is rounded to 1 gram.
export function validatedLineAmount(line,product,unit,factor,rate,wholesale=false){
 if(line.fixedAmount===undefined)return line.price*line.quantity;
 const amount=line.fixedAmount;
 const weight=Math.round(amount/rate*1000)/1000;
 const valid=!wholesale && product.unit==='kg' && unit==='kg' && factor===1 &&
   !/\beggs?\b/i.test(product.category+' '+product.name) &&
   Number.isFinite(amount) && amount>0 && Math.abs(Math.round(amount*100)/100-amount)<1e-8 &&
   Number.isFinite(rate) && rate>0 && line.price===rate &&
   Number.isFinite(weight) && weight>0 && line.quantity===weight && line.baseQuantity===weight;
 if(!valid){const error=new Error('Invalid amount-based sale. Enter an amount and use the calculated weight at the current kg price.');error.status=400;throw error;}
 return amount;
}
