// Keep the payment reference as a string (leading zeros are significant).
export function gcashReference(raw:string):string|null {
 const value=raw.trim().replace(/[ -]/g,'');
 return /^[0-9]{6,30}$/.test(value)?`GCASH:${value}`:null;
}
export function normalizeMobile(raw:string):string|null {
 const value=raw.trim().replace(/[ -]/g,'').replace(/^\+63/,'0').replace(/^63/,'0');
 return /^09[0-9]{9}$/.test(value)?value:null;
}
