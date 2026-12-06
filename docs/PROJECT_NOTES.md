# Project Notes — Split Bill By KepoX

Pengetahuan operasional proyek ini (untuk manusia & agent). Terakhir diperbarui: **2026-10-24, v1.2.0**.

## Status snapshot

| Item | Nilai |
|---|---|
| Versi app | `1.2.0` (runtime policy `appVersion`, `com.anonymous.SplitBillApp`, Android-only) |
| Stack Expo | Expo SDK `~57.0.31`, React Native `^0.86.3`, React `^19.2.3`, TypeScript `~6.0.3` |
| Native workflow | **CNG** (`/android` & `/ios` di-gitignore; config via `app.json` + plugins) |
| Dev client & native | `expo-dev-client`, ML Kit OCR (`@react-native-ml-kit/text-recognition`), `react-native-share`, `react-native-view-shot`, `expo-camera`, `expo-image-picker`, `expo-local-authentication` |
| EAS | Owner `kepoxx`, `projectId: 20466dcc-2296-4b56-a5ad-04f88c034647`, `appVersionSource: local`, `requireCommit: true` |
| Channel OTA | `preview` (Android APK internal), `production` (APK); cek OTA saat launch, tiap 4 jam, & foreground (throttle 15m) |
| Test | `npm test` — 286 check di 9 suite (`scripts/test-*.ts`), semua harus hijau |
| Lint | `npx expo lint` (ESLint flat `eslint-config-expo/flat`) — dipertahankan **0 masalah** |
| CI | GitHub Actions (`.github/workflows/ci.yml`): Node 22 → `npm ci → tsc → lint → test` tiap push/PR |
| Distribusi | APK internal via EAS + GitHub Release (tag `Beta`, rolling) |
| Font | IBM Plex Sans via `expo-font`; semua teks UI lewat `src/components/AppText.tsx` |
| Entry & Navigasi | `index.js` → `App.js` (`ErrorBoundary → LockGate → AppNavigator`) — **React Navigation v7** (`native-stack`, bukan Expo Router) |

## ⚠️ Aturan v1.2.0 (font native)

Sejak v1.2.0 bundle JS meng-import `expo-font` + `@expo-google-fonts/ibm-plex-sans` (modul native).
**JANGAN PERNAH `eas update` menarget runtime 1.1.x** — install lama tidak punya modul itu dan OTA-nya akan crash saat load. Install 1.1.x hanya bisa naik lewat APK.

Aturan UI sejak v1.2.0:
- Teks baru SELALU pakai `AppText` (bukan `Text` mentah) — Android tidak bisa mensintesis bold untuk custom family; `AppText` memetakan `fontWeight` ke file font (400/500/600/700). Style `TextInput` diberi `fontFamily` eksplisit.
- Konstanta `@expo-google-fonts/*` bertipe `number` (aset font), BUKAN string nama family — jangan di-assign ke `fontFamily`. Nama family = key yang dipakai `useFonts()` di `App.js`.
- Ikon UI = Ionicons (`@expo/vector-icons`); emoji hanya untuk konten pesan WhatsApp/changelog, bukan chrome UI.
- Gaya bahasa: sentence case (tanpa ALL-CAPS seksi), `letterSpacing` maks ±0.4, tanpa glow/cyber overlay.

## 🔑 OTA vs Build Ulang — WAJIB PAHAM

OTA (`eas update`) hanya mengirim **bundle JS**. Perubahan native TIDAK PERNAH sampai lewat OTA.

**Cukup OTA:** semua perubahan `src/**` (screen, component, store, utils, hooks, tema, changelog), `App.js`, `scripts/**`, README, CI, dependency pure-JS.

**Wajib `eas build`:**
- Tambah/hapus/upgrade paket dengan kode native (apa pun `expo-*` ber-native, `react-native-*`)
- `app.json`: daftar `plugins`, `permissions`, `android.package`, `expo-build-properties`, ikon
- **Bump `expo.version`** — dengan policy `appVersion`, bump versi = runtime baru = APK lama TERPUTUS dari OTA sampai install build baru. Jangan bump `app.json` kalau hanya kirim OTA; untuk memunculkan popup Changelog setelah OTA, cukup tambahkan entri versi baru (mis. `1.2.1`) di `src/constants/changelog.ts`.

