import React, { useRef, useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BillHistory, RootStackParamList } from '../types';
import { useBillStore } from '../store/billStore';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCyberAlert } from '../hooks/useCyberAlert';
import { TopBar } from '../components/TopBar';
import { colors } from '../theme';
import { formatMonthDay, formatRupiah } from '../utils/format';
import { AppText, fontFamilies } from '../components/AppText';

type Props = NativeStackScreenProps<RootStackParamList, 'Summary'>;

const CATEGORIES = ['Makanan', 'Nongkrong', 'Belanja', 'Lainnya'];

export const SummaryScreen: React.FC<Props> = ({ navigation, route }) => {
  const { items, members, results, subtotal, tax, service, discount = 0, grandTotal } = route.params;
  const saveBill = useBillStore((s) => s.saveBill);
  const { showCyberAlert, cyberAlertModal } = useCyberAlert();
  const [defaultTitle] = useState(() => `Tagihan ${formatMonthDay(new Date())}`);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Makanan');
  // Guard sinkron (ref) + state untuk UI: tap ganda cepat tidak boleh
  // menyimpan tagihan yang sama dua kali.
  const savingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  // Setelah tersimpan, tombol simpan berikutnya hanya membuka bill yang sama.
  const [savedBill, setSavedBill] = useState<BillHistory | null>(null);

  const handleSaveAndShare = async (autoShare: boolean = false) => {
    if (savedBill) {
      if (autoShare) navigation.navigate('ShareBill', { bill: savedBill });
      else navigation.navigate('Home');
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const saved = await saveBill({
        title: title.trim() || defaultTitle,
        category,
        items,
        members,
        results,
        tax,
        service,
        discount,
        grandTotal,
      });
      setSavedBill(saved);

      if (autoShare) {
        navigation.navigate('ShareBill', { bill: saved });
      } else {
        showCyberAlert('Tersimpan', 'Tagihan tersimpan di riwayat.', [
          { text: 'Lihat Riwayat', onPress: () => navigation.navigate('Home') },
          { text: 'Bagikan Sekarang', onPress: () => navigation.navigate('ShareBill', { bill: saved }) },
        ]);
      }
    } catch {
      showCyberAlert('Gagal', 'Gagal menyimpan ke penyimpanan lokal.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <TopBar
        title="Ringkasan Pembagian"
        onBack={() => navigation.goBack()}
        backLabel="Edit"
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Nama & kategori sebelum disimpan */}
        <View style={styles.metaCard}>
          <AppText style={styles.metaLabel}>Nama tagihan</AppText>
          <TextInput
            style={styles.titleInput}
            value={title}
            onChangeText={setTitle}
            placeholder={defaultTitle}
            placeholderTextColor={colors.textDim}
            maxLength={60}
            editable={!savedBill}
            returnKeyType="done"
            accessibilityLabel="Nama tagihan"
          />
          <AppText style={[styles.metaLabel, styles.metaLabelSpaced]}>Kategori</AppText>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => {
              const selected = category === c;
              return (
                <Pressable
                  key={c}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setCategory(c)}
                  disabled={!!savedBill}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Kategori ${c}`}
                >
                  <AppText style={[styles.chipText, selected && styles.chipTextSelected]}>{c}</AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
        {/* Ringkasan Keseluruhan Struk */}
        <View style={styles.grandCard}>
          <AppText style={styles.grandCardLabel}>Total Tagihan Struk</AppText>
          <AppText style={styles.grandTotalText}>
            {formatRupiah(grandTotal)}
          </AppText>

          <View style={styles.divider} />

          <View style={styles.rowBetween}>
            <AppText style={styles.breakdownLabel}>Subtotal Item</AppText>
            <AppText style={styles.breakdownVal}>{formatRupiah(subtotal)}</AppText>
          </View>
          <View style={styles.rowBetween}>
            <AppText style={styles.breakdownLabel}>Pajak</AppText>
            <AppText style={styles.breakdownVal}>{formatRupiah(tax)}</AppText>
          </View>
          <View style={styles.rowBetween}>
            <AppText style={styles.breakdownLabel}>Biaya Layanan</AppText>
            <AppText style={styles.breakdownVal}>{formatRupiah(service)}</AppText>
          </View>
          {discount > 0 && (
            <View style={styles.rowBetween}>
              <AppText style={[styles.breakdownLabel, { color: colors.success }]}>Diskon / Promo</AppText>
              <AppText style={[styles.breakdownVal, { color: colors.success }]}>- {formatRupiah(discount)}</AppText>
            </View>
          )}
        </View>

        <AppText style={styles.sectionTitle}>Rincian Tiap Orang</AppText>

        {/* Daftar Beban Tiap Anggota */}
        {results.map((res) => (
          <View key={res.memberId} style={styles.personCard}>
            <View style={styles.rowBetween}>
              <AppText style={styles.personName}>{res.name}</AppText>
              <AppText style={styles.personTotal}>
                {formatRupiah(res.totalBayar)}
              </AppText>
            </View>

            <View style={styles.innerBreakdown}>
              <AppText style={styles.innerDetailText}>
                Subtotal Menu: {formatRupiah(res.subtotal)}
              </AppText>
              <AppText style={styles.innerDetailText}>
                Pajak + Service: {formatRupiah((res.taxShare + res.serviceShare))}
              </AppText>
              {res.discountShare > 0 && (
                <AppText style={[styles.innerDetailText, { color: colors.success }]}>
                  Diskon: - {formatRupiah(res.discountShare)}
                </AppText>
              )}
            </View>
          </View>
        ))}

        <Pressable
          style={({ pressed }) => [styles.shareButton, (pressed || isSaving) && styles.buttonPressed]}
          onPress={() => handleSaveAndShare(true)}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSaving, busy: isSaving }}
        >
          <AppText style={styles.shareButtonText}>
            {savedBill ? 'Bagikan Tagihan' : 'Simpan & Bagikan Tagihan'}
          </AppText>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.saveButton, (pressed || isSaving) && styles.buttonPressed]}
          onPress={() => handleSaveAndShare(false)}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSaving, busy: isSaving }}
        >
          <AppText style={styles.saveButtonText}>
            {savedBill ? 'Sudah tersimpan — lihat riwayat' : 'Simpan ke Riwayat Saja'}
          </AppText>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.homeButton, pressed && styles.buttonPressed]}
          onPress={() => navigation.navigate('Home')}
          accessibilityRole="button"
        >
          <AppText style={styles.homeButtonText}>Kembali ke Halaman Utama</AppText>
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
      {cyberAlertModal}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { padding: 16 },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaLabel: { color: colors.textDim, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  metaLabelSpaced: { marginTop: 14 },
  titleInput: {
    backgroundColor: colors.bgAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    color: colors.text,
    fontSize: 14,
    fontFamily: fontFamilies.medium,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  chipText: { color: colors.textDim, fontSize: 13, fontWeight: '500' },
  chipTextSelected: { color: colors.accent, fontWeight: '600' },
  grandCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  grandCardLabel: { color: colors.textDim, fontSize: 12, letterSpacing: 0.2, fontWeight: '600' },
  grandTotalText: { color: colors.accent, fontSize: 32, fontWeight: '900', marginTop: 6, letterSpacing: 0.2 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakdownLabel: { color: colors.textFaint, fontSize: 13, marginBottom: 4 },
  breakdownVal: { color: colors.text, fontSize: 13, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 12, letterSpacing: 0.2 },
  personCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  personName: { fontSize: 15, fontWeight: '700', color: colors.text },
  personTotal: { fontSize: 15, fontWeight: '800', color: colors.success },
  innerBreakdown: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  innerDetailText: { fontSize: 11, color: colors.textDim },
  shareButton: {
    backgroundColor: colors.success,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  shareButtonText: { color: colors.ink, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  saveButton: {
    backgroundColor: colors.accent,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonPressed: { opacity: 0.75 },
  saveButtonText: { color: colors.ink, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  homeButton: {
    padding: 16,
    alignItems: 'center',
    marginBottom: 40,
  },
  homeButtonText: { color: colors.textDim, fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
});
