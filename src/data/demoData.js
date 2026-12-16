const dateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const daysFromToday = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date;
};

export const createDemoData = () => {
  const staff = [
    { id: 'demo-staff-1', name: 'Alya Pratama', role: 'Senior Stylist', specialty: 'Hair Cut & Styling', status: 'available', todayServed: 4, rating: 4.9 },
    { id: 'demo-staff-2', name: 'Raka Wijaya', role: 'Barber', specialty: 'Modern Cut & Grooming', status: 'busy', todayServed: 3, rating: 4.8 }
  ];
  const services = [
    { id: 'demo-service-1', code: 'DEMO-01', name: 'Signature Haircut', category: 'Hair Cut', price: 65000, duration: 45, description: 'Simulasi layanan potong dan styling.', materials: [] },
    { id: 'demo-service-2', code: 'DEMO-02', name: 'Relaxing Hair Spa', category: 'Treatment', price: 125000, duration: 60, description: 'Simulasi perawatan rambut dan relaksasi.', materials: [] },
    { id: 'demo-service-3', code: 'DEMO-03', name: 'Color & Style', category: 'Coloring', price: 185000, duration: 90, description: 'Simulasi pewarnaan dan penataan rambut.', materials: [] }
  ];
  const customers = [
    { id: 'demo-customer-1', name: 'Nadia Contoh', tier: 'Silver', birthday: '1995-05-12', totalSpent: 650000, visits: 8 },
    { id: 'demo-customer-2', name: 'Dimas Sampel', tier: 'Gold', birthday: '1992-09-24', totalSpent: 1250000, visits: 14 },
    { id: 'demo-customer-3', name: 'Salsa Simulasi', tier: 'Standard', birthday: '1998-02-08', totalSpent: 240000, visits: 3 }
  ];
  const transactions = Array.from({ length: 7 }, (_, index) => {
    const service = services[index % services.length];
    const date = daysFromToday(-index);
    const staffMember = staff[index % staff.length];
    const customer = customers[index % customers.length];
    return {
      id: `demo-transaction-${index + 1}`,
      invoiceNo: `DEMO-${String(index + 1).padStart(4, '0')}`,
      date: `${dateKey(date)}T${String(10 + (index % 8)).padStart(2, '0')}:30:00`,
      customerId: customer.id,
      customerName: customer.name,
      staffId: staffMember.id,
      staffName: staffMember.name,
      items: [{ id: service.id, name: service.name, type: 'service', price: service.price, qty: 1 }],
      subtotal: service.price,
      discount: 0,
      total: service.price,
      paymentMethod: index % 2 ? 'qris' : 'cash',
      paymentStatus: 'paid'
    };
  });
  const today = dateKey(new Date());
  const appointments = [
    { id: 'demo-appointment-1', code: 'DEMO-APT-001', type: 'online', date: today, time: '13:00', startTime: '13:00', endTime: '13:45', totalAmount: 65000, customerName: 'Nadia Contoh', serviceNames: ['Signature Haircut'], staffId: staff[0].id, staffName: staff[0].name, status: 'confirmed' },
    { id: 'demo-appointment-2', code: 'DEMO-APT-002', type: 'walk-in', date: today, time: '15:00', startTime: '15:00', endTime: '16:00', totalAmount: 125000, customerName: 'Dimas Sampel', serviceNames: ['Relaxing Hair Spa'], staffId: staff[1].id, staffName: staff[1].name, status: 'pending' }
  ];
  const finances = transactions.map((transaction, index) => ({
    id: `demo-finance-${index + 1}`,
    type: 'income',
    category: 'Transaksi POS',
    description: `Pemasukan simulasi ${transaction.invoiceNo}`,
    amount: transaction.total,
    date: transaction.date.slice(0, 10),
    paymentMethod: transaction.paymentMethod,
    referenceId: transaction.id
  }));
  const periodMonth = today.slice(0, 7);

  return {
    ownerProfile: { name: 'Pengelola Demo', label: 'Akun Demo', avatar: '' },
    sheetsConfig: { sheetUrl: '', webhookUrl: '', autoSync: false, lastSyncedAt: null },
    payrollRecords: [
      {
        id: 'demo-payroll-1',
        staffId: staff[0].id,
        staffName: staff[0].name,
        periodMonth,
        baseSalary: 1500000,
        commissionAmount: 125000,
        bonusAmount: 0,
        deductionAmount: 0,
        totalPaid: 1625000,
        paidAt: `${today}T09:00:00`,
        paidDate: today,
        notes: 'Pembayaran gaji simulasi'
      }
    ],
    currentShift: null,
    shiftRecords: [],
    staff,
    services,
    priceCategoryImages: {},
    products: [
      { id: 'demo-product-1', sku: 'DEMO-RET-001', name: 'Daily Styling Cream', type: 'retail', category: 'Hair Care', unit: 'pcs', buyPrice: 30000, sellPrice: 50000, currentStock: 18, minStock: 5 },
      { id: 'demo-product-2', sku: 'DEMO-RET-002', name: 'Botanical Hair Mask', type: 'retail', category: 'Hair Care', unit: 'pcs', buyPrice: 45000, sellPrice: 75000, currentStock: 3, minStock: 5 }
    ],
    batches: [],
    customers,
    appointments,
    transactions,
    finances,
    suppliers: [],
    pos: [],
    finances: [],
    movements: [],
    warehouses: [],
    warehouseStock: [],
    requisitions: [],
    goodsReceipts: [],
    stockTransfers: [],
    stockAdjustments: [],
    purchaseReturns: []
  };
};