```bash
# OTA (JS-only) — WAJIB --environment. eas-cli >= 28 juga WAJIB --message,
# dan `npx` di mesin ini butuh -y (tanpa itu npx menggantung menunggu prompt
# "Need to install eas-cli").
npx -y eas-cli@latest update --branch preview --platform android --environment production --message "ringkas perubahan" --non-interactive

# Build native — JANGAN pakai --environment (ditolak)
npx -y eas-cli@latest build -p android --profile preview --non-interactive
```

⚠️ `eas update` ≠ `git push` — jalankan **keduanya**.
⚠️ **Policy `fingerprint` DILARANG dipakai di mesin Windows ini** — pernah gagal 2× (fingerprint meng-hash `package-lock.json` + `node_modules`; checkout CRLF ≠ server LF → "runtime version mismatch"). Syarat coba lagi: `.gitattributes` LF + `rm -rf node_modules && npm ci`. `cli.appVersionSource` harus `local` (remote bikin error fase Configure expo-updates).

## Rilis lengkap (native)

1. `eas build -p android --profile preview` (~10 menit, pantau `eas build:list`)
2. Ambil artifact URL → update **GitHub Release tag `Beta`** via REST API (gh CLI tidak terpasang; kredensial dari `git credential fill`): PATCH nama/notes → DELETE asset lama → POST APK baru ke `uploads.github.com` (host ini kadang gagal DNS — **retry dengan backoff**) → `git tag -f Beta HEAD && git push -f origin Beta`
3. Setelah itu OTA normal lagi menarget runtime baru

## Peta arsitektur

```
src/
├── navigation/AppNavigator.tsx  # Native stack (13 screen) + ChangelogModal + useAppUpdates
├── screens/                     # Splash, Home, CameraScanner, Ocr, ManualBill, Split, Summary,
│                                # HistoryDetail, ShareBill, Groups, GroupDetail, Stats, Settings
├── components/                  # AppText, TopBar, LockGate, ErrorBoundary, CyberModal, ChangelogModal, UpdateBanner
├── hooks/                       # useAppUpdates (siklus OTA), useCyberAlert
├── constants/changelog.ts       # Data changelog in-app
├── types/index.ts               # Model data (BillHistory, BillGroup, dll) & RootStackParamList
├── utils/ocrParser.ts           # parser struk murni — 8 suite test JANGAN rusakin invariant
│                                # (predikat isSummaryLine vs isAdjustmentLine, lihat bagian "Cakupan format struk")
├── utils/ocrLearning.ts         # fitur belajar: cache koreksi + kamus merchant (re-parse data lama)
├── utils/ocrProcessor.ts        # rekonstruksi baris visual dari blok ML Kit
├── utils/calculateSplit.ts      # UANG — invariant: Σ totalBayar = grandTotal PERSIS
├── utils/groupBalance.ts        # saldo grup (Σ = 0) + netting transfer minimum (maks n-1)
├── utils/stats.ts               # statistik; dayKey WAJIB zero-pad (rentang string compare)
├── utils/historyFilter.ts       # filter & pencarian riwayat struk
├── utils/format.ts              # formatter Intl di-cache — JANGAN `toLocaleString` inline di render
├── utils/ids.ts                 # generateId() — Hermes TIDAK punya crypto.randomUUID
├── store/billStore.ts           # riwayat/pembayaran/learning; semua mutasi write-before-state + THROW
├── store/groupStore.ts          # grup patungan (settlement + bukti TF opsional)
├── store/updateStore.ts         # OTA + changelog + preferensi (autoUpdate, biometricLock)
├── theme.ts                     # design tokens — JANGAN hardcode hex baru
scripts/test-*.ts                # 7 suite test (dijalankan npm test)
```

Config plugins aktif di `app.json`: `expo-build-properties` (Android ProGuard + shrinkResources), `expo-image-picker` (teks permission ID), `react-native-share` (`enableBase64ShareAndroid: false`), `expo-splash-screen`, `expo-image`, `expo-font`.

## Konvensi kode (yang sudah diterapkan — pertahankan)

