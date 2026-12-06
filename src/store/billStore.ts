import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BillHistory, LearningData, BillItem, PaymentMethod, BillGroup } from '../types';
import { generateId } from '../utils/ids';
import { PARSER_VERSION } from '../utils/ocrParser';
import { deleteLocalFile } from '../utils/localFiles';
import { useGroupStore } from './groupStore';

export interface ImportSummary {
  historyAdded: number;
  paymentsAdded: number;
  learningAdded: number;
  groupsAdded: number;
}

export interface BackupPayload {
  app: 'split-bill-kepox';
  /** 1 = tanpa grup, 2 = + grup patungan */
  schema: 1 | 2;
  exportedAt: string;
  history: BillHistory[];
  paymentMethods: PaymentMethod[];
  learningData: LearningData[];
  groups?: BillGroup[];
}

interface BillState {
  history: BillHistory[];
  learningData: LearningData[];
  paymentMethods: PaymentMethod[];
  paymentMethodsLoaded: boolean;
  loadHistory: () => Promise<void>;
  saveBill: (billData: Omit<BillHistory, 'id' | 'date'>) => Promise<BillHistory>;
  deleteBill: (id: string) => Promise<void>;
  toggleMemberPayment: (billId: string, memberId: string) => Promise<void>;
  updateBillCategory: (billId: string, category: string) => Promise<void>;
  updateBillTitle: (billId: string, title: string) => Promise<void>;
  saveLearningData: (rawOcrText: string, correctedItems: BillItem[]) => Promise<void>;
  loadLearningData: () => Promise<LearningData[]>;
  loadPaymentMethods: () => Promise<void>;
  savePaymentMethod: (method: Omit<PaymentMethod, 'id'>) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<void>;
  exportData: () => Promise<string>;
  importData: (raw: string) => Promise<ImportSummary>;
}

const STORAGE_KEY = '@split_bill_history_v1';
const LEARNING_KEY = '@split_bill_learning_v1';
const PAYMENT_METHODS_KEY = '@split_bill_payment_methods_v1';
const MAX_HISTORY = 200;
const MAX_LEARNING = 60;

/**
 * Validasi best-effort satu entri riwayat. Entri rusak (mis. data setengah
 * tertulis) dibuang saat load agar satu data buruk tidak merobohkan seluruh
 * riwayat. Saat schema BillHistory berubah secara breaking, tambahkan
 * migrasi per versi di loadHistory sebelum validasi ini.
 */
const isValidBill = (entry: unknown): entry is BillHistory =>
  !!entry &&
  typeof entry === 'object' &&
  typeof (entry as BillHistory).id === 'string' &&
  typeof (entry as BillHistory).date === 'string' &&
  Array.isArray((entry as BillHistory).items) &&
  Array.isArray((entry as BillHistory).results) &&
  typeof (entry as BillHistory).grandTotal === 'number';

/**
 * Baca array JSON mentah dari storage. Melempar error bila storage gagal
 * dibaca atau isinya rusak — dipakai jalur backup/impor yang tidak boleh
 * diam-diam menganggap data kosong lalu menimpanya.
 */
const readStoredArray = async (key: string): Promise<unknown[]> => {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error(`Data lokal (${key}) berformat tak dikenal.`);
  return parsed;
};

