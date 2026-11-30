import React from 'react';
import { View, Modal, ScrollView, Pressable, StyleSheet } from 'react-native';
import { ChangelogEntry } from '../constants/changelog';
import { colors } from '../theme';
import { AppText } from './AppText';

interface ChangelogModalProps {
  visible: boolean;
  entry: ChangelogEntry | null;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({
  visible,
  entry,
  onClose,
}) => {
  if (!visible || !entry) return null;

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup catatan pembaruan"
        />
        <View style={styles.container}>
          <View style={styles.header}>
            <AppText style={styles.title} accessibilityRole="header">Apa yang baru?</AppText>
            <AppText style={styles.version}>v{entry.version} · {entry.date}</AppText>
          </View>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {entry.items.map((item, i) => (
              <View key={i} style={styles.itemRow}>
                <AppText style={styles.bullet}>•</AppText>
                <AppText style={styles.itemText}>{item}</AppText>
              </View>
            ))}
          </ScrollView>
          <Pressable
            style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Tutup"
          >
            <AppText style={styles.closeBtnText}>Tutup</AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 17, 32, 0.88)',
    justifyContent: 'center',
    padding: 20,
  },
  container: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  version: {
    fontSize: 13,
    color: colors.textDim,
  },
  list: { maxHeight: 300 },
  listContent: { gap: 10 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    fontSize: 15,
    color: colors.accent,
    marginTop: 1,
  },
  itemText: {
    flex: 1,
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
  },
  closeBtn: {
    marginTop: 20,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
  },
  closeBtnPressed: { opacity: 0.75 },
  closeBtnText: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 15,
  },
});
