import React, { useCallback, useEffect, useState } from 'react';
import { View, TextInput, Pressable, FlatList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { TopBar } from '../components/TopBar';
import { CyberModal } from '../components/CyberModal';
import { useGroupStore } from '../store/groupStore';
import { useCyberAlert } from '../hooks/useCyberAlert';
import { colors } from '../theme';
import { AppText, fontFamilies } from '../components/AppText';
import { Ionicons } from '@expo/vector-icons';

type Props = NativeStackScreenProps<RootStackParamList, 'Groups'>;

interface GroupCardProps {
  id: string;
  name: string;
  memberCount: number;
  billCount: number;
  onPress: (id: string) => void;
  onDelete: (id: string) => void;
}

function GroupCardBase({ id, name, memberCount, billCount, onPress, onDelete }: GroupCardProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => onPress(id)}
      accessibilityRole="button"
      accessibilityLabel={`Buka grup ${name}, ${memberCount} anggota, ${billCount} struk`}
    >
      <View style={styles.flex}>
        <AppText style={styles.cardTitle} numberOfLines={1}>
          {name}
        </AppText>
        <AppText style={styles.cardMeta}>
          {memberCount} anggota • {billCount} struk
        </AppText>
      </View>
      <Pressable
        style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
        onPress={() => onDelete(id)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Hapus grup ${name}`}
      >
        <AppText style={styles.deleteBtnText}>Hapus</AppText>
      </Pressable>
    </Pressable>
  );
}
const GroupCard = React.memo(GroupCardBase);

export const GroupsScreen: React.FC<Props> = ({ navigation }) => {
  const groups = useGroupStore((s) => s.groups);
  const loadGroups = useGroupStore((s) => s.loadGroups);
  const createGroup = useGroupStore((s) => s.createGroup);
  const deleteGroup = useGroupStore((s) => s.deleteGroup);
  const { showCyberAlert, cyberAlertModal } = useCyberAlert();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const openGroup = useCallback(
    (id: string) => navigation.navigate('GroupDetail', { groupId: id }),
    [navigation],
  );
  const requestDelete = useCallback((id: string) => setPendingDelete(id), []);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) {
      showCyberAlert('Nama kosong', 'Kasih nama grupnya dulu, mis. "Kosan" atau "Tim Futsal".');
      return;
    }
    try {
      const group = await createGroup(name);
      setNewName('');
      setShowCreate(false);
      openGroup(group.id);
    } catch {
      showCyberAlert('Gagal', 'Grup baru tidak dapat dibuat. Coba lagi.');
    }
  };

  const pendingGroup = groups.find((g) => g.id === pendingDelete);

  return (
    <SafeAreaView style={styles.container}>
      <TopBar title="Grup Patungan" onBack={() => navigation.goBack()} />
      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <Pressable
            style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
            onPress={() => setShowCreate(true)}
            accessibilityRole="button"
            accessibilityLabel="Buat grup patungan baru"
          >
            <Ionicons name="add" size={18} color={colors.accent} />
            <AppText style={styles.addBtnText}>Buat Grup Patungan</AppText>
          </Pressable>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="people-outline" size={26} color={colors.accent} />
            <AppText style={styles.emptyText}>Belum ada grup</AppText>
            <AppText style={styles.emptySubtext}>
              Grup patungan mengumpulkan banyak struk jadi satu saldo berjalan
              (mis. kosan atau tim futsal) — siapa nalangin, siapa berutang,
              terhitung otomatis.
            </AppText>
          </View>
        }
        renderItem={({ item }) => (
          <GroupCard
            id={item.id}
            name={item.name}
            memberCount={item.members.length}
            billCount={item.entries.length}
            onPress={openGroup}
            onDelete={requestDelete}
          />
        )}
      />

      <CyberModal
        visible={showCreate}
        title="Grup baru"
        message="Nama grup patungan:"
        onClose={() => setShowCreate(false)}
        buttons={[
          { text: 'Batal', style: 'cancel', onPress: () => setShowCreate(false) },
          { text: 'Buat', onPress: handleCreate },
        ]}
      >
        <TextInput
          style={styles.input}
          placeholder="mis. Kosan Bu Sri"
          placeholderTextColor={colors.textDim}
          value={newName}
          onChangeText={setNewName}
          maxLength={40}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleCreate}
          accessibilityLabel="Nama grup"
        />
      </CyberModal>

      <CyberModal
        visible={pendingDelete !== null}
        title="Hapus grup"
        message={`Yakin hapus grup "${pendingGroup?.name ?? ''}"? Struk di riwayat TIDAK ikut terhapus — hanya catatan grupnya yang hilang.`}
        onClose={() => setPendingDelete(null)}
        buttons={[
          { text: 'Batal', style: 'cancel', onPress: () => setPendingDelete(null) },
          {
            text: 'Hapus',
            style: 'destructive',
            onPress: async () => {
              const id = pendingDelete;
              setPendingDelete(null);
              if (!id) return;
              try {
                await deleteGroup(id);
              } catch {
                showCyberAlert('Gagal', 'Grup gagal dihapus. Coba lagi.');
              }
            },
          },
        ]}
      />

      {cyberAlertModal}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  list: { padding: 16, paddingBottom: 40 },
  addBtn: {
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentSoft,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 14,
    minHeight: 48,
    justifyContent: 'center',
  },
  addBtnText: { color: colors.accent, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    minHeight: 64,
  },
  cardPressed: { borderColor: colors.accentBorder },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: 11, color: colors.textDim, marginTop: 4 },
  deleteBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: colors.dangerSoft,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  deleteBtnText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
  emptyBox: {
    padding: 24,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  emptyText: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 8, marginBottom: 6 },
  emptySubtext: { color: colors.textDim, fontSize: 11, textAlign: 'center', lineHeight: 17 },
  input: {
    fontFamily: fontFamilies.regular,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
});
