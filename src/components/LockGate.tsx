import React, { useCallback, useEffect, useState } from 'react';
import { View, Pressable, AppState, StyleSheet } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { useUpdateStore } from '../store/updateStore';
import { colors } from '../theme';
import { AppText } from './AppText';
import { Ionicons } from '@expo/vector-icons';

/**
 * Gerbang kunci biometrik: menutup aplikasi dengan overlay sampai sidik
 * jari/pola/PIN diverifikasi. Terkunci ulang setiap kali aplikasi masuk
 * background. Perangkat tanpa biometrik terdaftar tidak dikunci agar
 * pengguna tidak terkunci keluar.
 *
 * Overlay digambar DI ATAS children (bukan menggantikannya) supaya navigasi
 * dan input yang belum disimpan tidak hilang saat user pindah sebentar ke
 * aplikasi lain (WA, m-banking) lalu kembali.
 */
export const LockGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const biometricLock = useUpdateStore((s) => s.biometricLock);
  const prefsLoaded = useUpdateStore((s) => s.prefsLoaded);
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(false);

  const tryUnlock = useCallback(async () => {
    setChecking(true);
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) {
        // Biometrik tidak tersedia/terdaftar — kunci dimatikan implisit.
        setUnlocked(true);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Buka Split Bill',
        cancelLabel: 'Batal',
      });
      if (result.success) setUnlocked(true);
    } catch {
      // Gagal memanggil modul biometrik — biarkan tombol "Buka" bisa dicoba lagi.
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    useUpdateStore.getState().loadPrefs();
  }, []);

  useEffect(() => {
    // Dijalankan sebagai microtask — setState dijalankan di luar body effect
    // sinkron (react-hooks/set-state-in-effect).
    if (prefsLoaded && biometricLock && !unlocked) {
      Promise.resolve().then(() => tryUnlock());
    }
  }, [prefsLoaded, biometricLock, unlocked, tryUnlock]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (!useUpdateStore.getState().biometricLock) return;
      if (state === 'background') setUnlocked(false);
    });
    return () => subscription.remove();
  }, []);

  // Sebelum preferensi terbaca, tutup layar polos agar konten tidak sempat
  // terlihat sekilas saat kunci aktif.
  const showBlank = !prefsLoaded;
  const showLock = prefsLoaded && biometricLock && !unlocked;

  return (
    <View style={styles.root}>
      {children}
      {showBlank && <View style={styles.overlay} />}
      {showLock && (
        <View style={[styles.overlay, styles.lockContent]}>
          <Ionicons name="lock-closed-outline" size={34} color={colors.accent} />
          <AppText style={styles.title}>Split Bill terkunci</AppText>
          <AppText style={styles.message}>
            Verifikasi dengan sidik jari, wajah, atau PIN untuk melanjutkan.
          </AppText>
          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            onPress={tryUnlock}
            disabled={checking}
            accessibilityRole="button"
            accessibilityLabel="Buka dengan biometrik"
          >
            <AppText style={styles.buttonText}>{checking ? 'Memeriksa…' : 'Buka'}</AppText>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    zIndex: 100,
    elevation: 100,
  },
  lockContent: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  message: {
    fontSize: 12,
    color: colors.textDim,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
  },
  button: {
    backgroundColor: colors.accent,
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: colors.ink, fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
});