export const useBillStore = create<BillState>((set, get) => ({
  history: [],
  learningData: [],
  paymentMethods: [],
  paymentMethodsLoaded: false,
  loadHistory: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        console.warn('Data riwayat berformat tak dikenal, direset.');
        set({ history: [] });
        return;
      }
      const valid = parsed.filter(isValidBill);
      if (valid.length !== parsed.length) {
        console.warn(`${parsed.length - valid.length} entri riwayat rusak dibuang.`);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(valid)).catch(() => {});
      }
      set({ history: valid });
    } catch (e) {
      console.warn('Gagal memuat riwayat:', e);
    }
  },
  saveBill: async (billData) => {
        const newEntry: BillHistory = {
          ...billData,
          id: generateId(),
          date: new Date().toISOString(),
        };
        const updated = [newEntry, ...get().history].slice(0, MAX_HISTORY);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        set({ history: updated });
        return newEntry;
      },
  deleteBill: async (id: string) => {
    const updated = get().history.filter((item) => item.id !== id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ history: updated });
  },
  toggleMemberPayment: async (billId: string, memberId: string) => {
    const updated = get().history.map((bill) => {
      if (bill.id !== billId) return bill;
      const currentPaid = bill.paidMemberIds || [];
      const isPaid = currentPaid.includes(memberId);
      const newPaid = isPaid
        ? currentPaid.filter((id) => id !== memberId)
        : [...currentPaid, memberId];
      return {
        ...bill,
        paidMemberIds: newPaid,
      };
    });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ history: updated });
  },
  updateBillCategory: async (billId: string, category: string) => {
    const updated = get().history.map((bill) =>
      bill.id === billId ? { ...bill, category } : bill
    );
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ history: updated });
  },
  updateBillTitle: async (billId: string, title: string) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const updated = get().history.map((bill) =>
      bill.id === billId ? { ...bill, title: cleanTitle } : bill
    );
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ history: updated });
  },
  saveLearningData: async (rawOcrText: string, correctedItems: BillItem[]) => {
      const newLearning: LearningData = {
        id: generateId(),
        rawOcrText,
        correctedItems,
        createdAt: new Date().toISOString(),
        // Cache koreksi hanya dipakai parser dengan versi yang sama.
        parserVersion: PARSER_VERSION,
      };
      // Struk yang sama di-scan ulang menimpa koreksi lama (dedupe), jumlah
      // entri dibatasi agar storage tidak tumbuh tanpa akhir.
      const normalizeKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
      const deduped = get().learningData.filter(
        (l) => normalizeKey(l.rawOcrText) !== normalizeKey(rawOcrText)
      );
      const updated = [newLearning, ...deduped].slice(0, MAX_LEARNING);
      await AsyncStorage.setItem(LEARNING_KEY, JSON.stringify(updated));
      set({ learningData: updated });
    },
  loadLearningData: async () => {
    try {
      const raw = await AsyncStorage.getItem(LEARNING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        set({ learningData: parsed });
        return parsed;
      }
    } catch (e) {
      console.warn('Gagal memuat data pembelajaran:', e);
    }
    return [];
  },
  loadPaymentMethods: async () => {
    try {
      const raw = await AsyncStorage.getItem(PAYMENT_METHODS_KEY);
      const paymentMethods: PaymentMethod[] = raw ? JSON.parse(raw) : [];
      set({ paymentMethods, paymentMethodsLoaded: true });
    } catch (e) {
      console.warn('Gagal memuat payment methods:', e);
      throw e;
    }
  },
  savePaymentMethod: async (method) => {
      if (!get().paymentMethodsLoaded) {
        await get().loadPaymentMethods();
      }
      const newMethod: PaymentMethod = {
        ...method,
        id: generateId(),
      };
      const updated = [...get().paymentMethods, newMethod];
      await AsyncStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(updated));
      set({ paymentMethods: updated });
    },
  deletePaymentMethod: async (id: string) => {
    if (!get().paymentMethodsLoaded) {
      await get().loadPaymentMethods();
    }
    const removed = get().paymentMethods.find((m) => m.id === id);
    const updated = get().paymentMethods.filter((m) => m.id !== id);
    await AsyncStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(updated));
    set({ paymentMethods: updated });
    await deleteLocalFile(removed?.qrisImageUri);
  },

  exportData: async () => {
    // Baca langsung dari storage: state store bisa belum dimuat di sesi ini
    // (mis. learningData baru dimuat saat OCR jalan) — ekspor dari state
    // kosong menghasilkan backup yang bolong.
    const [history, paymentMethods, learningData, groups] = await Promise.all([
      readStoredArray(STORAGE_KEY).then((a) => a.filter(isValidBill)),
      readStoredArray(PAYMENT_METHODS_KEY) as Promise<PaymentMethod[]>,
      readStoredArray(LEARNING_KEY) as Promise<LearningData[]>,
      useGroupStore.getState().readStoredGroups(),
    ]);
    const payload: BackupPayload = {
      app: 'split-bill-kepox',
      schema: 2,
      exportedAt: new Date().toISOString(),
      history,
      paymentMethods,
      learningData,
      groups,
    };
    return JSON.stringify(payload, null, 2);
  },

  importData: async (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Teks bukan JSON yang valid. Pastikan seluruh isi file backup tersalin.');
    }
    const root = parsed as Partial<BackupPayload>;
    if (root.app !== 'split-bill-kepox' || !Array.isArray(root.history)) {
      throw new Error('Format file backup tidak dikenal. Gunakan hasil ekspor dari Split Bill.');
    }

    const isValidPayment = (entry: unknown): entry is PaymentMethod =>
      !!entry &&
      typeof entry === 'object' &&
      typeof (entry as PaymentMethod).id === 'string' &&
      ['bank', 'ewallet', 'qris'].includes((entry as PaymentMethod).type) &&
      typeof (entry as PaymentMethod).name === 'string';
    const isValidLearning = (entry: unknown): entry is LearningData =>
      !!entry &&
      typeof entry === 'object' &&
      typeof (entry as LearningData).id === 'string' &&
      typeof (entry as LearningData).rawOcrText === 'string' &&
      Array.isArray((entry as LearningData).correctedItems);

    const incomingBills = (root.history as unknown[]).filter(isValidBill);
    const incomingPayments = (Array.isArray(root.paymentMethods) ? root.paymentMethods : []).filter(
      isValidPayment,
    );
    // Path gambar QRIS lokal tidak ikut pindah perangkat — dilepas agar tidak
    // menampilkan gambar rusak setelah impor.
    const cleanPayments = incomingPayments.map(({ qrisImageUri, ...rest }) => rest);
    const incomingLearning = (Array.isArray(root.learningData) ? root.learningData : []).filter(
      isValidLearning,
    );

    // Gabung dengan isi storage saat ini (bukan state store yang mungkin
    // belum dimuat) — kalau tidak, impor bisa menimpa data lama dengan
    // daftar yang hanya berisi data impor.
    const [currentHistory, currentPayments, currentLearning] = await Promise.all([
      readStoredArray(STORAGE_KEY).then((a) => a.filter(isValidBill)),
      readStoredArray(PAYMENT_METHODS_KEY).then((a) => a.filter(isValidPayment)),
      readStoredArray(LEARNING_KEY).then((a) => a.filter(isValidLearning)),
    ]);

    const existingBillIds = new Set(currentHistory.map((b) => b.id));
    const existingPaymentIds = new Set(currentPayments.map((p) => p.id));
    const existingLearningIds = new Set(currentLearning.map((l) => l.id));

    const newBills = incomingBills.filter((b) => !existingBillIds.has(b.id));
    const newPayments = cleanPayments.filter((p) => !existingPaymentIds.has(p.id));
    const newLearning = incomingLearning
      .filter((l) => !existingLearningIds.has(l.id))
      .slice(0, MAX_LEARNING);

    const mergedHistory = [...newBills, ...currentHistory]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_HISTORY);
    const mergedPayments = [...currentPayments, ...newPayments];
    const mergedLearning = [...newLearning, ...currentLearning].slice(0, MAX_LEARNING);

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergedHistory));
    await AsyncStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(mergedPayments));
    await AsyncStorage.setItem(LEARNING_KEY, JSON.stringify(mergedLearning));
    set({
      history: mergedHistory,
      paymentMethods: mergedPayments,
      paymentMethodsLoaded: true,
      learningData: mergedLearning,
    });

    // Backup schema 1 tidak punya grup.
    const groupsAdded = Array.isArray(root.groups)
      ? await useGroupStore.getState().importGroups(root.groups)
      : 0;

    return {
      historyAdded: newBills.length,
      paymentsAdded: newPayments.length,
      learningAdded: newLearning.length,
      groupsAdded,
    };
  },
}));
