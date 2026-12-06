export const CHANGELOG = [
  {
    version: '1.2.2',
    date: '2026-12-06',
    items: [
      'Parser struk kini mendukung lebih banyak jenis nota: item setelah baris diskon/promo tidak lagi hilang',
      'Dukungan struk pasar/toko buah (berat 1,25 KG / 250 GR) dan satuan 2 BKS / 1 PCS',
      'Dukungan struk dengan harga di depan nama (IDR / Rp. / "15.000,-"), nominal sen ("Rp 23.000,00"), dan format "2 x 15.000 = 30.000"',
      'Nama toko di bagian atas struk tidak lagi ikut menempel ke nama item pertama',
      'Struk pesan-antar: ongkir dan biaya kemasan otomatis masuk Biaya Layanan',
      'Baris pembulatan, pembulatan senyap pada Grand Total, dan catatan "harga sudah termasuk pajak" tidak lagi membuat total meleset',
      'Nomor HP/WA di baris "pelayanan hub ..." tidak lagi terbaca sebagai Biaya Layanan, dan item terakhir tidak hilang saat barisnya menempel dengan label Total',
      'Item tidak lagi hilang ketika label "Dine In" tercetak di tengah daftar menu dan ikut menempel pada nama item',
      'Hasil scan ulang foto yang sama tidak lagi memakai koreksi lama: cache belajar OCR kini mengikuti versi parser, jadi perbaikan terbaru selalu dipakai',
      'Peringatan halus di layar menu bila jumlah item terbaca kurang dari "Total Items" di struk',
      'Nominal dengan spasi di dalam sen ("Rp 25.000, 00") dari hasil OCR kini tetap terbaca, dan tombol Salin/Tutup di dialog tetap terlihat meski teksnya panjang',
    ],
  },
  {
    version: '1.2.1',
    date: '2026-11-30',
    items: [
      'Backup & impor data kini menyertakan Grup Patungan (saldo, penalang, dan status pelunasan)',
      'Kunci biometrik tidak lagi menghapus input/form yang belum disimpan saat pindah sebentar ke aplikasi lain',
      'Kamera scan struk kini dilengkapi tombol lampu kilat (Flash/Torch) untuk tempat redup',
      'Ringkasan tagihan kini bisa langsung diberi nama & kategori sebelum disimpan, serta mencegah simpan ganda',
      'Perbaikan tampilan chip filter kategori di Beranda agar tidak terpotong di Android, plus modal daftar struk grup yang bisa di-scroll',
      'Tampilan popup pembaruan (Changelog) kini serasi dark-mode dan muncul rapi setelah masuk Beranda',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-10-24',
    items: [
      'Tampilan baru yang lebih profesional: font IBM Plex Sans, ikon vektor menggantikan emoji, dan bahasa UI yang lebih tenang',
      'Ikon pembaruan di Beranda (di samping Pengaturan): titik emas menyala saat ada versi baru — ketuk untuk cek/pasang manual',
      'Cek pembaruan lebih sering: otomatis setiap app kembali dibuka dan tiap 15 menit saat aktif — bukan hanya saat app di-restart',
      'Tata letak lebih rapi: tombol Grup/Statistik sejajar sama tinggi, chip filter kategori lebih lega dan nyaman ditekan',
    ],
  },
  {
    version: '1.1.1',
    date: '2026-10-24',
    items: [
      'Pencarian riwayat: ketik judul, nama item, atau nama anggota — langsung tersaring, gabisa dikombinasi dengan filter kategori',
      'Tema baru "Trust Gold": navy slate yang tenang + aksen emas premium — tetap dark mode penuh dengan kontras teks tersertifikasi WCAG AA',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-10-24',
    items: [
      'Statistik interaktif: filter Hari Ini / 7 Hari / Bulan Ini, chart bisa di-tap untuk melihat rincian tagihan per periode',
      'Bagikan tagihan sebagai GAMBAR — kartu ringkasan bergaya rapi, siap dikirim ke grup WA',
      'Kunci biometrik: proteksi sidik jari/wajah/PIN saat membuka aplikasi (Pengaturan › Keamanan)',
      'Pembaruan runtime: update OTA kini terikat versi aplikasi — jelas kapan perlu install APK baru',
    ],
  },
  {
    version: '1.0.9',
    date: '2026-10-24',
    items: [
      'Kartu "CARA BERESIN TAGIHAN" di grup: daftar transfer minimum — mis. "Saya bayar Rp 20.000 ke Ripa" — terhitung otomatis biar semua impas',
      'Teks saldo anggota kini eksplisit: "Bayar Rp X ke Y" / "Menerima Rp X dari ..." — bukan lagi angka +/- polos',
      'Status lunas kini hanya untuk anggota yang berutang; yang menalangi tidak punya opsi lunas',
      'Tombol "Tagih" per transfer: kirim pesan tagihan siap-jadi ke WhatsApp',
    ],
  },
  {
    version: '1.0.8',
    date: '2026-10-24',
    items: [
      'GRUP PATUNGAN: kumpulkan banyak struk jadi satu saldo berjalan — kosan, tim futsal, kantor',
      'Catat siapa yang menalangi tiap struk; saldo +diterima/−berutang tiap anggota terhitung otomatis dan selalu imbang',
      'Tandai anggota lunas — lampiran bukti transfer OPSIONAL (bisa dengan atau tanpa foto)',
      'Anggota antar struk digabung otomatis berdasarkan nama',
    ],
  },
  {
    version: '1.0.7',
    date: '2026-10-24',
    items: [
      'Aplikasi kini benar-benar belajar dari koreksimu: struk yang pernah kamu koreksi langsung tampil benar saat di-scan ulang',
      'Salah baca nama item (mis. "MlE AYAM") otomatis diperbaiki dari koreksi lamamu di merchant yang sama',
      'Peringatan hijau muncul di hasil scan saat koreksi lamamu diterapkan',
    ],
  },
  {
    version: '1.0.6',
    date: '2026-10-24',
    items: [
      'Ekspor & impor data: backup seluruh riwayat, metode pembayaran, dan koreksi OCR ke file .json — ada di Pengaturan › Data & Backup',
      'Data tersimpan lebih aman: ganti HP atau uninstall tidak lagi berarti kehilangan riwayat',
    ],
  },
  {
    version: '1.0.5',
    date: '2026-10-24',
    items: [
      'Perbaikan kritis: tagihan dengan diskon sebesar total tidak lagi memunculkan tagihan Rp 1 — total semua orang selalu persis sama dengan grand total',
      'Biaya layanan pada tagihan tanpa item kini dibagi rata ke semua anggota',
      'Lebih stabil: koreksi OCR tidak lagi tersimpan ganda & dibatasi jumlahnya; kegagalan penyimpanan selalu ditampilkan, bukan diam-diam',
    ],
  },
  {
    version: '1.0.4',
    date: '2026-10-24',
    items: [
      'Rebuild UI: tema terpusat (design tokens), header konsisten di semua halaman, tombol dengan efek tekan, kartu lebih bersih tanpa glow berlebihan',
      'Performa: format rupiah & tanggal di-cache, langganan store per-field, daftar item memoized',
      'Gambar kini memakai expo-image: cache bawaan + transisi halus',
      'Error boundary: app tidak lagi mati diam-diam saat tampilan error',
      'Ukuran aplikasi lebih ramping: modul share duplikat dihapus',
    ],
  },
  {
    version: '1.0.3',
    date: '2026-10-24',
    items: [
      'Banner pembaruan di Beranda: tombol Update/Restart muncul saat ada versi baru',
      'Setting baru: mode Update Otomatis / Manual + tombol Cek Pembaruan Sekarang',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-10-24',
    items: [
      'Kritis: parser OCR kembali mendeteksi item dari struk (crypto.randomUUID tidak tersedia di mesin React Native, semua hasil scan jatuh ke input manual)',
      'ID item, anggota, dan riwayat kini punya fallback UUID v4 yang aman di semua platform',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-10-23',
    items: [
      'Perbaikan kritis: item tanpa pemilik kini dibagi rata ke semua anggota (uang tidak lagi hilang)',
      'Pembulatan per orang menggunakan largest-remainder: total bayar persis sama grand total',
      'Simpan riwayat sekarang gagal = error dilempar (bukan diam-diam hilang)',
      'ID pakai crypto.randomUUID() — tabrakan Date.now() tidak mungkin',
      'Validasi diskon melebihi tagihan: blokir + alert sebelum lanjut',
      'Cap riwayat 200 entri: storage tidak bocor',
      'EAS Update aktif: perbaikan JS otomatis ke semua user tanpa update Play Store/App Store',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-10-19',
    items: [
      'Rilis awal: scan struk OCR, bagi tagihan, riwayat, QRIS, pembelajaran AI',
    ],
  },
] as const;

export type ChangelogEntry = typeof CHANGELOG[number];