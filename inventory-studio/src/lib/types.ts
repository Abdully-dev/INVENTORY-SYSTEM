export type Role = 'Owner' | 'Accountant' | 'Inventory manager' | 'Employee'
// `categoryId`, `customerId`, `supplierId`, `paid` and `reference` mirror backend
// identifiers/fields needed for API calls; they are public IDs, not secrets.
export interface Product { id:string; name:string; sku:string; category:string; qty:number; unit:string; cost:number; price:number; threshold:number; supplier:string; categoryId?: string | null }
export interface SalePayment { amount:number; method:string; createdAt:string; type:'payment'|'refund' }
export interface Sale { id:string; date:string; createdAt?:string; customer:string; items:number; amount:number; cogs?:number; status:'Paid'|'Pending'|'Partial'|'Cancelled'; method:string; paid?:number; payments?:SalePayment[]; customerId?:string; reference?:string }
export interface Purchase { id:string; date:string; supplier:string; items:number; amount:number; status:'Paid'|'Pending'|'Partial'; paid?:number; supplierId?:string; reference?:string }
export interface Customer { id:string; name:string; email:string; phone:string; location:string; balance:number; spent:number; orders:number }
export interface Supplier { id:string; name:string; contact:string; email:string; phone:string; balance:number; orders:number; since:string }
export interface Business { name:string; type:string; country:string; currency:string }
export interface Tx { id:string; date:string; desc:string; account:string; type:'Income'|'Expense'; amount:number; status:string; saleId?:string }
export interface Expense { id:string; date:string; createdAt?:string; description:string; category:string; amount:number }
export interface AccountingSummary { todaySales:number; grossRevenue:number; totalRevenue:number; totalRefunds:number; totalCogs:number; totalPurchases:number; totalExpenses:number; netProfit:number; stockValuation:number }
export interface StockLocation { id:string; name:string; address?:string | null }
