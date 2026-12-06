import React from 'react';
import {
  Modal,
  View,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { colors } from '../theme';
import { AppText } from './AppText';

export interface CyberModalButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

interface CyberModalProps {
  visible: boolean;
  title: string;
  message?: string;
  children?: React.ReactNode;
  buttons?: CyberModalButton[];
  onClose?: () => void;
}

/**
 * Dialog standar. Konten `children` dibungkus ScrollView ber-maxHeight agar
 * daftar panjang (grup, anggota, struk) tidak meluber keluar layar, dan
 * KeyboardAvoidingView agar input di dalam dialog tidak tertutup keyboard.
 * Backdrop = Pressable sibling (bukan pembungkus) supaya gesture scroll di
 * dalam kartu tidak direbut oleh handler tap backdrop.
 */
export const CyberModal: React.FC<CyberModalProps> = ({
  visible,
  title,
  message,
  children,
  buttons = [{ text: 'OK', style: 'default' }],
  onClose,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup dialog"
        />
        <View style={styles.card}>
          <AppText style={styles.title} accessibilityRole="header">{title}</AppText>

          {/* Pesan + children dibungkus satu ScrollView: teks panjang (mis. teks
              OCR mentah) tidak lagi mendorong baris tombol keluar kartu. */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {message ? <AppText style={styles.message}>{message}</AppText> : null}
            {children}
          </ScrollView>

          <View style={styles.buttonRow}>
            {buttons.map((btn, idx) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';

              return (
                <Pressable
                  key={idx}
                  style={({ pressed }) => [
                    styles.button,
                    isCancel && styles.buttonCancel,
                    isDestructive && styles.buttonDestructive,
                    !isCancel && !isDestructive && styles.buttonPrimary,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => {
                    if (btn.onPress) btn.onPress();
                    else if (onClose) onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={btn.text}
                >
                  <AppText
                    style={[
                      styles.buttonText,
                      isCancel && styles.buttonTextCancel,
                      isDestructive && styles.buttonTextDestructive,
                      !isCancel && !isDestructive && styles.buttonTextPrimary,
                    ]}
                  >
                    {btn.text}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 17, 32, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.bgAlt,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
    overflow: 'hidden',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  message: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
    marginBottom: 12,
  },
  body: { flexShrink: 1 },
  bodyContent: { paddingBottom: 2 },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  buttonPressed: { opacity: 0.75 },
  buttonPrimary: {
    backgroundColor: colors.accent,
  },
  buttonCancel: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonDestructive: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  buttonTextPrimary: {
    color: colors.ink,
  },
  buttonTextCancel: {
    color: colors.textMuted,
  },
  buttonTextDestructive: {
    color: colors.danger,
  },
});
