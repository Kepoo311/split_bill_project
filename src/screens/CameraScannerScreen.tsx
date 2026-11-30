import React, { useState, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { useCyberAlert } from '../hooks/useCyberAlert';
import { colors } from '../theme';
import { AppText } from '../components/AppText';
import { Ionicons } from '@expo/vector-icons';

type Props = NativeStackScreenProps<RootStackParamList, 'CameraScanner'>;

export const CameraScannerScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [torch, setTorch] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [isCapturing, setIsCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const { showCyberAlert, cyberAlertModal } = useCyberAlert();

  if (!permission) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
        <AppText style={styles.loadingText}>Memuat kamera...</AppText>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <View style={styles.permissionCard}>
          <AppText style={styles.permissionTitle}>Akses Kamera Diperlukan</AppText>
          <AppText style={styles.permissionText}>
            Untuk scan struk, aplikasi memerlukan izin akses kamera.
          </AppText>
          <TouchableOpacity
            style={styles.grantButton}
            onPress={requestPermission}
            accessibilityRole="button"
            accessibilityLabel="Berikan izin kamera"
          >
            <AppText style={styles.grantButtonText}>Berikan Izin</AppText>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Batal"
          >
            <AppText style={styles.cancelButtonText}>Batal</AppText>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const handleCapture = async () => {
    if (!cameraRef.current || isCapturing) return;
    setIsCapturing(true);

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        base64: false,
      });

      if (photo?.uri) {
        navigation.replace('Ocr', { imageUri: photo.uri });
      } else {
        showCyberAlert('Gagal Mengambil Foto', 'Kamera tidak menghasilkan file foto. Coba lagi.');
      }
    } catch (error) {
      console.error('Capture error:', error);
      showCyberAlert('Gagal Mengambil Foto', 'Terjadi kesalahan saat mengambil foto. Coba lagi.');
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleCameraFacing = () => {
    setFacing((current) => {
      const next = current === 'back' ? 'front' : 'back';
      if (next === 'front') setTorch(false);
      return next;
    });
  };

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        enableTorch={torch && facing === 'back'}
      />

      {/* HUD sebagai sibling overlay (tidak nested di dalam CameraView) */}
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.topHUD, { paddingTop: Math.max(insets.top + 12, 24) }]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Tutup kamera"
          >
            <AppText style={styles.closeButtonText}>Tutup</AppText>
          </TouchableOpacity>
          <View style={styles.statusBadge}>
            <AppText style={styles.statusBadgeText}>Mode Scan</AppText>
          </View>
          <View style={styles.topRightActions}>
            {facing === 'back' && (
              <TouchableOpacity
                style={[styles.iconButton, torch && styles.iconButtonActive]}
                onPress={() => setTorch((t) => !t)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={torch ? 'Matikan lampu kilat' : 'Nyalakan lampu kilat'}
                accessibilityState={{ selected: torch }}
              >
                <Ionicons
                  name={torch ? 'flash' : 'flash-off-outline'}
                  size={20}
                  color={torch ? colors.ink : colors.text}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={toggleCameraFacing}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Balik kamera"
            >
              <Ionicons name="camera-reverse-outline" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.scanFrameContainer} pointerEvents="none">
          <View style={styles.scanFrame}>
            <View style={[styles.corner, styles.cornerTopLeft]} />
            <View style={[styles.corner, styles.cornerTopRight]} />
            <View style={[styles.corner, styles.cornerBottomLeft]} />
            <View style={[styles.corner, styles.cornerBottomRight]} />

            <View style={styles.centerGuide}>
              <AppText style={styles.guideText}>Posisikan Struk</AppText>
              <AppText style={styles.guideSubtext}>di dalam bingkai</AppText>
            </View>
          </View>
        </View>

        <View style={[styles.bottomPanel, { paddingBottom: Math.max(insets.bottom + 20, 32) }]}>
          <View style={styles.instructionBox}>
            <AppText style={styles.instructionText}>
              Pastikan pencahayaan cukup dan struk dalam fokus
            </AppText>
          </View>

          <TouchableOpacity
            style={[styles.captureButton, isCapturing && styles.captureButtonDisabled]}
            onPress={handleCapture}
            disabled={isCapturing}
            accessibilityRole="button"
            accessibilityLabel="Ambil foto struk"
            accessibilityState={{ disabled: isCapturing, busy: isCapturing }}
          >
            {isCapturing ? (
              <ActivityIndicator size="large" color={colors.ink} />
            ) : (
              <View style={styles.captureButtonInner}>
                <AppText style={styles.captureButtonText}>Scan</AppText>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {cyberAlertModal}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgAlt },
  overlay: { flex: 1 },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { color: colors.textDim, fontSize: 14, marginTop: 12 },
  permissionContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permissionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    maxWidth: 340,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.accent,
    letterSpacing: 0.2,
    marginBottom: 12,
  },
  permissionText: {
    fontSize: 13,
    color: colors.textFaint,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  grantButton: {
    backgroundColor: colors.accent,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 32,
    borderRadius: 10,
    marginBottom: 10,
  },
  grantButtonText: { color: colors.ink, fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
  cancelButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  cancelButtonText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  topHUD: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: 'rgba(11, 17, 32, 0.72)',
  },
  closeButton: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingHorizontal: 12,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 8,
  },
  closeButtonText: { color: colors.danger, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  statusBadge: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusBadgeText: { color: colors.accent, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  topRightActions: { flexDirection: 'row', gap: 8 },
  iconButton: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  scanFrameContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  scanFrame: {
    width: '100%',
    aspectRatio: 0.7,
    maxHeight: 500,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: colors.accent,
    borderWidth: 3,
  },
  cornerTopLeft: { top: 0, left: 0, borderBottomWidth: 0, borderRightWidth: 0 },
  cornerTopRight: { top: 0, right: 0, borderBottomWidth: 0, borderLeftWidth: 0 },
  cornerBottomLeft: { bottom: 0, left: 0, borderTopWidth: 0, borderRightWidth: 0 },
  cornerBottomRight: { bottom: 0, right: 0, borderTopWidth: 0, borderLeftWidth: 0 },
  centerGuide: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  guideText: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  guideSubtext: {
    color: colors.textDim,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  bottomPanel: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: 'rgba(11, 17, 32, 0.72)',
    alignItems: 'center',
  },
  instructionBox: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  instructionText: {
    color: colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 16,
  },
  captureButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: colors.accentBorder,
  },
  captureButtonDisabled: {
    backgroundColor: colors.line,
    borderColor: colors.border,
  },
  captureButtonInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(11, 17, 32, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
