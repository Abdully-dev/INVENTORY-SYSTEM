import type { Product, Sale, Purchase, Customer, Supplier, Tx } from './types'

export const seedProducts: Product[] = [
  { id:'p1', name:'Lenovo Laptop 14" i5 12th Gen', sku:'LAP-001', category:'Electronics', qty:42, unit:'pcs', cost:1150000, price:1850000, threshold:10, supplier:'TechWorld Ltd' },
  { id:'p2', name:'Wireless Mouse', sku:'ACC-102', category:'Accessories', qty:300, unit:'pcs', cost:18000, price:48000, threshold:50, supplier:'TechWorld Ltd' },
  { id:'p3', name:'USB-C Fast Charger 25W', sku:'ACC-104', category:'Accessories', qty:8, unit:'pcs', cost:22000, price:38000, threshold:20, supplier:'Dar Imports' },
  { id:'p4', name:'Smartphone Galaxy A15', sku:'PHN-210', category:'Electronics', qty:67, unit:'pcs', cost:420000, price:650000, threshold:15, supplier:'TechWorld Ltd' },
  { id:'p5', name:'Bluetooth Speaker X2', sku:'AUD-077', category:'Electronics', qty:120, unit:'pcs', cost:55000, price:95000, threshold:25, supplier:'Dar Imports' },
  { id:'p6', name:'Office Chair Ergonomic', sku:'FUR-033', category:'Furniture', qty:14, unit:'pcs', cost:210000, price:380000, threshold:10, supplier:'Furniture Point' },
  { id:'p7', name:'Notebook A4 (Pack of 5)', sku:'STA-501', category:'Stationery', qty:450, unit:'packs', cost:6000, price:12000, threshold:100, supplier:'Furniture Point' },
  { id:'p8', name:'Desk Lamp LED', sku:'HOM-118', category:'Home', qty:5, unit:'pcs', cost:28000, price:55000, threshold:15, supplier:'Dar Imports' },
]
export const seedSales: Sale[] = [
  { id:'s1', date:'2026-12-09', customer:'Amina Nyerere', items:2, amount:2450000, status:'Paid', method:'Bank transfer' },
  { id:'s2', date:'2026-12-08', customer:'Baraka Stores', items:14, amount:672000, status:'Paid', method:'Mobile money' },
  { id:'s3', date:'2026-12-08', customer:'Neema M.', items:1, amount:1850000, status:'Pending', method:'Credit' },
  { id:'s4', date:'2026-12-06', customer:'City Café', items:6, amount:288000, status:'Paid', method:'Card' },
  { id:'s5', date:'2026-12-04', customer:'Juma P.', items:3, amount:144000, status:'Partial', method:'Mobile money' },
]
export const seedPurchases: Purchase[] = [
  { id:'b1', date:'2026-12-07', supplier:'TechWorld Ltd', items:40, amount:8400000, status:'Paid' },
  { id:'b2', date:'2026-12-03', supplier:'Dar Imports', items:150, amount:1320000, status:'Pending' },
  { id:'b3', date:'2026-11-28', supplier:'Furniture Point', items:12, amount:4560000, status:'Partial' },
]
export const seedCustomers: Customer[] = [
  { id:'c1', name:'Amina Nyerere', email:'amina@example.com', phone:'+255 712 000 001', location:'Dar es Salaam', balance:0, spent:5250000, orders:18 },
  { id:'c2', name:'Baraka Stores', email:'sales@baraka.co.tz', phone:'+255 713 000 002', location:'Arusha', balance:672000, spent:8910000, orders:26 },
  { id:'c3', name:'Neema Mwanga', email:'neema@example.com', phone:'+255 754 000 003', location:'Mwanza', balance:1850000, spent:2400000, orders:4 },
  { id:'c4', name:'City Café', email:'orders@citycafe.tz', phone:'+255 712 000 004', location:'Dar es Salaam', balance:0, spent:1100000, orders:9 },
]
export const seedSuppliers: Supplier[] = [
  { id:'u1', name:'TechWorld Ltd', contact:'Peter Kimaro', email:'orders@techworld.co.tz', phone:'+255 712 100 001', balance:1200000, orders:14, since:'2023' },
  { id:'u2', name:'Dar Imports', contact:'Sarah Lema', email:'sarah@darimports.co.tz', phone:'+255 713 100 002', balance:0, orders:22, since:'2022' },
  { id:'u3', name:'Furniture Point', contact:'David Mollel', email:'david@furniturepoint.tz', phone:'+255 754 100 003', balance:4560000, orders:7, since:'2024' },
]
export const seedTx: Tx[] = [
  { id:'t1', date:'2026-12-09', desc:'Sale INV-1042 — Amina Nyerere', account:'Sales revenue', type:'Income', amount:2450000, status:'Cleared' },
  { id:'t2', date:'2026-12-08', desc:'Sale INV-1041 — Baraka Stores', account:'Sales revenue', type:'Income', amount:2880000, status:'Cleared' },
  { id:'t3', date:'2026-12-07', desc:'Purchase PO-088 — TechWorld Ltd', account:'Inventory', type:'Expense', amount:8400000, status:'Cleared' },
  { id:'t4', date:'2026-12-06', desc:'Sale INV-1040 — Neema Mwanga', account:'Sales revenue', type:'Income', amount:1850000, status:'Cleared' },
  { id:'t5', date:'2026-12-05', desc:'Rent — Kariakoo branch', account:'Operating expenses', type:'Expense', amount:1200000, status:'Cleared' },
  { id:'t6', date:'2026-12-03', desc:'Sale INV-1039 — City Café', account:'Sales revenue', type:'Income', amount:1450000, status:'Cleared' },
  { id:'t7', date:'2026-12-01', desc:'Salaries — November', account:'Payroll', type:'Expense', amount:2400000, status:'Cleared' },
  { id:'t8', date:'2026-11-30', desc:'Sale INV-1036 — Amina Nyerere', account:'Sales revenue', type:'Income', amount:2100000, status:'Cleared' },
  { id:'t9', date:'2026-11-28', desc:'Transport & utilities', account:'Operating expenses', type:'Expense', amount:480000, status:'Cleared' },
]
export const isOpex = (t: Tx) => t.type === 'Expense' && t.account !== 'Inventory'
export const activity = [
  { icon:'sale', title:'Sale INV-1042 recorded', meta:'TSh 2,450,000 · 12 min ago' },
  { icon:'stock', title:'Low stock: USB-C Charger', meta:'8 remaining · threshold 20' },
  { icon:'purchase', title:'Purchase PO-087 received', meta:'TechWorld Ltd · 2 hrs ago' },
  { icon:'pay', title:'Customer payment received', meta:'TSh 672,000 · yesterday' },
]
export const fmt = (n:number, cur='TSh') => `${cur} ${Math.round(n).toLocaleString('en-US')}`
export const stockStatus = (p:Product) => p.qty===0 ? 'Out of stock' : p.qty<=p.threshold ? 'Low stock' : 'In stock'
export const countries = ['Tanzania','Kenya','Uganda','Rwanda','Burundi','Nigeria','South Africa','United Kingdom','United States','Other']
export const currencies: Record<string,string> = { Tanzania:'TSh', Kenya:'KES', Uganda:'UGX', Rwanda:'RWF', Burundi:'BIF', Nigeria:'NGN', 'South Africa':'ZAR', 'United Kingdom':'GBP', 'United States':'USD', Other:'USD' }
export const businessTypes = ['Retail','Wholesale','Supermarket','Pharmacy','Electronics','Hardware','Clothing','Other']