- Warna via token `colors.*` dari `theme.ts`; formatter via `utils/format.ts`
- Zustand: **selector per-field** (`useBillStore((s) => s.x)`), bukan destructuring seluruh store
- Baris list: `React.memo` + callback `useCallback`; komponen baru pakai `Pressable` (JANGAN nest TouchableOpacity di dalam TouchableOpacity)
- Mutasi store: tulis storage DULU baru `set()`, throw saat gagal; UI wajib try/catch + alert (jangan `console.warn` diam)
- Efek yang memicu setState sinkron → bungkus `Promise.resolve().then(...)` (aturan lint set-state-in-effect)
- Aksesibilitas: `accessibilityRole`/`accessibilityLabel`, tap target ≥44pt
- `switch` ke policy data baru → pikirkan validasi/migrasi di loader (`isValidBill` pola)

## Cakupan format struk (parser OCR)

`utils/ocrParser.ts` menangani beberapa tata letak sekaligus. Aturan desain yang
sudah dilindungi test (`scripts/test-ocr-parser.ts`, `test-real-receipts.ts`,
`test-ocr-formats.ts`) — **jangan disederhanakan tanpa menjalankan `npm test`**:

- **Dua kelas footer.** `isSummaryLine` (subtotal/total/tunai/kembali/EDC/QRIS,
  termasuk varian `jumlah bayar`, `total belanja`, `harga jual`) **menghentikan**
  parsing; `isAdjustmentLine` (diskon/promo/voucher/service/pajak/ongkir/
  kemasan/pembulatan/gratis) hanya **dilewati**. Kalau keduanya digabung lagi,
  item yang dicetak setelah baris diskon (umum di supermarket) hilang.
- **Jalur item berurutan:** cafe `nama` + `1x @15.000` → baris berbobot
  (`1,25 KG`, `250 GR`, gram = harga/kg) → retail `nama qty unit total`
  (divalidasi `qty × unit ≈ total`) → menu bernomor → `qty x harga` → nama+harga
  satu baris → harga sendiri di baris berikutnya → **harga di depan nama**
  (`IDR 12.500,- PARACETAMOL`) → nama menggantung (`pendingName`).
- **Normalisasi teks** (`normalizeReceiptText` + `splitReceiptLines`): ribuan
  jadi `15.000`, sen `Rp 23.000,00` **dan varian spasi `Rp 25.000, 00`** →
  `23.000` / `25.000` (OCR asli sering menyisipkan spasi di dalam sen; tanpa ini
  baris harga tidak dikenali dan item hilang), `IDR`/`Rp.` → `Rp `, `=` dibuang
  (`2 x 15.000 = 30.000`), sufiks `,-` dibuang, spasi ganda dirapatkan.
- **Golden fixture OCR perangkat**: `scripts/test-ocr-receipts-2026.ts` butir
  `[1e]` memuat teks OCR MENTAH dari HP user (dengan `Ix`, `ix`,
  `Rp 25.000, 00`, `Tipe Penjua lan`, `J1. Pagar`, `Benef it`). Jangan diubah —
  setiap perbaikan parser harus lulus fixture ini.
- **Header toko tidak menempel ke nama item**: nama item bisa terpecah beberapa
  baris, jadi fragmen disimpan di `pendingParts` dengan **batas 2 fragmen** dan
  dikosongkan saat baris alamat lewat (`resetPending()` di `isAddress`). Tanpa
  ini, struk POS seperti "88 SHOT" / "BENEFIT COFFEE & SPACE" membuat nama item
  pertama ikut membawa nama toko. Batas 2 **jangan** diturunkan ke 1: varian
  seperti "Latte" + "Regular" harus tetap menyatu (jaga `test-real-receipts`
  butir StopOne).
- **Label "Dine In"/"Take Away"/"Quick Service" yang menempel** (`stripVendorNoise`):
  label ini bisa tercetak di TENGAH daftar menu. Bila ML Kit menggabungkannya
  dengan baris tetangga, baris itu dulu dianggap metadata → **nama item ikut
  hilang** (kasus nyata: struk Benefit hanya memunculkan 2 dari 3 menu karena
  "Moun blanc coffee Dine In"). Label dibuang dari ujung baris; baris yang
  memang hanya berisi label itu tetap dianggap metadata.
