import { getCustomerPoints, pointsForAmount, resolveTier } from './loyalty.js';
import { applyFifoStockDeduction } from './inventoryFifo.js';

/**
 * Pure POS pricing, cash calculation, and checkout execution engine.
 * Shared between AppContext and automated tests.
 */

export const calculateCartTotals = ({ items = [], discountPercent = 0, customDiscount = 0 }) => {
  const subtotal = items.reduce((sum, item) => {
    const price = Math.max(0, Number(item.price) || 0);
    const qty = Math.max(0, Number(item.qty) || 0);
    return sum + price * qty;
  }, 0);

  const pct = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  const pctDiscount = Math.round((subtotal * pct) / 100);
  const flatDiscount = Math.max(0, Number(customDiscount) || 0);
  const discount = Math.min(subtotal, pctDiscount + flatDiscount);
  const total = Math.max(0, subtotal - discount);

  return { subtotal, discount, total };
};

export const calculateCashPayment = ({ total, cashGiven }) => {
  const due = Math.max(0, Number(total) || 0);
  const paid = Math.max(0, Number(cashGiven) || 0);
  const isValid = paid >= due;
  return {
    isValid,
    change: isValid ? paid - due : 0,
    shortfall: isValid ? 0 : due - paid
  };
};

export const executePosCheckout = ({
  state,
  payload,
  nowIso = new Date().toISOString(),
  invoiceNo
}) => {
  const {
    appointmentId,
    customerId,
    customerName,
    staffId,
    staffName,
    items = [],
    subtotal,
    discount = 0,
    discountReason = '',
    total,
    paymentMethod = 'cash',
    cashGiven,
    change,
    notes
  } = payload;

  const finalInvoiceNo =
    invoiceNo ||
    `INV-${nowIso.slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
  const todayDate = nowIso.slice(0, 10);

  const customers = state.customers || [];
  const existingCustomer = customerId ? customers.find((c) => c.id === customerId) : null;
  const pointsEarned = existingCustomer ? pointsForAmount(total) : 0;
  const tierBefore = existingCustomer ? existingCustomer.tier || 'Standard' : null;
  const tierAfter = existingCustomer
    ? resolveTier((existingCustomer.totalSpent || 0) + total, tierBefore)
    : null;
  const tierUpgraded = Boolean(tierBefore && tierAfter && tierAfter !== tierBefore);

  const newTransaction = {
    id: `trx-${Date.now()}`,
    invoiceNo: finalInvoiceNo,
    date: nowIso,
    customerId,
    customerName: customerName || 'Pelanggan Umum (Walk-in)',
    staffId,
    staffName,
    items,
    subtotal,
    discount: discount || 0,
    discountReason,
    total,
    paymentMethod,
    paymentStatus: 'paid',
    cashGiven: Number(cashGiven) || total,
    change: Number(change) || 0,
    pointsEarned,
    tierBefore,
    tierAfter,
    tierUpgraded,
    notes: notes || 'Transaksi kasir selesai'
  };

  let nextBatches = state.batches || [];
  let nextProducts = state.products || [];
  let nextWarehouseStock = state.warehouseStock || [];
  const allNewMovements = [];
  const services = state.services || [];

  for (const item of items) {
    if (item.type === 'product') {
      const res = applyFifoStockDeduction({
        batches: nextBatches,
        products: nextProducts,
        warehouseStock: nextWarehouseStock,
        productId: item.id,
        qtyToDeduct: item.qty,
        reference: finalInvoiceNo,
        nowIso,
        meta: {
          channel: 'pos',
          invoiceNo: finalInvoiceNo,
          customerName: newTransaction.customerName,
          staffName,
          sourceId: newTransaction.id,
          notes: `Penjualan POS ${finalInvoiceNo} • ${newTransaction.customerName}`
        }
      });
      nextBatches = res.nextBatches;
      nextProducts = res.nextProducts;
      nextWarehouseStock = res.nextWarehouseStock;
      allNewMovements.push(...res.movementRows);
    } else if (item.type === 'service') {
      const service = services.find((s) => s.id === item.id);
      if (service && Array.isArray(service.materials)) {
        for (const mat of service.materials) {
          const res = applyFifoStockDeduction({
            batches: nextBatches,
            products: nextProducts,
            warehouseStock: nextWarehouseStock,
            productId: mat.productId,
            qtyToDeduct: mat.qty * item.qty,
            reference: `${finalInvoiceNo} (${service.name})`,
            nowIso,
            meta: {
              channel: 'pos',
              invoiceNo: finalInvoiceNo,
              customerName: newTransaction.customerName,
              staffName,
              sourceId: newTransaction.id,
              notes: `Pemakaian bahan ${service.name} • ${finalInvoiceNo}`
            }
          });
          nextBatches = res.nextBatches;
          nextProducts = res.nextProducts;
          nextWarehouseStock = res.nextWarehouseStock;
          allNewMovements.push(...res.movementRows);
        }
      }
    }
  }

  const newFinanceRecord = {
    id: `fin-${Date.now()}`,
    type: 'income',
    category: 'POS Sales',
    description: `Pendapatan POS #${finalInvoiceNo} (${items.length} item) - ${newTransaction.customerName}`,
    amount: total,
    date: todayDate,
    paymentMethod: paymentMethod === 'qris' ? 'QRIS' : 'Tunai',
    referenceId: newTransaction.id
  };

  const nextCustomers = customerId
    ? customers.map((c) => {
        if (c.id !== customerId) return c;
        const nextSpent = (c.totalSpent || 0) + total;
        const currentTier = c.tier || 'Standard';
        return {
          ...c,
          visitCount: (c.visitCount || 0) + 1,
          totalSpent: nextSpent,
          loyaltyPoints: getCustomerPoints(c) + pointsEarned,
          tier: resolveTier(nextSpent, currentTier),
          lastVisit: todayDate,
          lastTransactionId: newTransaction.id,
          lastInvoiceNo: finalInvoiceNo
        };
      })
    : customers;

  const nextAppointments = appointmentId
    ? (state.appointments || []).map((apt) =>
        apt.id === appointmentId ? { ...apt, status: 'completed' } : apt
      )
    : state.appointments || [];

  return {
    newTransaction,
    newFinanceRecord,
    nextBatches,
    nextProducts,
    nextWarehouseStock,
    nextMovements: [...allNewMovements, ...(state.movements || [])],
    nextCustomers,
    nextAppointments,
    nextTransactions: [newTransaction, ...(state.transactions || [])],
    nextFinancialRecords: [newFinanceRecord, ...(state.financialRecords || [])]
  };
};
