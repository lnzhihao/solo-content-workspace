/** Quotes and quantities use integer micro-currency units to avoid float drift. */
export function costMicros({quantity,priceMicros,perUnits,charged}) {
  for(const value of [quantity,priceMicros,perUnits])if(!Number.isSafeInteger(value)||value<0)throw new TypeError('计费数字无效');
  if(perUnits===0 || typeof charged!=='boolean')throw new TypeError('计价单位无效');
  if(!charged)return 0;
  const value=(BigInt(quantity)*BigInt(priceMicros)+BigInt(perUnits)-1n)/BigInt(perUnits);
  if(value>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError('费用超出可计算范围');
  return Number(value);
}
export function totalCosts(events) {
  const totals={};for(const item of events){if(!item.charged)continue;if(!/^[A-Z]{3}$/.test(item.currency)||!Number.isSafeInteger(item.amountMicros)||item.amountMicros<0)throw new TypeError('费用记录无效');const sum=(totals[item.currency]||0)+item.amountMicros;if(!Number.isSafeInteger(sum))throw new RangeError('费用总额过大');totals[item.currency]=sum;}return totals;
}