- **Harga menempel dengan footer** (`stripTrailingSummary`): "1x Rp 23.000,00
  … Total Items 3" dipotong ekornya agar item terakhir tidak hilang.
- **Nama jalan sebagai fallback**: struk yang tidak mencetak nama item (CAREN,
  SQUASH PRESSO) tetap memakai baris nama tersisa sebagai nama item — jangan
  dibuang, itu jalur yang diuji.
- **Nama bersih** (`pushPrice`): awalan qty POS, qty dalam kurung `(2)`, satuan
  `2 BKS/1 PCS`, dan sisa tanda buka hasil potong OCR dibuang dari nama.
- **Extras** (`detectReceiptExtras`): service + ongkir/pengiriman + kemasan
  dijumlah per jenis label (nilai kembar = label ganda, dihitung sekali),
  diskon diambil yang terbesar, `pembulatan`/`rounding` dilipat ke biaya
  layanan (positif) / diskon (negatif) agar total aplikasi = total struk, dan
  `termasuk pajak` mematikan inferensi pajak. **Baris kontak** (mengandung
  hub/telp/WA/IG/email atau nomor HP `0xxx-xxxx-xxxx`) diabaikan mutlak —
  dulu "Dan pelayanan hub 0813-6661-8619" jadi Biaya Layanan Rp 8.619.
  **Rekonsiliasi grand total**: bila `Grand Total` di struk cuma beda
  ≤ Rp 500 (absolut, bukan persentase) dari hitungan kita (POS membulatkan
  tanpa mencetak baris pembulatan, mis. Faste 46.365 + 4.637 → 51.000),
  selisihnya dilipat sebagai pembulatan; selisih lebih besar diabaikan karena
  artinya item belum lengkap, bukan pembulatan.
- **Pelajaran keras** — `PARSER_VERSION` (`utils/ocrParser.ts`): cache koreksi
  (L1) hanya dipakai bila versinya sama, karena foto yang sama menghasilkan teks
  OCR identik — tanpa guard ini perbaikan parser **tidak pernah terlihat** di
  perangkat (kasus: struk Benefit tetap 2 item padahal parser sudah diperbaiki).
  **Naikkan `PARSER_VERSION` setiap kali `parseReceiptText`/`detectReceiptExtras`
  berubah cara kerjanya.**
- **Alamat/kontak** digeneralisasi (jalan, kecamatan, kelurahan, provinsi,
  kode pos 5 digit setelah koma, NPWP/invoice/telp). Kode pos **hanya**
  dikenali bila didahului koma — tanpa itu harga 5 digit (`Nasi Goreng 15000`)
  ikut terbuang.


## Pelajaran keras (jangan diulang)

| Kejadian | Pelajaran |
|---|---|
| `crypto.randomUUID()` crash di HP | Hermes cuma punya `getRandomValues` — selalu `generateId()` |
| Tombol Tagih buka Play Store | `Share.shareSingle` tak andal → deep-link `whatsapp://send` + `canOpenURL` + fallback share sheet |
| Share gagal tanpa QRIS | `urls: []` + `type image/*` bikin Android error → cabang teks-saja |
| Tombol Statistik menimpa tombol Grup | jangan nest touchable — jadikan sibling dalam baris |
| Modal "siapa nalangin" kosong di grup baru | data hasil merge store belum terjadi → hitung pratinjau merge sendiri di UI (`mergeGroupMembers`) |
| "+35.000" bikin bingung | tampilkan aksi eksplisit ("Bayar Rp X ke Y"), bukan angka +/- polos |
| Script clone nyasar di root project | Git Bash: `cd "$TMPDIR"` kosong = no-op diam-diam — selalu path eksplisit |
| Build error fingerprint | lihat larangan di bagian OTA di atas |

## Roadmap

8-batch roadmap (audit + fitur) — **TUNTAS 2026-10-24**: batch 1–7 selesai (fondasi kualitas & bug uang, export/backup+CI, belajar OCR, grup patungan, netting+tagih WA, statistik+bill manual, native batch v1.1.0). Batch 8 (iOS) **di-skip** — keputusan owner: Android-only. Detail riwayat: git log + changelog in-app.
