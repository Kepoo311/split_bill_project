import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BillGroup, BillHistory } from '../types';
import { generateId } from '../utils/ids';
import { mergeGroupMembers } from '../utils/groupBalance';
import { deleteLocalFile } from '../utils/localFiles';

const GROUPS_KEY = '@split_bill_groups_v1';

interface GroupState {
  groups: BillGroup[];
  loaded: boolean;
  loadGroups: () => Promise<void>;
  createGroup: (name: string) => Promise<BillGroup>;
  deleteGroup: (id: string) => Promise<void>;
  renameGroup: (id: string, name: string) => Promise<void>;
  addBillToGroup: (groupId: string, bill: BillHistory, payerId: string | null) => Promise<void>;
  removeEntry: (groupId: string, billId: string) => Promise<void>;
  /** Tandai anggota lunas; bukti transfer opsional (path file lokal permanen). */
  settleMember: (groupId: string, memberId: string, proofUri?: string) => Promise<void>;
  unsettleMember: (groupId: string, memberId: string) => Promise<void>;
  /** Isi grup langsung dari storage (untuk backup) — melempar bila gagal dibaca. */
  readStoredGroups: () => Promise<BillGroup[]>;
  /** Gabungkan grup hasil impor backup berdasarkan id; mengembalikan jumlah grup baru. */
  importGroups: (incoming: unknown[]) => Promise<number>;
}

const isValidGroup = (g: unknown): g is BillGroup =>
  !!g &&
  typeof g === 'object' &&
  typeof (g as BillGroup).id === 'string' &&
  typeof (g as BillGroup).name === 'string' &&
  Array.isArray((g as BillGroup).members) &&
  Array.isArray((g as BillGroup).entries);

const persist = async (groups: BillGroup[]) => {
  await AsyncStorage.setItem(GROUPS_KEY, JSON.stringify(groups));
};

const updateGroup = (
  groups: BillGroup[],
  groupId: string,
  transform: (group: BillGroup) => BillGroup,
): BillGroup[] => groups.map((g) => (g.id === groupId ? transform(g) : g));

const proofUrisOf = (group: BillGroup | undefined): string[] =>
  group
    ? Object.values(group.settlements ?? {})
        .map((s) => s.proofUri)
        .filter((u): u is string => !!u)
    : [];

export const useGroupStore = create<GroupState>((set, get) => {
  /**
   * Semua mutasi berangkat dari daftar grup yang SUDAH dimuat. Tanpa ini,
   * mutasi dari screen yang belum memanggil loadGroups (mis. "Tambah ke
   * Grup" di detail riwayat) akan menulis [grupBaru] dan menimpa semua grup
   * lama di storage.
   */
  const current = async (): Promise<BillGroup[]> => {
    if (!get().loaded) await get().loadGroups();
    if (!get().loaded) throw new Error('Data grup belum dapat dibaca.');
    return get().groups;
  };

  return {
    groups: [],
    loaded: false,

    loadGroups: async () => {
      try {
        const raw = await AsyncStorage.getItem(GROUPS_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const groups = Array.isArray(parsed)
          ? parsed.filter(isValidGroup).map((g) => ({ ...g, settlements: g.settlements ?? {} }))
          : [];
        set({ groups, loaded: true });
      } catch (e) {
        // `loaded` sengaja tetap false: mutasi akan menolak menulis daripada
        // menimpa data yang gagal terbaca.
        console.warn('Gagal memuat grup:', e);
      }
    },

    createGroup: async (name) => {
      const groups = await current();
      const cleanName = name.trim();
      const group: BillGroup = {
        id: generateId(),
        name: cleanName || 'Grup Patungan',
        createdAt: new Date().toISOString(),
        members: [],
        entries: [],
        settlements: {},
      };
      const updated = [group, ...groups];
      await persist(updated);
      set({ groups: updated });
      return group;
    },

    deleteGroup: async (id) => {
      const groups = await current();
      const removed = groups.find((g) => g.id === id);
      const updated = groups.filter((g) => g.id !== id);
      await persist(updated);
      set({ groups: updated });
      await Promise.all(proofUrisOf(removed).map(deleteLocalFile));
    },

    renameGroup: async (id, name) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const updated = updateGroup(await current(), id, (g) => ({ ...g, name: cleanName }));
      await persist(updated);
      set({ groups: updated });
    },

    addBillToGroup: async (groupId, bill, payerId) => {
      const updated = updateGroup(await current(), groupId, (g) => {
        // Anggota bill digabung berdasarkan nama; penalang harus anggota grup.
        const members = mergeGroupMembers(g.members, bill.members);
        const safePayerId =
          payerId && members.some((m) => m.id === payerId) ? payerId : null;
        const entries = g.entries.some((e) => e.billId === bill.id)
          ? g.entries
          : [...g.entries, { billId: bill.id, payerId: safePayerId, addedAt: new Date().toISOString() }];
        return { ...g, members, entries };
      });
      await persist(updated);
      set({ groups: updated });
    },

    removeEntry: async (groupId, billId) => {
      const updated = updateGroup(await current(), groupId, (g) => ({
        ...g,
        entries: g.entries.filter((e) => e.billId !== billId),
      }));
      await persist(updated);
      set({ groups: updated });
    },

    settleMember: async (groupId, memberId, proofUri) => {
      const groups = await current();
      const previousProof = groups.find((g) => g.id === groupId)?.settlements[memberId]?.proofUri;
      const updated = updateGroup(groups, groupId, (g) => ({
        ...g,
        settlements: {
          ...g.settlements,
          [memberId]: {
            settledAt: new Date().toISOString(),
            ...(proofUri ? { proofUri } : {}),
          },
        },
      }));
      await persist(updated);
      set({ groups: updated });
      if (previousProof && previousProof !== proofUri) await deleteLocalFile(previousProof);
    },

    unsettleMember: async (groupId, memberId) => {
      const groups = await current();
      const previousProof = groups.find((g) => g.id === groupId)?.settlements[memberId]?.proofUri;
      const updated = updateGroup(groups, groupId, (g) => {
        const settlements = { ...g.settlements };
        delete settlements[memberId];
        return { ...g, settlements };
      });
      await persist(updated);
      set({ groups: updated });
      await deleteLocalFile(previousProof);
    },

    readStoredGroups: async () => {
      const raw = await AsyncStorage.getItem(GROUPS_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isValidGroup) : [];
    },

    importGroups: async (incoming) => {
      const groups = await current();
      const existingIds = new Set(groups.map((g) => g.id));
      // Bukti transfer = file lokal perangkat asal; tidak ikut pindah.
      const fresh = incoming
        .filter(isValidGroup)
        .filter((g) => !existingIds.has(g.id))
        .map((g) => ({
          ...g,
          settlements: Object.fromEntries(
            Object.entries(g.settlements ?? {}).map(([memberId, s]) => [
              memberId,
              { settledAt: s.settledAt },
            ]),
          ),
        }));
      if (fresh.length === 0) return 0;
      const updated = [...groups, ...fresh];
      await persist(updated);
      set({ groups: updated });
      return fresh.length;
    },
  };
});
