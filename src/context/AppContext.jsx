import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  SALON_PROFILE,
  INITIAL_STAFF,
  INITIAL_SERVICES,
  INITIAL_PRODUCTS,
  INITIAL_BATCHES,
  INITIAL_CUSTOMERS,
  INITIAL_APPOINTMENTS,
  INITIAL_TRANSACTIONS,
  INITIAL_SUPPLIERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_FINANCIAL_RECORDS,
  INITIAL_INVENTORY_MOVEMENTS,
  INITIAL_WAREHOUSES,
  INITIAL_WAREHOUSE_STOCK,
  INITIAL_REQUISITIONS,
  INITIAL_GOODS_RECEIPTS,
  INITIAL_STOCK_TRANSFERS,
  INITIAL_STOCK_ADJUSTMENTS,
  INITIAL_PURCHASE_RETURNS
} from '../data/initialData';
import { getCustomerPoints, pointsForAmount, resolveTier } from '../utils/loyalty';
import { canRoleAccessTab, DEMO_ROLE_PROFILES, isDemoRole } from '../utils/authSecurity';
import { applyFifoStockDeduction, computeWarehouseDeduction } from '../utils/inventoryFifo';
import { executePosCheckout } from '../utils/posEngine';
import { createDemoData } from '../data/demoData';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  // Helper to load and save to localStorage
  const loadState = (key, fallback) => {
    try {
      const saved = localStorage.getItem(`pu_salon_${key}`);
      return saved ? JSON.parse(saved) : fallback;
    } catch (e) {
      console.error(`Error loading ${key}`, e);
      return fallback;
    }
  };

  // Sesi autentikasi disimpan di sessionStorage: hilang saat tab/browser ditutup
  // sehingga sesi tidak tertinggal tanpa batas waktu di perangkat bersama.
  const loadSession = (key, fallback) => {
    try {
      const saved = sessionStorage.getItem(`pu_salon_${key}`);
      return saved ? JSON.parse(saved) : fallback;
    } catch (e) {
      console.error(`Error loading session ${key}`, e);
      return fallback;
    }
  };

  // Gabungkan data tersimpan dengan entri baru dari data awal (tanpa menghapus data pengguna)
  const loadMergedState = (key, defaults) => {
    const saved = loadState(key, null);
    if (!Array.isArray(saved)) return defaults;
    const savedIds = new Set(saved.map(item => item.id));
    return [...saved, ...defaults.filter(item => !savedIds.has(item.id))];
  };

  const [staff, setStaff] = useState(() => loadState('staff', INITIAL_STAFF));
  const [services, setServices] = useState(() => loadState('services', INITIAL_SERVICES));
  // Gambar kustom per kategori buku menu (menimpa gambar bawaan price list).
  const [priceCategoryImages, setPriceCategoryImages] = useState(() => loadState('priceCategoryImages', {}));
  const [products, setProducts] = useState(() => loadMergedState('products', INITIAL_PRODUCTS));
  const [batches, setBatches] = useState(() => loadMergedState('batches', INITIAL_BATCHES));
  const [customers, setCustomers] = useState(() => loadState('customers', INITIAL_CUSTOMERS));
  const [appointments, setAppointments] = useState(() => loadState('appointments', INITIAL_APPOINTMENTS));
  const [transactions, setTransactions] = useState(() => loadState('transactions', INITIAL_TRANSACTIONS));
  const [suppliers, setSuppliers] = useState(() => loadState('suppliers', INITIAL_SUPPLIERS));
  const [purchaseOrders, setPurchaseOrders] = useState(() => loadState('pos', INITIAL_PURCHASE_ORDERS));
  const [financialRecords, setFinancialRecords] = useState(() => loadState('finances', INITIAL_FINANCIAL_RECORDS));
  const [movements, setMovements] = useState(() => loadState('movements', INITIAL_INVENTORY_MOVEMENTS));

  // SCM state
  const [warehouses, setWarehouses] = useState(() => loadState('warehouses', INITIAL_WAREHOUSES));
  const [warehouseStock, setWarehouseStock] = useState(() => loadMergedState('warehouseStock', INITIAL_WAREHOUSE_STOCK));
  const warehouseStockRef = useRef(warehouseStock);
  const [requisitions, setRequisitions] = useState(() => loadState('requisitions', INITIAL_REQUISITIONS));
  const [goodsReceipts, setGoodsReceipts] = useState(() => loadState('goodsReceipts', INITIAL_GOODS_RECEIPTS));
  const [stockTransfers, setStockTransfers] = useState(() => loadState('stockTransfers', INITIAL_STOCK_TRANSFERS));
  const [stockAdjustments, setStockAdjustments] = useState(() => loadState('stockAdjustments', INITIAL_STOCK_ADJUSTMENTS));
  const [purchaseReturns, setPurchaseReturns] = useState(() => loadState('purchaseReturns', INITIAL_PURCHASE_RETURNS));

  // Current User Role: 'owner' | 'admin' | 'staff'
  // Fallback ke hak terendah ('staff') agar sesi tanpa role tidak otomatis jadi Owner.
  const [userRole, setUserRole] = useState('staff');
  const [activeStaffId, setActiveStaffId] = useState(() => loadSession('activeStaffId', 'stf-1'));

  // Profil Owner — dapat diubah sendiri oleh akun Owner
  const [ownerProfile, setOwnerProfile] = useState(() => loadState('ownerProfile', {
    name: 'Yuni Puspita',
    email: 'owner@pusalon.co.id',
    phone: '0812-3456-7890',
    label: 'Owner / Pemilik',
    avatar: ''
  }));

  // Autentikasi (simulasi JWT login)
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Active navigation tab
  const [activeTab, setActiveTab] = useState('dashboard');

  // Pending POS Cart (used when converting appointment to POS)
  const [initialPOSCart, setInitialPOSCart] = useState(null);

  // Active receipt modal
  const [activeReceipt, setActiveReceipt] = useState(null);

  // Google Sheets sync config (disimpan lokal di perangkat)
  const [sheetsConfig, setSheetsConfig] = useState(() => loadState('sheets_config', {
    sheetUrl: '',
    webhookUrl: '',
    autoSync: true,
    lastSyncedAt: null
  }));
  const [sheetsSyncing, setSheetsSyncing] = useState(false);

  // Payroll & Shift Kasir state (disimpan lokal di perangkat)
  const [payrollRecords, setPayrollRecords] = useState(() => loadState('payroll_records', []));
  const [currentShift, setCurrentShift] = useState(() => loadState('current_shift', null));
  const [shiftRecords, setShiftRecords] = useState(() => loadState('shift_records', []));

  // Security & Access Control state (disimpan lokal di perangkat)

  // Cloudflare D1 sync state
  const [dbStatus, setDbStatus] = useState('offline'); // 'connecting' | 'connected' | 'offline'
  const dbHydratedRef = useRef(false);
  // Session marker only; the HttpOnly cookie is never exposed to JavaScript.
  const [authToken, setAuthToken] = useState(() => loadSession('hasSession', false));
  const authTokenRef = useRef(authToken);

  // Notifications / Toast
  const [toast, setToast] = useState(null);

  const showToast = (type, title, message) => {
    setToast({ id: Date.now(), type, title, message });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  useEffect(() => { authTokenRef.current = authToken; }, [authToken]);

  const authHeaders = (extra = {}) => extra;


  // Sinkronkan satu key ke D1 hanya setelah hidrasi selesai & token tersedia.
  const syncKeyToD1 = (key, value) => {
    if (isDemoMode || !dbHydratedRef.current || !authTokenRef.current || !['owner', 'admin'].includes(userRole)) return;
    fetch(`/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: authHeaders({
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID()
      }),
      body: JSON.stringify({ value })
    }).then(async (response) => {
      if (response.ok) return;
      const result = await response.json().catch(() => ({}));
      showToast('error', 'Sinkronisasi Gagal', result?.error || `Server menolak perubahan (${response.status}).`);
    }).catch(() => {
      showToast('error', 'Server Tidak Terjangkau', 'Perubahan lokal belum tersimpan di database.');
    });
  };

  // Kirim operasi atomik ke endpoint relasional D1 (transaksi, booking, stok).
  const postApi = (path, method, body, idempotencyKey = crypto.randomUUID()) => {
    if (isDemoMode || !dbHydratedRef.current || !authTokenRef.current) return;
    fetch(path, {
      method,
      headers: authHeaders({
        'Content-Type': 'application/json',
        'Idempotency-Key': String(idempotencyKey)
      }),
      body: JSON.stringify(body)
    }).then(async (response) => {
      if (response.ok) return;
      const result = await response.json().catch(() => ({}));
      showToast(
        'error',
        response.status === 409 ? 'Operasi Ditolak' : 'Sinkronisasi Gagal',
        result?.error || `Server menolak operasi (${response.status}). Periksa status sebelum mencoba lagi.`
      );
    }).catch(() => {
      showToast('error', 'Server Tidak Terjangkau', 'Perubahan lokal belum terkonfirmasi di database. Periksa koneksi sebelum mengulang operasi.');
    });
  };

  // Validate restored sessions against the server before treating them as authenticated.
  useEffect(() => {
    if (isDemoMode) {
      setCurrentUser({
        id: 'public-demo-viewer',
        email: 'demo@pusalon.co.id',
        name: 'Pengunjung Demo',
        role: 'demo'
      });
      setUserRole('demo');
      setIsAuthenticated(true);
      setAuthReady(false);
      setDbStatus('offline');
      return undefined;
    }

    if (!authToken) {
      setIsAuthenticated(false);
      setCurrentUser(null);
      setUserRole('staff');
      setAuthReady(false);
      return undefined;
    }

    let cancelled = false;
    fetch('/api/auth/me', { cache: 'no-store', headers: authHeaders() })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `Authentication API ${res.status}`);
        if (cancelled) return;
        const user = data.user;
        setCurrentUser(user);
        setUserRole(user.role);
        setActiveStaffId(user.staffId || 'stf-1');
        if (user.role === 'staff') clearManagerDataFromStaffSession();
        setIsAuthenticated(true);
        setAuthReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setAuthToken(null);
        setCurrentUser(null);
        setUserRole('staff');
        setIsAuthenticated(false);
        setAuthReady(false);
      });

    return () => { cancelled = true; };
  }, [authToken, isDemoMode]);

  // Hidrasi dari D1 hanya setelah token server tervalidasi.
  // Catatan: role & activeStaffId tidak ikut disinkronkan (khusus sesi perangkat).
  useEffect(() => {
    if (isDemoMode || !authToken || !authReady) {
      dbHydratedRef.current = false;
      setDbStatus('offline');
      return undefined;
    }

    let cancelled = false;
    const hydrateFromD1 = async () => {
      setDbStatus('connecting');
      try {
        const res = await fetch('/api/state', {
          cache: 'no-store',
          headers: authHeaders()
        });
        if (!res.ok) throw new Error(`D1 API ${res.status}`);
        const data = await res.json();
        if (cancelled) return;

        const remoteState = data?.state || {};
        const canSeed = userRole === 'owner' || userRole === 'admin';
        if (Object.keys(remoteState).length === 0 && canSeed) {
          const seedResponse = await fetch('/api/state/bulk', {
            method: 'POST',
            headers: authHeaders({
              'Content-Type': 'application/json',
              'Idempotency-Key': crypto.randomUUID()
            }),
            body: JSON.stringify({
              entries: {
                staff,
                services,
                products,
                batches,
                customers,
                appointments,
                transactions,
                suppliers,
                pos: purchaseOrders,
                finances: financialRecords,
                movements,
                warehouses,
                warehouseStock,
                requisitions,
                goodsReceipts,
                stockTransfers,
                stockAdjustments,
                purchaseReturns,
                priceCategoryImages
              }
            })
          });
          if (!seedResponse.ok) {
            const result = await seedResponse.json().catch(() => ({}));
            throw new Error(result?.error || `D1 seed API ${seedResponse.status}`);
          }
        } else {
          if (remoteState.staff) setStaff(remoteState.staff);
          if (remoteState.services) setServices(remoteState.services);
          if (remoteState.products) setProducts(remoteState.products);
          if (remoteState.batches) setBatches(remoteState.batches);
          if (remoteState.customers) setCustomers(remoteState.customers);
          if (remoteState.appointments) setAppointments(remoteState.appointments);
          if (remoteState.transactions) setTransactions(remoteState.transactions);
          if (remoteState.suppliers) setSuppliers(remoteState.suppliers);
          if (remoteState.pos) setPurchaseOrders(remoteState.pos);
          if (remoteState.finances) setFinancialRecords(remoteState.finances);
          if (remoteState.movements) setMovements(remoteState.movements);
          if (remoteState.warehouses) setWarehouses(remoteState.warehouses);
          if (remoteState.warehouseStock) setWarehouseStock(remoteState.warehouseStock);
          if (remoteState.requisitions) setRequisitions(remoteState.requisitions);
          if (remoteState.goodsReceipts) setGoodsReceipts(remoteState.goodsReceipts);
          if (remoteState.stockTransfers) setStockTransfers(remoteState.stockTransfers);
          if (remoteState.stockAdjustments) setStockAdjustments(remoteState.stockAdjustments);
          if (remoteState.purchaseReturns) setPurchaseReturns(remoteState.purchaseReturns);
          if (remoteState.priceCategoryImages) setPriceCategoryImages(remoteState.priceCategoryImages);
        }

        if (!cancelled) {
          dbHydratedRef.current = true;
          setDbStatus('connected');
        }
      } catch {
        if (!cancelled) {
          dbHydratedRef.current = false;
          setDbStatus('offline');
        }
      }
    };

    hydrateFromD1();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, authReady, isDemoMode]);

  // Mode Privasi: default aktif. Data kontak & alamat pelanggan disamarkan.
  // Hanya Owner/Admin yang boleh menampilkan PII secara penuh.
  const [privacyMode, setPrivacyModeState] = useState(true);
  const canRevealPII = userRole === 'owner' || userRole === 'admin';

  const setPrivacyMode = (enabled) => {
    const next = Boolean(enabled);
    if (!next && !canRevealPII) {
      showToast('error', 'Akses Ditolak', 'Hanya Owner atau Admin yang dapat menampilkan data sensitif pelanggan.');
      return;
    }
    setPrivacyModeState(next);
    showToast(
      next ? 'success' : 'info',
      next ? 'Mode Privasi Aktif' : 'Data Sensitif Ditampilkan',
      next
        ? 'Nomor HP, alamat, dan tanggal lahir pelanggan kembali disamarkan.'
        : 'Pastikan layar tidak terlihat orang lain dan aktifkan kembali setelah selesai.'
    );
  };

  const persistLocalState = (key, value) => {
    if (!isDemoMode) localStorage.setItem(`pu_salon_${key}`, JSON.stringify(value));
  };

  // Bersihkan kunci sesi lama di localStorage agar tidak tertinggal di perangkat.
  useEffect(() => {
    ['role', 'activeStaffId', 'authenticated', 'currentUser'].forEach((key) => {
      localStorage.removeItem(`pu_salon_${key}`);
    });
    localStorage.removeItem('pu_salon_security_config');
    localStorage.removeItem('pu_salon_security_logs');
    sessionStorage.removeItem('pu_salon_authToken');
  }, []);

  // Sync to localStorage (offline-first) & Cloudflare D1 (saat terautentikasi)
  useEffect(() => { persistLocalState('sheets_config', sheetsConfig); }, [sheetsConfig, isDemoMode]);
  useEffect(() => { persistLocalState('payroll_records', payrollRecords); }, [payrollRecords, isDemoMode]);
  useEffect(() => { persistLocalState('current_shift', currentShift); }, [currentShift, isDemoMode]);
  useEffect(() => { persistLocalState('shift_records', shiftRecords); }, [shiftRecords, isDemoMode]);
  useEffect(() => { persistLocalState('staff', staff); syncKeyToD1('staff', staff); }, [staff, isDemoMode]);
  useEffect(() => { persistLocalState('services', services); syncKeyToD1('services', services); }, [services, isDemoMode]);
  useEffect(() => { persistLocalState('priceCategoryImages', priceCategoryImages); syncKeyToD1('priceCategoryImages', priceCategoryImages); }, [priceCategoryImages, isDemoMode]);
  useEffect(() => { persistLocalState('products', products); }, [products, isDemoMode]);
  useEffect(() => { persistLocalState('batches', batches); }, [batches, isDemoMode]);
  useEffect(() => { persistLocalState('customers', customers); syncKeyToD1('customers', customers); }, [customers, isDemoMode]);
  useEffect(() => { persistLocalState('appointments', appointments); }, [appointments, isDemoMode]);
  useEffect(() => { persistLocalState('transactions', transactions); }, [transactions, isDemoMode]);
  useEffect(() => { persistLocalState('suppliers', suppliers); syncKeyToD1('suppliers', suppliers); }, [suppliers, isDemoMode]);
  useEffect(() => { persistLocalState('pos', purchaseOrders); syncKeyToD1('pos', purchaseOrders); }, [purchaseOrders, isDemoMode]);
  useEffect(() => { persistLocalState('finances', financialRecords); syncKeyToD1('finances', financialRecords); }, [financialRecords, isDemoMode]);
  useEffect(() => { persistLocalState('movements', movements); }, [movements, isDemoMode]);
  useEffect(() => { persistLocalState('warehouses', warehouses); syncKeyToD1('warehouses', warehouses); }, [warehouses, isDemoMode]);
  useEffect(() => { persistLocalState('warehouseStock', warehouseStock); }, [warehouseStock, isDemoMode]);
  useEffect(() => { warehouseStockRef.current = warehouseStock; }, [warehouseStock]);
  useEffect(() => { persistLocalState('requisitions', requisitions); syncKeyToD1('requisitions', requisitions); }, [requisitions, isDemoMode]);
  useEffect(() => { persistLocalState('goodsReceipts', goodsReceipts); syncKeyToD1('goodsReceipts', goodsReceipts); }, [goodsReceipts, isDemoMode]);
  useEffect(() => { persistLocalState('stockTransfers', stockTransfers); syncKeyToD1('stockTransfers', stockTransfers); }, [stockTransfers, isDemoMode]);
  useEffect(() => { persistLocalState('stockAdjustments', stockAdjustments); syncKeyToD1('stockAdjustments', stockAdjustments); }, [stockAdjustments, isDemoMode]);
  useEffect(() => { persistLocalState('purchaseReturns', purchaseReturns); syncKeyToD1('purchaseReturns', purchaseReturns); }, [purchaseReturns, isDemoMode]);
  useEffect(() => { sessionStorage.setItem('pu_salon_role', JSON.stringify(userRole)); }, [userRole]);
  useEffect(() => { sessionStorage.setItem('pu_salon_activeStaffId', JSON.stringify(activeStaffId)); }, [activeStaffId]);
  useEffect(() => { sessionStorage.setItem('pu_salon_authenticated', JSON.stringify(isAuthenticated)); }, [isAuthenticated]);
  useEffect(() => { sessionStorage.setItem('pu_salon_currentUser', JSON.stringify(currentUser)); }, [currentUser]);
  useEffect(() => {
    if (authToken) sessionStorage.setItem('pu_salon_hasSession', 'true');
    else sessionStorage.removeItem('pu_salon_hasSession');
  }, [authToken]);
  useEffect(() => { persistLocalState('ownerProfile', ownerProfile); }, [ownerProfile, isDemoMode]);

  const clearManagerDataFromStaffSession = () => {
    setStaff([]);
    setProducts([]);
    setBatches([]);
    setCustomers([]);
    setAppointments([]);
    setTransactions([]);
    setSuppliers([]);
    setPurchaseOrders([]);
    setFinancialRecords([]);
    setMovements([]);
    setWarehouses([]);
    setWarehouseStock([]);
    setRequisitions([]);
    setGoodsReceipts([]);
    setStockTransfers([]);
    setStockAdjustments([]);
    setPurchaseReturns([]);
  };

  const guardedSetActiveTab = (nextTab) => {
    if (!canRoleAccessTab(userRole, nextTab)) {
      showToast('error', 'Akses Ilegal Diblokir', `Role ${userRole.toUpperCase()} tidak memiliki izin membuka menu tersebut.`);
      setActiveTab('dashboard');
      return;
    }
    setActiveTab(nextTab);
  };

  const enterDemoMode = async (requestedRole = 'owner') => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        return { success: false, message: 'Sesi server tidak dapat dibersihkan. Coba lagi.' };
      }
    } catch {
      return { success: false, message: 'Server tidak dapat dijangkau untuk memulai demo dengan aman.' };
    }

    const role = isDemoRole(requestedRole) ? requestedRole : 'owner';
    const profile = DEMO_ROLE_PROFILES[role];
    const data = createDemoData();
    dbHydratedRef.current = false;
    setAuthToken(false);
    setIsDemoMode(true);
    setCurrentUser({
      id: profile.id,
      email: profile.email,
      name: profile.name,
      label: profile.label,
      role
    });
    setUserRole(role);
    setActiveStaffId(data.staff[0]?.id || '');
    setActiveTab('dashboard');
    setIsAuthenticated(true);
    setAuthReady(false);
    setDbStatus('offline');
    setPrivacyModeState(true);
    setOwnerProfile(data.ownerProfile);
    setSheetsConfig(data.sheetsConfig);
    setPayrollRecords(data.payrollRecords);
    setCurrentShift(data.currentShift);
    setShiftRecords(data.shiftRecords);
    setSheetsSyncing(false);
    setInitialPOSCart(null);
    setActiveReceipt(null);
    setStaff(data.staff);
    setServices(data.services);
    setPriceCategoryImages(data.priceCategoryImages);
    setProducts(data.products);
    setBatches(data.batches);
    setCustomers(data.customers);
    setAppointments(data.appointments);
    setTransactions(data.transactions);
    setSuppliers(data.suppliers);
    setPurchaseOrders(data.pos);
    setFinancialRecords(data.finances);
    setMovements(data.movements);
    setWarehouses(data.warehouses);
    setWarehouseStock(data.warehouseStock);
    warehouseStockRef.current = data.warehouseStock;
    setRequisitions(data.requisitions);
    setGoodsReceipts(data.goodsReceipts);
    setStockTransfers(data.stockTransfers);
    setStockAdjustments(data.stockAdjustments);
    setPurchaseReturns(data.purchaseReturns);
    return { success: true };
  };

  const login = async ({ email, password }) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, message: data?.error || 'Email atau password tidak sesuai.' };
      }
      setIsDemoMode(false);
      setAuthToken(true);
      setCurrentUser({ ...data.user, loginAt: new Date().toISOString() });
      setUserRole(data.user.role);
      setActiveStaffId(data.user.staffId || 'stf-1');
      if (data.user.role === 'staff') clearManagerDataFromStaffSession();
      setIsAuthenticated(true);
      setAuthReady(true);
      setPrivacyModeState(true);
      showToast('success', 'Login Berhasil', `Selamat datang, ${data.user.name}!`);
      return { success: true, user: data.user };
    } catch (error) {
      return {
        success: false,
        message: 'Server autentikasi tidak dapat dijangkau. Periksa koneksi dan coba lagi.'
      };
    }
  };

  const bootstrapOwner = async ({ name, email, password, bootstrapSecret }) => {
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, bootstrapSecret })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, message: data?.error || 'Inisialisasi Owner gagal.' };
      setAuthToken(true);
      setCurrentUser({ ...data.user, loginAt: new Date().toISOString() });
      setUserRole(data.user.role);
      setIsAuthenticated(true);
      setAuthReady(true);
      showToast('success', 'Owner Dibuat', 'Akun Owner berhasil diinisialisasi.');
      return { success: true, user: data.user };
    } catch {
      return { success: false, message: 'Server autentikasi tidak dapat dijangkau.' };
    }
  };

  // Owner: perbarui profil akun sendiri (nama, foto, kontak, jabatan)
  const updateOwnerProfile = (updates) => {
    const next = { ...ownerProfile, ...updates };
    setOwnerProfile(next);
    setCurrentUser(prev => prev && prev.role === 'owner'
      ? { ...prev, name: next.name, phone: next.phone, avatar: next.avatar, label: next.label }
      : prev
    );
    showToast('success', 'Profil Owner Diperbarui', `Nama tampilan kini: ${next.name}.`);
  };

  const changeOwnPassword = async ({ currentPassword, newPassword }) => {
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', 'Password Tidak Diperbarui', data?.error || 'Permintaan ditolak.');
        return { success: false };
      }
      logout('password_changed');
      showToast('success', 'Password Diperbarui', 'Silakan masuk kembali menggunakan password baru.');
      return { success: true };
    } catch {
      showToast('error', 'Server Tidak Tersedia', 'Password tidak dapat diperbarui. Coba lagi.');
      return { success: false };
    }
  };

  const requestAuthApi = async (path, method = 'GET', body) => {
    const res = await fetch(path, {
      method,
      headers: body === undefined
        ? authHeaders()
        : authHeaders({ 'Content-Type': 'application/json' }),
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `Authentication API ${res.status}`);
    return data;
  };

  const getAuthUsers = async () => (await requestAuthApi('/api/auth/users')).users || [];
  const getSecurityAudit = async () => (await requestAuthApi('/api/auth/audit')).logs || [];
  const createAuthUser = async (user) => requestAuthApi('/api/auth/users', 'POST', user);
  const setAuthUserActive = async (id, isActive) =>
    requestAuthApi(`/api/auth/users/${encodeURIComponent(id)}`, 'PATCH', { isActive });

  const logout = (reason) => {
    const idle = reason === 'idle';
    if (isDemoMode) {
      fetch('/api/auth/logout', { method: 'POST' })
        .catch(() => {})
        .finally(() => window.location.reload());
      return;
    }
    setIsDemoMode(false);
    setIsAuthenticated(false);
    setCurrentUser(null);
    setActiveTab('dashboard');
    setPrivacyModeState(true);
    setUserRole('staff');
    setAuthToken(false);
    setAuthReady(false);
    dbHydratedRef.current = false;
    setDbStatus('offline');
    ['authenticated', 'currentUser', 'role', 'activeStaffId', 'authToken', 'hasSession'].forEach((key) => {
      sessionStorage.removeItem(`pu_salon_${key}`);
    });
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    showToast(
      'info',
      'Sesi Berakhir',
      idle
        ? 'Sesi berakhir otomatis setelah 30 menit tanpa aktivitas. Silakan masuk kembali.'
        : 'Anda telah keluar dari sistem dengan aman.'
    );
  };

  // Auto-logout setelah 30 menit tanpa aktivitas pengguna.
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const IDLE_LIMIT_MS = 30 * 60 * 1000;
    let timerId;

    const resetTimer = () => {
      clearTimeout(timerId);
      timerId = setTimeout(() => logout('idle'), IDLE_LIMIT_MS);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((eventName) => window.addEventListener(eventName, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timerId);
      events.forEach((eventName) => window.removeEventListener(eventName, resetTimer));
    };
  }, [isAuthenticated]);

  // Reset to demo data
  const resetAllData = () => {
    if (isDemoMode) {
      showToast('info', 'Mode Demo', 'Muat ulang sesi untuk mengembalikan seluruh data simulasi.');
      return;
    }
    setStaff(INITIAL_STAFF);
    setOwnerProfile({
      name: 'Yuni Puspita',
      email: 'owner@pusalon.co.id',
      phone: '0812-3456-7890',
      label: 'Owner / Pemilik',
      avatar: ''
    });
    setServices(INITIAL_SERVICES);
    setProducts(INITIAL_PRODUCTS);
    setBatches(INITIAL_BATCHES);
    setCustomers(INITIAL_CUSTOMERS);
    setAppointments(INITIAL_APPOINTMENTS);
    setTransactions(INITIAL_TRANSACTIONS);
    setSuppliers(INITIAL_SUPPLIERS);
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setFinancialRecords(INITIAL_FINANCIAL_RECORDS);
    setMovements(INITIAL_INVENTORY_MOVEMENTS);
    setWarehouses(INITIAL_WAREHOUSES);
    setWarehouseStock(INITIAL_WAREHOUSE_STOCK);
    setRequisitions(INITIAL_REQUISITIONS);
    setGoodsReceipts(INITIAL_GOODS_RECEIPTS);
    setStockTransfers(INITIAL_STOCK_TRANSFERS);
    setStockAdjustments(INITIAL_STOCK_ADJUSTMENTS);
    setPurchaseReturns(INITIAL_PURCHASE_RETURNS);

    // Sinkronkan reset ke D1 (hanya jika terautentikasi). Worker menolak
    // permintaan dari role Staf.
    if (authTokenRef.current) {
      fetch('/api/state/reset', {
        method: 'POST',
        headers: authHeaders({
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID()
        }),
        body: JSON.stringify({
          entries: {
            staff: INITIAL_STAFF,
            services: INITIAL_SERVICES,
            products: INITIAL_PRODUCTS,
            batches: INITIAL_BATCHES,
            customers: INITIAL_CUSTOMERS,
            appointments: INITIAL_APPOINTMENTS,
            transactions: INITIAL_TRANSACTIONS,
            suppliers: INITIAL_SUPPLIERS,
            pos: INITIAL_PURCHASE_ORDERS,
            finances: INITIAL_FINANCIAL_RECORDS,
            movements: INITIAL_INVENTORY_MOVEMENTS,
            warehouses: INITIAL_WAREHOUSES,
            warehouseStock: INITIAL_WAREHOUSE_STOCK,
            requisitions: INITIAL_REQUISITIONS,
            goodsReceipts: INITIAL_GOODS_RECEIPTS,
            stockTransfers: INITIAL_STOCK_TRANSFERS,
            stockAdjustments: INITIAL_STOCK_ADJUSTMENTS,
            purchaseReturns: INITIAL_PURCHASE_RETURNS
          }
        })
      }).then(async (response) => {
        if (response.ok) return;
        const result = await response.json().catch(() => ({}));
        showToast('error', 'Reset Database Gagal', result?.error || `Server menolak reset (${response.status}).`);
      }).catch(() => {
        showToast('error', 'Server Tidak Terjangkau', 'Reset lokal selesai, tetapi database server belum diperbarui.');
      });
    }

    showToast('info', 'Data Direset', 'Semua data contoh PU Salon & Barbershop telah dikembalikan ke awal.');
  };

  // 1. Operating Hours & Schedule Helpers
  const checkOperatingHours = (dateStr, timeStr) => {
    // Senin: 11:00 - 16:00 (last order 15:00) · Selasa - Minggu: 11:00 - 21:00 (last order 20:00)
    const day = new Date(dateStr).getDay(); // 0: Minggu, 1: Senin, ...
    const isMonday = day === 1;

    const [h, m] = timeStr.split(':').map(Number);
    const timeInMins = h * 60 + m;

    const open = 11 * 60;
    const close = isMonday ? 16 * 60 : 21 * 60;
    const lastOrder = isMonday ? 15 * 60 : 20 * 60;

    if (timeInMins < open || timeInMins > close) {
      return {
        valid: false,
        message: isMonday
          ? 'Hari Senin jam operasional adalah 11:00 - 16:00 (Last order 15:00)'
          : 'Jam operasional Selasa-Minggu adalah 11:00 - 21:00 (Last order 20:00)',
      };
    }
    if (timeInMins > lastOrder) {
      return {
        valid: false,
        message: isMonday
          ? 'Last order untuk hari Senin adalah pukul 15:00'
          : 'Last order untuk hari ini adalah pukul 20:00',
      };
    }
    return { valid: true };
  };

  // Check Overlap for Staff
  const checkStaffAvailability = (staffId, dateStr, startTime, endTime, excludeAppointmentId = null) => {
    const existing = appointments.filter(apt => 
      apt.staffId === staffId &&
      apt.date === dateStr &&
      apt.status !== 'cancelled' &&
      apt.id !== excludeAppointmentId
    );

    const toMins = (t) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };

    const newStart = toMins(startTime);
    const newEnd = toMins(endTime);

    for (const apt of existing) {
      const aptStart = toMins(apt.startTime);
      const aptEnd = toMins(apt.endTime);
      // Overlap if newStart < aptEnd and newEnd > aptStart
      if (newStart < aptEnd && newEnd > aptStart) {
        return { available: false, conflictingWith: apt };
      }
    }
    return { available: true };
  };

  // Owner: perbarui profil staf (nama, foto, kontak, komisi, status)
  const updateStaff = (staffId, updates) => {
    setStaff(prev => prev.map(s => {
      if (s.id !== staffId) return s;
      const nextCommission = updates.commissionRate !== undefined
        ? Math.min(1, Math.max(0, Number(updates.commissionRate) || 0))
        : s.commissionRate;
      return { ...s, ...updates, commissionRate: nextCommission };
    }));
    showToast('success', 'Profil Staf Diperbarui', `Data ${updates.name || 'staf'} berhasil disimpan.`);
  };

  const addStaff = (staffData) => {
    if (userRole !== 'owner') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner yang dapat menambah staf baru.');
      return { success: false };
    }
    const name = String(staffData.name || '').trim();
    if (!name) {
      showToast('error', 'Data Belum Lengkap', 'Nama staf wajib diisi.');
      return { success: false };
    }
    const newMember = {
      id: `stf-${Date.now()}`,
      name,
      role: String(staffData.role || 'Stylist / Barber').trim(),
      specialty: String(staffData.specialty || 'Haircut & Styling').trim(),
      phone: String(staffData.phone || '').trim(),
      email: String(staffData.email || '').trim(),
      avatar: String(staffData.avatar || '').trim(),
      status: staffData.status || 'available',
      commissionRate: Math.min(1, Math.max(0, Number(staffData.commissionRate) || 0.12)),
      todayServed: 0,
      rating: 5.0
    };
    setStaff(prev => [...prev, newMember]);
    showToast('success', 'Staf Ditambahkan', `${name} telah terdaftar sebagai staf aktif.`);
    return { success: true, staff: newMember };
  };

  // Owner / Admin: tambah, ubah, hapus layanan salon asli (terhubung ke Booking & POS)
  const addService = (svcData) => {
    if (userRole !== 'owner' && userRole !== 'admin') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner atau Admin yang dapat menambah layanan.');
      return { success: false };
    }
    const name = String(svcData.name || '').trim();
    const price = Math.max(0, Number(svcData.price) || 0);
    if (!name || price <= 0) {
      showToast('error', 'Data Layanan Tidak Valid', 'Nama layanan dan harga wajib diisi.');
      return { success: false };
    }
    const newService = {
      id: `srv-${Date.now()}`,
      code: String(svcData.code || `SRV-${String(services.length + 1).padStart(2, '0')}`).trim().toUpperCase(),
      name,
      category: String(svcData.category || 'Treatment').trim(),
      image: String(svcData.image || '').trim(),
      price,
      duration: Math.max(15, Number(svcData.duration) || 45),
      description: String(svcData.description || '').trim(),
      materials: Array.isArray(svcData.materials) ? svcData.materials : []
    };
    setServices(prev => [newService, ...prev]);
    showToast('success', 'Layanan Ditambahkan', `${name} kini tersedia di Price List, Booking, dan Kasir POS.`);
    return { success: true, service: newService };
  };

  const updateService = (serviceId, updates) => {
    if (userRole !== 'owner' && userRole !== 'admin') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner atau Admin yang dapat mengubah layanan.');
      return { success: false };
    }
    setServices(prev => prev.map(s => (s.id === serviceId ? {
      ...s,
      ...updates,
      price: updates.price !== undefined ? Math.max(0, Number(updates.price) || 0) : s.price,
      duration: updates.duration !== undefined ? Math.max(15, Number(updates.duration) || 45) : s.duration
    } : s)));
    showToast('success', 'Layanan Diperbarui', 'Perubahan layanan berhasil disimpan.');
    return { success: true };
  };

  const deleteService = (serviceId) => {
    if (userRole !== 'owner') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner yang dapat menghapus layanan.');
      return { success: false };
    }
    setServices(prev => prev.filter(s => s.id !== serviceId));
    showToast('info', 'Layanan Dihapus', 'Layanan telah dihapus dari daftar.');
    return { success: true };
  };

  // Owner / Admin: ganti atau reset gambar kategori buku menu.
  const setPriceCategoryImage = (categoryId, image) => {
    if (userRole !== 'owner' && userRole !== 'admin') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner atau Admin yang dapat mengubah gambar menu.');
      return { success: false };
    }
    const id = String(categoryId || '').trim();
    if (!id) return { success: false };

    setPriceCategoryImages(prev => {
      const next = { ...prev };
      const value = String(image || '').trim();
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
    showToast(
      'success',
      'Gambar Menu Diperbarui',
      String(image || '').trim() ? 'Gambar kategori berhasil diganti.' : 'Gambar kategori dikembalikan ke bawaan.'
    );
    return { success: true };
  };

  // Owner: tambah produk katalog (ritel perawatan rumah / bahan salon) + stok awal
  const addProduct = (data) => {
    if (userRole !== 'owner') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner yang dapat menambah produk.');
      return { success: false };
    }
    const name = String(data.name || '').trim();
    if (!name) {
      showToast('error', 'Nama Wajib Diisi', 'Nama produk tidak boleh kosong.');
      return { success: false };
    }

    const type = data.type === 'material' ? 'material' : 'retail';
    const stock = Math.max(0, Number(data.currentStock) || 0);
    const buyPrice = Math.max(0, Number(data.buyPrice) || 0);
    const sellPrice = Math.max(0, Number(data.sellPrice) || 0);
    const minStock = Math.max(0, Number(data.minStock) || 0);
    const stamp = Date.now();
    const id = `prd-${stamp}`;
    const sku = String(data.sku || '').trim() || `${type === 'retail' ? 'RET' : 'MAT'}-${stamp.toString().slice(-6)}`;

    const product = {
      id,
      sku,
      name,
      category: type === 'retail' ? 'Retail' : 'Material',
      type,
      unit: data.unit || 'pcs',
      minStock,
      currentStock: stock,
      buyPrice,
      sellPrice,
      description: String(data.description || '').trim()
    };

    setProducts(prev => [...prev, product]);

    if (stock > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const expiry = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const warehouseId = type === 'retail' ? 'wh-retail' : 'wh-main';

      setBatches(prev => [...prev, {
        id: `btc-${stamp}`,
        productId: id,
        batchNo: `BATCH-${new Date().getFullYear()}-${String(stamp).slice(-4)}`,
        dateIn: today,
        initialQty: stock,
        remainingQty: stock,
        costPrice: buyPrice,
        expiryDate: expiry,
        supplierId: null
      }]);

      setWarehouseStock(prev => [...prev, {
        id: `wst-${stamp}`,
        warehouseId,
        productId: id,
        qty: stock
      }]);

      setMovements(prev => [{
        id: `mov-${stamp}`,
        date: new Date().toISOString(),
        productId: id,
        productName: name,
        type: 'in',
        reference: 'Katalog Produk',
        channel: 'catalog',
        qty: stock,
        warehouseId,
        notes: 'Stok awal produk baru'
      }, ...prev]);
    }

    showToast('success', 'Produk Ditambahkan', `${name} kini tersedia di katalog & kasir.`);
    return { success: true, product };
  };

  // Owner: ubah detail produk katalog (stok diubah lewat Koreksi Stok)
  const updateProduct = (productId, updates) => {
    if (userRole !== 'owner') {
      showToast('error', 'Akses Ditolak', 'Hanya Owner yang dapat mengubah produk.');
      return { success: false };
    }

    setProducts(prev => prev.map(p => {
      if (p.id !== productId) return p;
      const type = updates.type ? (updates.type === 'material' ? 'material' : 'retail') : p.type;
      return {
        ...p,
        ...updates,
        type,
        category: type === 'retail' ? 'Retail' : 'Material',
        name: updates.name !== undefined ? (String(updates.name).trim() || p.name) : p.name,
        sku: updates.sku !== undefined ? (String(updates.sku).trim() || p.sku) : p.sku,
        buyPrice: updates.buyPrice !== undefined ? Math.max(0, Number(updates.buyPrice) || 0) : p.buyPrice,
        sellPrice: updates.sellPrice !== undefined ? Math.max(0, Number(updates.sellPrice) || 0) : p.sellPrice,
        minStock: updates.minStock !== undefined ? Math.max(0, Number(updates.minStock) || 0) : p.minStock,
        currentStock: p.currentStock
      };
    }));

    showToast('success', 'Produk Diperbarui', 'Perubahan katalog produk berhasil disimpan.');
    return { success: true };
  };

  // 2. Appointment CRUD & Workflows
  const createAppointment = (appointmentData) => {
    // Check operating hours
    const hoursCheck = checkOperatingHours(appointmentData.date, appointmentData.startTime);
    if (!hoursCheck.valid) {
      showToast('error', 'Di Luar Jam Operasional', hoursCheck.message);
      return { success: false, message: hoursCheck.message };
    }

    // Check staff availability
    const availCheck = checkStaffAvailability(
      appointmentData.staffId,
      appointmentData.date,
      appointmentData.startTime,
      appointmentData.endTime
    );

    if (!availCheck.available) {
      const msg = `Staf ini sudah memiliki janji (${availCheck.conflictingWith.customerName} @ ${availCheck.conflictingWith.startTime} - ${availCheck.conflictingWith.endTime})`;
      showToast('error', 'Jadwal Bentrok', msg);
      return { success: false, message: msg };
    }

    const newApt = {
      ...appointmentData,
      id: `apt-${Date.now()}`,
      code: `APT-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Math.floor(100 + Math.random() * 900)}`,
      status: appointmentData.status || 'pending',
      createdAt: new Date().toISOString()
    };

    setAppointments(prev => [newApt, ...prev]);
    postApi('/api/appointments', 'POST', { appointment: newApt }, newApt.id);
    showToast('success', 'Reservasi Berhasil', `Janji temu #${newApt.code} untuk ${newApt.customerName} telah dibuat.`);
    return { success: true, appointment: newApt };
  };

  const updateAppointmentStatus = (id, newStatus) => {
    setAppointments(prev => prev.map(apt => {
      if (apt.id === id) {
        return { ...apt, status: newStatus };
      }
      return apt;
    }));
    postApi(
      `/api/appointments/${encodeURIComponent(id)}`,
      'PATCH',
      { status: newStatus },
      `apt-status-${id}-${newStatus}`
    );
    showToast('info', 'Status Diperbarui', `Status janji temu diubah menjadi: ${newStatus.toUpperCase()}`);
  };

  const convertAppointmentToPOS = (apt) => {
    // Build initial cart items from appointment services
    const items = (apt.serviceIds || []).map(srvId => {
      const srv = services.find(s => s.id === srvId);
      return srv ? {
        id: srv.id,
        name: srv.name,
        price: srv.price,
        type: 'service',
        qty: 1,
        subtotal: srv.price
      } : null;
    }).filter(Boolean);

    setInitialPOSCart({
      appointmentId: apt.id,
      customerId: apt.customerId,
      customerName: apt.customerName,
      staffId: apt.staffId,
      staffName: apt.staffName,
      items: items
    });

    setActiveTab('pos');
    showToast('info', 'Lanjut ke Kasir POS', `Data janji temu ${apt.customerName} dimasukkan ke keranjang kasir.`);
  };

  // 2b. Warehouse Stock Engine — alokasi & pemindahan stok antar gudang.
  // Mengembalikan detail alokasi agar mutasi stok SCM mencatat gudang asal.
  const deductWarehouseStock = (productId, qty) => {
    const product = products.find(p => p.id === productId);
    const source = warehouseStockRef.current || warehouseStock;
    const { nextWarehouseStock, allocations, unallocated } = computeWarehouseDeduction(source, product, qty);
    if (allocations.length > 0) {
      warehouseStockRef.current = nextWarehouseStock;
      setWarehouseStock(nextWarehouseStock);
    }
    return { allocations, unallocated };
  };

  // 3. FIFO Inventory Deduction Engine
  const deductStockFIFO = (productId, qtyToDeduct, reference = 'POS', meta = {}) => {
    const source = warehouseStockRef.current || warehouseStock;
    const result = applyFifoStockDeduction({
      batches,
      products,
      warehouseStock: source,
      productId,
      qtyToDeduct,
      reference,
      meta
    });

    setBatches(result.nextBatches);
    setProducts(result.nextProducts);
    if (result.allocations.length > 0) {
      warehouseStockRef.current = result.nextWarehouseStock;
      setWarehouseStock(result.nextWarehouseStock);
    }
    if (result.movementRows.length > 0) {
      setMovements(prev => [...result.movementRows, ...prev]);
    }
    postApi('/api/stock/deduct', 'POST', {
      stockDeductions: [
        {
          productId,
          qty: qtyToDeduct,
          batchDeductions: result.deductedBatches.map(b => ({ batchId: b.batchId, qty: b.qty })),
          warehouseDeductions: result.allocations
        }
      ],
      movements: result.movementRows
    }, result.movementRows[0]?.id || `stock-${productId}-${Date.now()}`);
  };

  // 4. POS Transaction Checkout Engine
  const processPOSTransaction = (payload) => {
    const result = executePosCheckout({
      state: {
        products,
        batches,
        warehouseStock: warehouseStockRef.current || warehouseStock,
        services,
        customers,
        transactions,
        financialRecords,
        movements,
        appointments
      },
      payload
    });

    const {
      newTransaction,
      newFinanceRecord,
      nextBatches,
      nextProducts,
      nextWarehouseStock,
      nextMovements,
      nextCustomers,
      nextAppointments
    } = result;

    setTransactions(prev => [newTransaction, ...prev]);
    setBatches(nextBatches);
    setProducts(nextProducts);
    warehouseStockRef.current = nextWarehouseStock;
    setWarehouseStock(nextWarehouseStock);
    setMovements(nextMovements);
    setFinancialRecords(prev => [newFinanceRecord, ...prev]);

    if (payload.customerId) {
      setCustomers(nextCustomers);
      if (sheetsConfig?.autoSync && sheetsConfig?.webhookUrl) {
        syncCustomersToSheets(nextCustomers, { silent: true });
      }
    }

    if (payload.appointmentId) {
      setAppointments(nextAppointments);
    }

    postApi('/api/pos/checkout', 'POST', {
      transaction: newTransaction,
      stockDeductions: result.stockDeductions,
      movements: result.newMovements,
      appointmentId: payload.appointmentId || null
    }, newTransaction.id);

    setActiveReceipt(newTransaction);
    const loyaltyNote = payload.customerId
      ? ` • +${newTransaction.pointsEarned} poin CRM${newTransaction.tierUpgraded ? ` • Naik ke ${newTransaction.tierAfter}` : ''}`
      : '';
    showToast('success', 'Transaksi Selesai!', `Struk #${newTransaction.invoiceNo} berhasil diproses via ${String(payload.paymentMethod || 'cash').toUpperCase()}${loyaltyNote}`);
    return newTransaction;
  };

  // 5. Inventory & Supplier Purchase Order Workflows
  const createPurchaseOrder = (poData) => {
    const now = new Date();
    const newPO = {
      ...poData,
      id: `po-${Date.now()}`,
      poNumber: `PO-${new Date().toISOString().slice(0,7).replace(/-/g,'')}-${Math.floor(100 + Math.random() * 900)}`,
      status: poData.status || 'ordered',
      date: new Date().toISOString().slice(0, 10),
      expectedDate: poData.expectedDate || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      warehouseId: poData.warehouseId || 'wh-main',
      receivedDate: null
    };

    setPurchaseOrders(prev => [newPO, ...prev]);
    showToast('success', 'Purchase Order Dibuat', `PO #${newPO.poNumber} berhasil diterbitkan.`);
    return newPO;
  };

  const receivePurchaseOrder = (poId, warehouseId) => {
    const po = purchaseOrders.find(p => p.id === poId);
    if (!po) return;

    const today = new Date().toISOString().slice(0, 10);
    const targetWarehouseId = warehouseId || po.warehouseId || 'wh-main';
    const targetWarehouse = warehouses.find(w => w.id === targetWarehouseId);

    // 1. Mark PO as received
    setPurchaseOrders(prev => prev.map(p => {
      if (p.id === poId) {
        return { ...p, status: 'received', receivedDate: today, warehouseId: targetWarehouseId };
      }
      return p;
    }));

    // 2. Create FIFO Batches, increase stock & warehouse allocation
    const newBatchesToAdd = [];
    const newMovementsToAdd = [];
    po.items.forEach(item => {
      const batchNo = `BATCH-${today.replace(/-/g,'')}-${Math.floor(10 + Math.random() * 90)}`;
      newBatchesToAdd.push({
        id: `btc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        productId: item.productId,
        batchNo: batchNo,
        batchNumber: batchNo,
        dateIn: today,
        initialQty: item.qty,
        remainingQty: item.qty,
        costPrice: item.unitPrice,
        unitCost: item.unitPrice,
        expiryDate: new Date(Date.now() + 365*2*24*60*60*1000).toISOString().slice(0, 10), // +2 years
        supplierId: po.supplierId,
        warehouseId: targetWarehouseId
      });

      // Increase product stock
      setProducts(prevProds => prevProds.map(prod => {
        if (prod.id === item.productId) {
          return { ...prod, currentStock: prod.currentStock + item.qty };
        }
        return prod;
      }));

      // Increase warehouse allocation
      setWarehouseStock(prev => {
        const existing = prev.find(r => r.warehouseId === targetWarehouseId && r.productId === item.productId);
        if (existing) {
          return prev.map(r => r.id === existing.id ? { ...r, qty: r.qty + item.qty } : r);
        }
        return [...prev, {
          id: `wst-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          warehouseId: targetWarehouseId,
          productId: item.productId,
          qty: item.qty
        }];
      });

      const mov = {
        id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        date: today,
        productId: item.productId,
        productName: item.productName,
        type: 'in',
        qty: item.qty,
        reference: po.poNumber,
        warehouseId: targetWarehouseId,
        notes: `Penerimaan Barang Supplier (${po.supplierName})`
      };
      newMovementsToAdd.push(mov);

      // Log movement
      setMovements(prevMoves => [mov, ...prevMoves]);
    });

    setBatches(prev => [...newBatchesToAdd, ...prev]);

    postApi('/api/stock/receive', 'POST', {
      poId: po.id,
      warehouseId: targetWarehouseId,
      items: po.items,
      batches: newBatchesToAdd,
      movements: newMovementsToAdd
    }, `receive-${po.id}`);

    // 3. Record goods receipt (dokumen penerimaan barang)
    const newReceipt = {
      id: `gr-${Date.now()}`,
      number: `GR-${today.replace(/-/g, '').slice(0, 6)}-${Math.floor(100 + Math.random() * 900)}`,
      poId: po.id,
      poNumber: po.poNumber,
      supplierId: po.supplierId,
      supplierName: po.supplierName,
      warehouseId: targetWarehouseId,
      receivedDate: today,
      receivedBy: 'Admin Gudang',
      status: 'completed',
      items: po.items.map(item => ({
        productId: item.productId,
        productName: item.productName,
        qtyOrdered: item.qty,
        qtyReceived: item.qty,
        condition: 'good'
      })),
      notes: `Penerimaan otomatis dari ${po.poNumber}`
    };
    setGoodsReceipts(prev => [newReceipt, ...prev]);

    // 4. Connect to Finance (Auto Record Expense for Restock)
    const newExpense = {
      id: `fin-${Date.now()}`,
      type: 'expense',
      category: 'Restock Bahan & Produk',
      description: `Pelunasan Pembelian ${po.poNumber} (${po.supplierName})`,
      amount: po.totalAmount,
      date: today,
      paymentMethod: 'Transfer Bank',
      referenceId: po.id
    };
    setFinancialRecords(prev => [newExpense, ...prev]);

    showToast('success', 'Barang Diterima & Stok Bertambah', `PO #${po.poNumber} diterima di ${targetWarehouse ? targetWarehouse.name : 'gudang'}. Batch FIFO, alokasi gudang, dan jurnal pengeluaran diperbarui.`);
  };

  // 5b. SCM — Master Pemasok
  const addSupplier = (data) => {
    const newSup = {
      ...data,
      id: `sup-${Date.now()}`,
      code: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
      productsSupplied: data.productsSupplied || [],
      status: 'active',
      rating: Number(data.rating) || 4.5,
      leadTimeDays: Number(data.leadTimeDays) || 5,
      since: new Date().toISOString().slice(0, 10)
    };
    setSuppliers(prev => [...prev, newSup]);
    showToast('success', 'Pemasok Ditambahkan', `${newSup.name} terdaftar sebagai pemasok resmi.`);
    return newSup;
  };

  const updateSupplier = (id, data) => {
    setSuppliers(prev => prev.map(s => s.id === id ? { ...s, ...data } : s));
    showToast('info', 'Data Pemasok Diperbarui', 'Perubahan data pemasok berhasil disimpan.');
  };

  const deleteSupplier = (id) => {
    const sup = suppliers.find(s => s.id === id);
    setSuppliers(prev => prev.filter(s => s.id !== id));
    showToast('info', 'Pemasok Dihapus', `${sup ? sup.name : 'Pemasok'} berhasil dihapus dari direktori.`);
  };

  // 5c. SCM — Pengadaan (Purchase Requisition → Purchase Order)
  const createRequisition = (data) => {
    const now = new Date();
    const items = (data.items || []).map(i => {
      const prod = products.find(p => p.id === i.productId);
      return {
        productId: i.productId,
        productName: prod ? prod.name : (i.productName || 'Produk'),
        qty: Number(i.qty) || 1,
        unit: prod ? prod.unit : 'pcs',
        estimatedPrice: Number(i.estimatedPrice) || (prod ? prod.buyPrice : 0)
      };
    });

    const supplier = suppliers.find(s => s.id === data.supplierId);
    const newReq = {
      ...data,
      id: `pr-${Date.now()}`,
      number: `PR-${now.toISOString().slice(0, 7).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
      date: now.toISOString().slice(0, 10),
      status: 'pending',
      supplierId: data.supplierId || (suppliers[0] ? suppliers[0].id : ''),
      supplierName: supplier ? supplier.name : (suppliers[0] ? suppliers[0].name : 'Supplier'),
      items,
      totalEstimate: items.reduce((acc, i) => acc + i.qty * i.estimatedPrice, 0)
    };

    setRequisitions(prev => [newReq, ...prev]);
    showToast('success', 'Permintaan Pembelian Diajukan', `PR #${newReq.number} menunggu persetujuan.`);
    return newReq;
  };

  const approveRequisition = (id) => {
    setRequisitions(prev => prev.map(r => r.id === id ? { ...r, status: 'approved' } : r));
    showToast('success', 'PR Disetujui', 'Permintaan pembelian siap dikonversi menjadi Purchase Order.');
  };

  const rejectRequisition = (id, reason) => {
    setRequisitions(prev => prev.map(r => r.id === id ? {
      ...r,
      status: 'rejected',
      notes: reason ? `${r.notes ? r.notes + ' — ' : ''}Ditolak: ${reason}` : r.notes
    } : r));
    showToast('info', 'PR Ditolak', 'Permintaan pembelian ditolak.');
  };

  const convertRequisitionToPO = (id) => {
    const req = requisitions.find(r => r.id === id);
    if (!req) return null;

    const supplier = suppliers.find(s => s.id === req.supplierId) || suppliers[0];
    const items = req.items.map(i => ({
      productId: i.productId,
      productName: i.productName,
      qty: i.qty,
      unitPrice: i.estimatedPrice,
      total: i.qty * i.estimatedPrice
    }));
    const totalAmount = items.reduce((acc, i) => acc + i.total, 0);
    const leadDays = supplier && supplier.leadTimeDays ? supplier.leadTimeDays : 7;

    const newPO = createPurchaseOrder({
      supplierId: supplier ? supplier.id : '',
      supplierName: supplier ? supplier.name : 'Supplier',
      items,
      totalAmount,
      notes: req.notes,
      warehouseId: req.warehouseId,
      requisitionId: req.id,
      expectedDate: new Date(Date.now() + leadDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    });

    setRequisitions(prev => prev.map(r => r.id === id ? { ...r, status: 'converted', poId: newPO.id } : r));
    showToast('info', 'PR Dikonversi ke PO', `PR #${req.number} telah menjadi ${newPO.poNumber}.`);
    return newPO;
  };

  // 5d. SCM — Gudang (transfer & stock opname)
  const createStockTransfer = ({ fromWarehouseId, toWarehouseId, productId, qty, notes, requestedBy }) => {
    const product = products.find(p => p.id === productId);
    const qtyNum = Number(qty) || 0;

    if (!product || qtyNum <= 0) {
      showToast('error', 'Transfer Gagal', 'Jumlah atau produk transfer tidak valid.');
      return { success: false };
    }
    if (fromWarehouseId === toWarehouseId) {
      showToast('error', 'Transfer Gagal', 'Gudang asal dan gudang tujuan tidak boleh sama.');
      return { success: false };
    }

    const sourceRow = warehouseStock.find(r => r.warehouseId === fromWarehouseId && r.productId === productId);
    const available = sourceRow ? sourceRow.qty : 0;
    if (qtyNum > available) {
      showToast('error', 'Stok Tidak Cukup', `Stok ${product.name} di gudang asal hanya ${available} ${product.unit}.`);
      return { success: false };
    }

    const today = new Date().toISOString().slice(0, 10);
    const number = `TRF-${today.replace(/-/g, '').slice(0, 6)}-${Math.floor(100 + Math.random() * 900)}`;
    const fromName = warehouses.find(w => w.id === fromWarehouseId)?.name || 'Gudang Asal';
    const toName = warehouses.find(w => w.id === toWarehouseId)?.name || 'Gudang Tujuan';

    setWarehouseStock(prev => {
      const next = prev.map(r => ({ ...r }));
      const src = next.find(r => r.warehouseId === fromWarehouseId && r.productId === productId);
      if (src) src.qty -= qtyNum;
      const dest = next.find(r => r.warehouseId === toWarehouseId && r.productId === productId);
      if (dest) {
        dest.qty += qtyNum;
      } else {
        next.push({ id: `wst-${Date.now()}`, warehouseId: toWarehouseId, productId, qty: qtyNum });
      }
      return next;
    });

    setStockTransfers(prev => [{
      id: `trf-${Date.now()}`,
      number,
      date: today,
      fromWarehouseId,
      toWarehouseId,
      productId,
      productName: product.name,
      qty: qtyNum,
      status: 'completed',
      requestedBy: requestedBy || 'Admin Gudang',
      notes: notes || ''
    }, ...prev]);

    const movementOut = {
      id: `mov-${Date.now()}-out`,
      date: today,
      productId,
      productName: product.name,
      type: 'out',
      qty: qtyNum,
      reference: number,
      warehouseId: fromWarehouseId,
      notes: `Transfer keluar ke ${toName}`
    };
    const movementIn = {
      id: `mov-${Date.now()}-in`,
      date: today,
      productId,
      productName: product.name,
      type: 'in',
      qty: qtyNum,
      reference: number,
      warehouseId: toWarehouseId,
      notes: `Transfer masuk dari ${fromName}`
    };

    setMovements(prev => [movementOut, movementIn, ...prev]);
    postApi('/api/stock/transfer', 'POST', {
      fromWarehouseId,
      toWarehouseId,
      productId,
      qty: qtyNum,
      movementOut,
      movementIn
    }, movementOut.id);

    showToast('success', 'Transfer Stok Berhasil', `${qtyNum} ${product.unit} ${product.name} dipindahkan dari ${fromName} ke ${toName}.`);
    return { success: true };
  };

  const createStockAdjustment = ({ warehouseId, productId, physicalQty, reason }) => {
    const product = products.find(p => p.id === productId);
    const row = warehouseStock.find(r => r.warehouseId === warehouseId && r.productId === productId);
    const systemQty = row ? row.qty : 0;
    const physical = Math.max(0, Number(physicalQty) || 0);
    const difference = physical - systemQty;
    const today = new Date().toISOString().slice(0, 10);
    const number = `ADJ-${today.replace(/-/g, '').slice(0, 6)}-${Math.floor(100 + Math.random() * 900)}`;
    const whName = warehouses.find(w => w.id === warehouseId)?.name || 'Gudang';

    setWarehouseStock(prev => {
      const existing = prev.find(r => r.warehouseId === warehouseId && r.productId === productId);
      if (existing) {
        return prev.map(r => r.id === existing.id ? { ...r, qty: physical } : r);
      }
      return [...prev, { id: `wst-${Date.now()}`, warehouseId, productId, qty: physical }];
    });

    setProducts(prev => prev.map(p => p.id === productId
      ? { ...p, currentStock: Math.max(0, p.currentStock + difference) }
      : p));

    setStockAdjustments(prev => [{
      id: `adj-${Date.now()}`,
      number,
      date: today,
      warehouseId,
      productId,
      productName: product ? product.name : 'Produk',
      systemQty,
      physicalQty: physical,
      difference,
      reason: reason || 'Stock opname',
      status: 'approved',
      approvedBy: 'Owner'
    }, ...prev]);

    let adjMovement = null;
    if (difference !== 0) {
      adjMovement = {
        id: `mov-${Date.now()}`,
        date: today,
        productId,
        productName: product ? product.name : 'Produk',
        type: difference > 0 ? 'in' : 'out',
        qty: Math.abs(difference),
        reference: number,
        warehouseId,
        notes: `Penyesuaian stock opname ${whName} (${difference > 0 ? '+' : ''}${difference})`
      };
      setMovements(prev => [adjMovement, ...prev]);
    }

    postApi('/api/stock/adjust', 'POST', {
      warehouseId,
      productId,
      physicalQty: physical,
      difference,
      movement: adjMovement
    }, adjMovement?.id || `adjust-${warehouseId}-${productId}-${physical}-${today}`);

    showToast(
      'success',
      'Stock Opname Disimpan',
      `Selisih ${difference >= 0 ? '+' : ''}${difference} ${product ? product.unit : 'unit'} — ${product ? product.name : 'produk'} (${whName}).`
    );
    return { success: true, difference };
  };

  const addWarehouse = (data) => {
    const newWh = {
      ...data,
      id: `wh-${Date.now()}`,
      code: data.code || `GD-${String(warehouses.length + 1).padStart(3, '0')}`,
      capacity: Number(data.capacity) || 100,
      status: 'active'
    };
    setWarehouses(prev => [...prev, newWh]);
    showToast('success', 'Gudang Ditambahkan', `Gudang "${newWh.name}" (${newWh.code}) berhasil didaftarkan.`);
    return newWh;
  };

  const createPurchaseReturn = ({
    supplierId,
    warehouseId,
    productId,
    qty,
    reason,
    poNumber,
    resolution,
    submittedBy,
    notes
  }) => {
    const product = products.find(p => p.id === productId);
    const supplier = suppliers.find(s => s.id === supplierId);
    const wh = warehouses.find(w => w.id === warehouseId);
    const returnQty = Math.max(1, Number(qty) || 1);
    const unitPrice = product ? product.buyPrice : 0;
    const totalRefund = returnQty * unitPrice;
    const today = new Date().toISOString().slice(0, 10);
    const number = `RTN-${today.replace(/-/g, '').slice(0, 6)}-${Math.floor(100 + Math.random() * 900)}`;

    const currentWhStock = warehouseStock.find(r => r.warehouseId === warehouseId && r.productId === productId)?.qty || 0;
    if (currentWhStock < returnQty) {
      showToast('error', 'Stok Tidak Cukup', `Stok ${product?.name || 'produk'} di ${wh?.name || 'gudang'} hanya ${currentWhStock} unit.`);
      return { success: false, message: 'Stok tidak cukup' };
    }

    setWarehouseStock(prev => prev.map(r => {
      if (r.warehouseId === warehouseId && r.productId === productId) {
        return { ...r, qty: Math.max(0, r.qty - returnQty) };
      }
      return r;
    }));

    setProducts(prev => prev.map(p => {
      if (p.id === productId) {
        return { ...p, currentStock: Math.max(0, p.currentStock - returnQty) };
      }
      return p;
    }));

    const returnMovement = {
      id: `mov-${Date.now()}`,
      date: today,
      productId,
      productName: product ? product.name : 'Produk',
      type: 'out',
      qty: returnQty,
      reference: number,
      warehouseId,
      notes: `Retur pemasok ${supplier?.name || 'Supplier'}: ${reason}`
    };

    setMovements(prev => [returnMovement, ...prev]);

    postApi('/api/stock/deduct', 'POST', {
      stockDeductions: [
        {
          productId,
          qty: returnQty,
          batchDeductions: [],
          warehouseDeductions: [{ warehouseId, qty: returnQty }]
        }
      ],
      movements: [returnMovement]
    });

    if (resolution === 'Pengembalian Dana') {
      addFinancialRecord({
        date: today,
        type: 'income',
        category: 'Retur Pembelian',
        amount: totalRefund,
        description: `Pengembalian dana retur ${number} dari ${supplier?.name || 'Supplier'} (${returnQty} unit ${product?.name})`,
        paymentMethod: 'Transfer Bank'
      });
    }

    const newReturn = {
      id: `rtn-${Date.now()}`,
      number,
      date: today,
      poNumber: poNumber || '—',
      supplierId,
      supplierName: supplier ? supplier.name : 'Pemasok',
      warehouseId,
      productId,
      productName: product ? product.name : 'Produk',
      qty: returnQty,
      unit: product ? product.unit : 'pcs',
      unitPrice,
      totalRefund,
      reason,
      resolution: resolution || 'Tukar Barang Baru',
      status: 'approved',
      submittedBy: submittedBy || 'Staff Gudang',
      notes: notes || ''
    };

    setPurchaseReturns(prev => [newReturn, ...prev]);
    showToast('success', 'Retur Pembelian Dicatat', `Retur ${number} (${returnQty} ${product ? product.unit : 'unit'}) kepada ${supplier ? supplier.name : 'supplier'} berhasil diproses.`);
    return { success: true, newReturn };
  };

  // 6. Financial Entry Management
  const addFinancialRecord = (record) => {
    const newRec = {
      ...record,
      id: `fin-${Date.now()}`,
      date: record.date || new Date().toISOString().slice(0, 10)
    };
    setFinancialRecords(prev => [newRec, ...prev]);
    showToast('success', 'Jurnal Ditambahkan', `${record.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} senilai Rp ${Number(record.amount).toLocaleString('id-ID')} telah dicatat.`);
  };

  // 7. Customer CRUD, Birthday Promos & Google Sheets Sync
  const updateSheetsConfig = (updates) => {
    setSheetsConfig(prev => ({ ...prev, ...updates }));
  };

  const syncCustomersToSheets = async (customersList = null, { silent = false } = {}) => {
    if (isDemoMode || !canRevealPII) {
      if (!silent) {
        showToast('error', 'Akses Ditolak', 'Sinkronisasi eksternal tidak tersedia untuk akun demo.');
      }
      return { success: false };
    }

    const webhookUrl = String(sheetsConfig?.webhookUrl || '').trim();
    if (!webhookUrl) {
      if (!silent) {
        showToast('error', 'URL Apps Script Kosong', 'Silakan masukkan URL Web App Google Apps Script terlebih dahulu.');
      }
      return { success: false };
    }

    if (!/^https:\/\/script\.google(?:usercontent)?\.com\//.test(webhookUrl)) {
      if (!silent) {
        showToast('error', 'URL Tidak Valid', 'URL Web App harus diawali https://script.google.com/ atau https://script.googleusercontent.com/.');
      }
      return { success: false };
    }

    const sourceList = Array.isArray(customersList) ? customersList : customers;
    const payload = sourceList.map(c => ({
      id: c.id,
      name: c.name || '',
      phone: c.phone || '',
      address: c.address || '',
      birthday: c.birthday || '',
      tier: c.tier || 'Standard',
      visitCount: Number(c.visitCount) || 0,
      totalSpent: Number(c.totalSpent) || 0,
      loyaltyPoints: getCustomerPoints(c),
      lastVisit: c.lastVisit || '',
      notes: c.notes || ''
    }));

    setSheetsSyncing(true);
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sync_customers',
          salonName: SALON_PROFILE.name,
          syncedAt: new Date().toISOString(),
          customers: payload
        })
      });
      const syncedAt = new Date().toISOString();
      setSheetsConfig(prev => ({ ...prev, lastSyncedAt: syncedAt }));
      if (!silent) {
        showToast('success', 'Tersinkron ke Google Sheets', `${payload.length} data pelanggan dikirim ke spreadsheet.`);
      }
      return { success: true, syncedAt };
    } catch (err) {
      if (!silent) {
        showToast('error', 'Gagal Sinkronisasi', 'Pastikan koneksi internet aktif dan URL Web App Google Apps Script sudah benar.');
      }
      return { success: false, error: err?.message };
    } finally {
      setSheetsSyncing(false);
    }
  };

  const addCustomer = (customerData) => {
    const newCust = {
      ...customerData,
      id: `cst-${Date.now()}`,
      visitCount: 0,
      totalSpent: 0,
      loyaltyPoints: 0,
      tier: customerData.tier || 'Standard',
      lastVisit: null,
      lastTransactionId: null,
      lastInvoiceNo: null
    };
    const nextCustomers = [newCust, ...customers];
    setCustomers(nextCustomers);
    showToast('success', 'Pelanggan Baru', `Data ${newCust.name} berhasil disimpan.`);
    if (sheetsConfig?.autoSync && sheetsConfig?.webhookUrl) {
      syncCustomersToSheets(nextCustomers, { silent: true });
    }
    return newCust;
  };

  const updateCustomer = (id, updatedData) => {
    const nextCustomers = customers.map(c => c.id === id ? { ...c, ...updatedData } : c);
    setCustomers(nextCustomers);
    showToast('info', 'Data Pelanggan Diperbarui', 'Perubahan berhasil disimpan.');
    if (sheetsConfig?.autoSync && sheetsConfig?.webhookUrl) {
      syncCustomersToSheets(nextCustomers, { silent: true });
    }
  };

  // Helper: check if a customer has birthday today or this month
  const getCustomerBirthdayStatus = (birthdayStr) => {
    if (!birthdayStr) return { isToday: false, isThisMonth: false };
    // Parse YYYY-MM-DD as a local calendar date; Date(string) would shift the day in WIB.
    const parts = String(birthdayStr).split('-').map(Number);
    const bday = parts.length === 3 && parts.every(Number.isFinite)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date(birthdayStr);
    if (Number.isNaN(bday.getTime())) return { isToday: false, isThisMonth: false };
    const today = new Date();
    const isThisMonth = bday.getMonth() === today.getMonth();
    const isToday = isThisMonth && bday.getDate() === today.getDate();
    return { isToday, isThisMonth };
  };

  // 8. HR Payroll & Commission Settlement (Owner only)
  const processPayrollPayment = ({
    staffId,
    staffName,
    periodMonth,
    baseSalary = 0,
    commissionAmount = 0,
    bonusAmount = 0,
    deductionAmount = 0,
    notes = ''
  }) => {
    if (userRole !== 'owner' && !(isDemoMode && userRole === 'demo')) {
      showToast('error', 'Akses Ditolak', 'Hanya Owner yang dapat memproses pembayaran gaji & komisi.');
      return { success: false };
    }
    const base = Math.max(0, Number(baseSalary) || 0);
    const comm = Math.max(0, Number(commissionAmount) || 0);
    const bonus = Math.max(0, Number(bonusAmount) || 0);
    const ded = Math.max(0, Number(deductionAmount) || 0);
    const totalPaid = Math.max(0, base + comm + bonus - ded);
    const today = new Date().toISOString().slice(0, 10);

    const record = {
      id: `pay-${Date.now()}`,
      staffId,
      staffName,
      periodMonth,
      baseSalary: base,
      commissionAmount: comm,
      bonusAmount: bonus,
      deductionAmount: ded,
      totalPaid,
      paidAt: new Date().toISOString(),
      paidDate: today,
      notes: notes || `Gaji & komisi periode ${periodMonth}`
    };

    setPayrollRecords(prev => [record, ...prev]);

    if (totalPaid > 0) {
      setFinancialRecords(prev => [{
        id: `fin-${Date.now()}`,
        type: 'expense',
        category: 'Gaji & Komisi Staf',
        description: `Pembayaran Gaji & Komisi ${staffName} (${periodMonth})`,
        amount: totalPaid,
        date: today,
        paymentMethod: 'Transfer Bank',
        referenceId: record.id
      }, ...prev]);
    }

    showToast('success', 'Gaji & Komisi Dibayar', `Pembayaran untuk ${staffName} (Rp ${totalPaid.toLocaleString('id-ID')}) tercatat di Keuangan.`);
    return { success: true, record };
  };

  // 9. Cashier Shift & Cash Drawer Closing
  const openCashierShift = ({ openingCash = 0, notes = '' }) => {
    if (currentShift) {
      showToast('error', 'Shift Masih Aktif', 'Tutup shift yang sedang berjalan terlebih dahulu.');
      return { success: false };
    }
    const shift = {
      id: `shf-${Date.now()}`,
      openedAt: new Date().toISOString(),
      openedBy: currentUser?.name || 'Kasir',
      openingCash: Math.max(0, Number(openingCash) || 0),
      notes: notes || ''
    };
    setCurrentShift(shift);
    showToast('success', 'Shift Kasir Dibuka', `Modal awal laci Rp ${shift.openingCash.toLocaleString('id-ID')} dicatat.`);
    return { success: true, shift };
  };

  const closeCashierShift = ({ actualCash = 0, notes = '' }) => {
    if (!currentShift) return { success: false };
    const openedTime = new Date(currentShift.openedAt).getTime();
    const shiftTrx = transactions.filter(t => new Date(t.date).getTime() >= openedTime);
    const cashSales = shiftTrx.filter(t => t.paymentMethod === 'cash').reduce((s, t) => s + (Number(t.total) || 0), 0);
    const qrisSales = shiftTrx.filter(t => t.paymentMethod === 'qris').reduce((s, t) => s + (Number(t.total) || 0), 0);
    const expectedCash = currentShift.openingCash + cashSales;
    const actual = Math.max(0, Number(actualCash) || 0);
    const variance = actual - expectedCash;

    const closed = {
      ...currentShift,
      closedAt: new Date().toISOString(),
      closedBy: currentUser?.name || 'Kasir',
      trxCount: shiftTrx.length,
      cashSales,
      qrisSales,
      totalSales: cashSales + qrisSales,
      expectedCash,
      actualCash: actual,
      variance,
      closingNotes: notes || ''
    };

    setShiftRecords(prev => [closed, ...prev]);
    setCurrentShift(null);
    showToast(
      variance === 0 ? 'success' : 'info',
      'Shift Kasir Ditutup',
      variance === 0
        ? 'Kas laci sesuai (Pas Rp 0 selisih).'
        : `Selisih kas tercatat: ${variance > 0 ? '+' : ''}Rp ${variance.toLocaleString('id-ID')}.`
    );
    return { success: true, closed };
  };

  return (
    <AppContext.Provider
      value={{
        salonProfile: SALON_PROFILE,
        staff,
        setStaff,
        updateStaff,
        addStaff,
        services,
        setServices,
        addService,
        updateService,
        deleteService,
        priceCategoryImages,
        setPriceCategoryImage,
        products,
        setProducts,
        addProduct,
        updateProduct,
        batches,
        customers,
        setCustomers,
        appointments,
        setAppointments,
        transactions,
        suppliers,
        purchaseOrders,
        financialRecords,
        movements,
        warehouses,
        warehouseStock,
        requisitions,
        goodsReceipts,
        stockTransfers,
        stockAdjustments,
        purchaseReturns,
        setPurchaseReturns,
        userRole,
        setUserRole,
        activeStaffId,
        setActiveStaffId,
        privacyMode,
        setPrivacyMode,
        canRevealPII,
        isAuthenticated,
        isDemoMode,
        currentUser,
        dbStatus,
        ownerProfile,
        updateOwnerProfile,
        login,
        enterDemoMode,
        bootstrapOwner,
        logout,
        activeTab,
        setActiveTab: guardedSetActiveTab,
        changeOwnPassword,
        getAuthUsers,
        getSecurityAudit,
        createAuthUser,
        setAuthUserActive,
        initialPOSCart,
        setInitialPOSCart,
        activeReceipt,
        setActiveReceipt,
        toast,
        showToast,
        resetAllData,
        checkOperatingHours,
        checkStaffAvailability,
        createAppointment,
        updateAppointmentStatus,
        convertAppointmentToPOS,
        processPOSTransaction,
        deductStockFIFO,
        createPurchaseOrder,
        receivePurchaseOrder,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        addWarehouse,
        createRequisition,
        approveRequisition,
        rejectRequisition,
        convertRequisitionToPO,
        createStockTransfer,
        createStockAdjustment,
        createPurchaseReturn,
        addFinancialRecord,
        addCustomer,
        updateCustomer,
        getCustomerBirthdayStatus,
        sheetsConfig,
        updateSheetsConfig,
        sheetsSyncing,
        syncCustomersToSheets,
        payrollRecords,
        processPayrollPayment,
        currentShift,
        shiftRecords,
        openCashierShift,
        closeCashierShift
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
