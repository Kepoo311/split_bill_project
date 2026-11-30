import * as FileSystem from 'expo-file-system/legacy';

/**
 * Hapus file salinan lokal milik aplikasi (QRIS, bukti transfer) secara
 * best-effort. Hanya file di dalam documentDirectory yang disentuh — URI
 * lain (galeri, cache sistem) bukan milik app dan tidak boleh dihapus.
 */
export const deleteLocalFile = async (uri: string | undefined): Promise<void> => {
  if (!uri || !FileSystem.documentDirectory || !uri.startsWith(FileSystem.documentDirectory)) {
    return;
  }
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // File yatim tidak merusak data — cukup diabaikan.
  }
};
