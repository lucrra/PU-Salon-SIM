/**
 * Pure FIFO & multi-warehouse stock deduction helpers.
 * Shared between AppContext and automated tests.
 */

export const getWarehouseDeductionOrder = (productType) =>
  productType === 'retail'
    ? ['wh-retail', 'wh-main', 'wh-barber']
    : ['wh-barber', 'wh-main', 'wh-retail'];

export const computeWarehouseDeduction = (warehouseStock, product, qty) => {
  const source = Array.isArray(warehouseStock) ? warehouseStock : [];
  const qtyToDeduct = Math.max(0, Number(qty) || 0);
  if (!product || qtyToDeduct <= 0) {
    return { nextWarehouseStock: source, allocations: [], unallocated: 0 };
  }

  const order = getWarehouseDeductionOrder(product.type);
  const allocations = [];
  let remaining = qtyToDeduct;

  for (const wid of order) {
    if (remaining <= 0) break;
    const row = source.find((r) => r.warehouseId === wid && r.productId === product.id);
    if (!row || row.qty <= 0) continue;
    const take = Math.min(row.qty, remaining);
    allocations.push({ warehouseId: wid, qty: take });
    remaining -= take;
  }

  if (allocations.length === 0) {
    return { nextWarehouseStock: source, allocations, unallocated: remaining };
  }

  const nextWarehouseStock = source.map((row) => {
    const alloc = allocations.find((a) => a.warehouseId === row.warehouseId);
    if (!alloc || row.productId !== product.id) return row;
    return { ...row, qty: Math.max(0, row.qty - alloc.qty) };
  });

  return { nextWarehouseStock, allocations, unallocated: remaining };
};

export const computeFifoBatchDeduction = (batches, productId, qtyToDeduct) => {
  const source = Array.isArray(batches) ? batches : [];
  let remainingToDeduct = Math.max(0, Number(qtyToDeduct) || 0);

  const sortedBatches = [...source]
    .filter((b) => b.productId === productId && b.remainingQty > 0)
    .sort((a, b) => new Date(a.dateIn) - new Date(b.dateIn));

  const deductionsById = new Map();
  const deductedBatches = [];

  for (const batch of sortedBatches) {
    if (remainingToDeduct <= 0) break;
    const deductQty = Math.min(batch.remainingQty, remainingToDeduct);
    deductionsById.set(batch.id, deductQty);
    deductedBatches.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      qty: deductQty,
      remainingAfter: batch.remainingQty - deductQty
    });
    remainingToDeduct -= deductQty;
  }

  const nextBatches = source.map((batchItem) => {
    const deducted = deductionsById.get(batchItem.id);
    if (!deducted) return batchItem;
    return {
      ...batchItem,
      remainingQty: batchItem.remainingQty - deducted
    };
  });

  return {
    nextBatches,
    deductedBatches,
    remainingUnfulfilled: remainingToDeduct
  };
};

export const applyFifoStockDeduction = ({
  batches,
  products,
  warehouseStock,
  productId,
  qtyToDeduct,
  reference = 'POS',
  meta = {},
  nowIso = new Date().toISOString()
}) => {
  const qty = Math.max(0, Number(qtyToDeduct) || 0);
  const { nextBatches, deductedBatches, remainingUnfulfilled } = computeFifoBatchDeduction(
    batches,
    productId,
    qty
  );

  const product = (products || []).find((p) => p.id === productId);
  const nextProducts = (products || []).map((prod) => {
    if (prod.id !== productId) return prod;
    return { ...prod, currentStock: Math.max(0, (prod.currentStock || 0) - qty) };
  });

  const { nextWarehouseStock, allocations, unallocated } = computeWarehouseDeduction(
    warehouseStock,
    product || { id: productId, type: 'treatment' },
    qty
  );

  const baseMovement = {
    date: nowIso,
    productId,
    productName: product ? product.name : 'Unknown Product',
    type: 'out',
    reference,
    channel: meta.channel || 'manual',
    invoiceNo: meta.invoiceNo || null,
    customerName: meta.customerName || null,
    staffName: meta.staffName || null,
    sourceId: meta.sourceId || null,
    notes: meta.notes || `Pengurangan stok otomatis (${reference})`
  };

  const makeId = () => `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const movementRows = allocations.map((alloc) => ({
    ...baseMovement,
    id: makeId(),
    qty: alloc.qty,
    warehouseId: alloc.warehouseId
  }));

  if (unallocated > 0) {
    movementRows.push({
      ...baseMovement,
      id: makeId(),
      qty: unallocated,
      warehouseId: meta.warehouseId || null
    });
  }

  if (movementRows.length === 0 && qty > 0) {
    movementRows.push({
      ...baseMovement,
      id: makeId(),
      qty,
      warehouseId: meta.warehouseId || null
    });
  }

  return {
    nextBatches,
    nextProducts,
    nextWarehouseStock,
    movementRows,
    allocations,
    unallocated,
    deductedBatches,
    remainingUnfulfilled
  };
};
