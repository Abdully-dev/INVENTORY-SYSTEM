import type { Product, Tx } from './types'

// Business records now come from the backend API (see context/AppContext).
// This module only holds pure formatting helpers and static option lists.
export const isOpex = (t: Tx) => t.type === 'Expense' && t.account !== 'Inventory'
export const fmt = (n:number, cur='TSh') => `${cur} ${Math.round(n).toLocaleString('en-US')}`
export const stockStatus = (p:Product) => p.qty===0 ? 'Out of stock' : p.qty<=p.threshold ? 'Low stock' : 'In stock'
export const countries = ['Tanzania','Kenya','Uganda','Rwanda','Burundi','Nigeria','South Africa','United Kingdom','United States','Other']
export const currencies: Record<string,string> = { Tanzania:'TSh', Kenya:'KES', Uganda:'UGX', Rwanda:'RWF', Burundi:'BIF', Nigeria:'NGN', 'South Africa':'ZAR', 'United Kingdom':'GBP', 'United States':'USD', Other:'USD' }
export const businessTypes = ['Retail','Wholesale','Supermarket','Pharmacy','Electronics','Hardware','Clothing','Other']
