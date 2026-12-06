/**
 * Test parser OCR memakai TRANSKRIP 10 struk asli (foto dikirim user,
 * Des 2026): Benefit Coffee, Alfamart Jogja, Indomaret Jatinangor, struk
 * PESANAN, dua struk 88 SHOT (CAREN & SQUASH PRESSO), tiga struk Faste
 * Coffee, dan StopOne cafe.
 *
 * Yang dijaga:
 *  - total aplikasi (item + pajak + biaya - diskon) = total di struk
 *  - nama toko di header TIDAK menempel ke nama item
 *  - format "Rp 23.000,00" (sen) dan qty+harga di baris terpisah terbaca
 *  - pembulatan senyap (Grand Total dibulatkan tanpa baris pembulatan)
 *
 * Jalankan: npx tsx scripts/test-ocr-receipts-2026.ts
 */
import { parseReceiptText, detectReceiptExtras } from '../src/utils/ocrParser';

let failures = 0;
const check = (label: string, actual: unknown, expected: unknown) => {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) failures += 1;
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${label}` +
      (pass ? '' : `\n      expected: ${JSON.stringify(expected)}\n      actual:   ${JSON.stringify(actual)}`),
  );
};

const sum = (items: { harga: number }[]) => items.reduce((total, item) => total + item.harga, 0);
const names = (items: { nama_item: string }[]) => items.map((item) => item.nama_item);
const priced = (items: { nama_item: string; harga: number }[]) =>
  items.map((item) => `${item.nama_item}:${item.harga}`);
const appTotal = (text: string) => {
  const items = parseReceiptText(text);
  const subtotal = sum(items);
  const extras = detectReceiptExtras(text, subtotal);
  return subtotal + extras.taxNominal + extras.serviceCharge - extras.discount;
};

// ---------------------------------------------------------------------------
// 1. BENEFIT COFFEE & SPACE — "Rp 23.000,00", nama & qty di baris terpisah,
//    pajak + pembulatan
// ---------------------------------------------------------------------------
const BENEFIT = `
BENEFIT COFFEE & SPACE PAGAR ALAM
Jl. Pagar Alam, Segala Mider, Tj Karang barat,
Nomor Telepon: 081366818619
Tanggal: 06/12/2026 15:40
Nomor Pesanan: POS-061226-36
Pelanggan: 4
Tipe Penjualan: Normal
Pengguna: benefit coffee & space
Kasir: benefit coffee & space
Blueberry caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Moun blanc coffee
Dine In
1x Rp 25.000,00 Rp 25.000,00
Apple caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Total Items 3
Subtotal Rp 71.000,00
Pajak Rp 7.100,00
Pembulatan Rp 400,00
Total Rp 78.500,00
Pembayaran
QRIS Rp 78.500,00
Kembalian Rp 0,00
instagram: Benefitcoffee_
Thankyou And Enjoy With Benefit <3
Hai kak Jika ada masalah terhadap pemesanan
Dan pelayanan hub 0813-6661-8619
Sandi WiFi : benefit77
`;

console.log('\n[1] Benefit Coffee — sen ",00", nama di atas harga, pembulatan 400');
const benefit = parseReceiptText(BENEFIT);
check('jumlah item', benefit.length, 3);
check('nama & harga', priced(benefit), [
  'Blueberry caffe latte M:23000',
  'Moun blanc coffee:25000',
  'Apple caffe latte M:23000',
]);
check('nama toko tidak menempel', names(benefit).some((n) => /BENEFIT COFFEE/i.test(n)), false);
check('label pelanggan/pesanan tidak jadi item', names(benefit).some((n) => /pelanggan|pesanan|pengguna/i.test(n)), false);
check('subtotal', sum(benefit), 71000);
const benefitExtras = detectReceiptExtras(BENEFIT, sum(benefit));
check('pajak', benefitExtras.taxNominal, 7100);
check('pembulatan masuk biaya layanan', benefitExtras.serviceCharge, 400);
check('total aplikasi = total struk', appTotal(BENEFIT), 78500);

// Baris kontak di footer ("Dan pelayanan hub 0813-6661-8619") pernah terbaca
// sebagai biaya layanan Rp 8.619 + pembulatan 400 = 9.019. Nomor HP tidak
// boleh jadi nominal.
console.log('\n[1b] Baris kontak / nomor HP tidak boleh menjadi biaya');
const KONTAK = `
TOKO MAKMUR
Nasi Goreng 15.000
Info & pelayanan hub 0813-6661-8619
Total 15.000
`;
check('nomor HP di baris "pelayanan" diabaikan', detectReceiptExtras(KONTAK, 15000).serviceCharge, 0);
check('total tetap 15.000', appTotal(KONTAK), 15000);

// ML Kit kadang menggabung baris harga item terakhir dengan label footer
// menjadi satu baris ("... Rp 23.000,00 Total Items 3") sehingga item hilang.
console.log('\n[1c] Baris harga menempel dengan "Total Items 3" (merge OCR)');
const BENEFIT_MERGE = `
BENEFIT COFFEE & SPACE PAGAR ALAM
Jl. Pagar Alam, Segala Mider, Tj Karang barat,
Tanggal: 06/12/2026 15:40
Blueberry caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Moun blanc coffee
Dine In
1x Rp 25.000,00 Rp 25.000,00
Apple caffe latte
M
1x Rp 23.000,00 Rp 23.000,00 Total Items 3
Subtotal Rp 71.000,00
Pajak Rp 7.100,00
Pembulatan Rp 400,00
Total Rp 78.500,00
`;
const merged = parseReceiptText(BENEFIT_MERGE);
check('item terakhir tidak hilang', merged.length, 3);
check('subtotal tetap 71.000', sum(merged), 71000);
check('total aplikasi = total struk', appTotal(BENEFIT_MERGE), 78500);

// "Dine In" tercetak tepat di tengah daftar menu. Kalau ML Kit menggabungkannya
// dengan nama item, barisnya dulu dianggap metadata sehingga item itu HILANG
// (gejala di perangkat: hanya 2 dari 3 menu yang muncul).
console.log('\n[1d] "Dine In" menempel ke nama item / ke baris harga');
const DINE_IN_NAME = `
BENEFIT COFFEE & SPACE PAGAR ALAM
Jl. Pagar Alam, Segala Mider, Tj Karang barat,
Blueberry caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Moun blanc coffee Dine In
1x Rp 25.000,00 Rp 25.000,00
Apple caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Total Items 3
Subtotal Rp 71.000,00
Pajak Rp 7.100,00
Pembulatan Rp 400,00
Total Rp 78.500,00
`;
const DINE_IN_PRICE = `
BENEFIT COFFEE & SPACE PAGAR ALAM
Jl. Pagar Alam, Segala Mider, Tj Karang barat,
Blueberry caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Moun blanc coffee
Dine In 1x Rp 25.000,00 Rp 25.000,00
Apple caffe latte
M
1x Rp 23.000,00 Rp 23.000,00
Total Items 3
Subtotal Rp 71.000,00
Pajak Rp 7.100,00
Pembulatan Rp 400,00
Total Rp 78.500,00
`;
const dineName = parseReceiptText(DINE_IN_NAME);
check('nama item yg menempel "Dine In" tetap terbaca', priced(dineName), [
  'Blueberry caffe latte M:23000',
  'Moun blanc coffee:25000',
  'Apple caffe latte M:23000',
]);
check('total aplikasi = total struk (nama)', appTotal(DINE_IN_NAME), 78500);
const dinePrice = parseReceiptText(DINE_IN_PRICE);
check('baris harga yg menempel "Dine In" tetap terbaca', dinePrice.length, 3);
check('item tengah tidak hilang', sum(dinePrice), 71000);
check('total aplikasi = total struk (harga)', appTotal(DINE_IN_PRICE), 78500);

// ---------------------------------------------------------------------------
// 1e. TEKS OCR MENTAH dari perangkat user (Golden fixture — jangan diubah
//     tanpa alasan). Ciri khas OCR asli yang harus tetap tertangani:
//     "Ix"/"ix" (salah baca "1x"), "Rp 25.000, 00" (spasi di dalam sen),
//     "Tipe Penjua lan" (kata terpecah), "J1. Pagar" (huruf l → 1).
// ---------------------------------------------------------------------------
console.log('\n[1e] Teks OCR mentah asli perangkat (Benefit)');
const BENEFIT_DEVICE_OCR = `
BENE
BENEFIT COFFEE & SPACE PAGAR ALAM
J1. Pagar Alam, Sega la Mider, Tj Karang
barat,
Nomor Telepon: 081366818619
Tanggal: 06/12/2026 15:40
Nomor Pesanan: POS-061226-36
Pelanggan: 4
Tipe Penjua lan: Normal
Pengguna: benefit coffee & space
Kasir: benefit coffee & space
Blueberry caffe latte
M
Ix Rp 23.000,00 Rp 23.000,00
Moun blanc coffee
Dine In
ix Rp 25.000,00 Rp 25.000, 00
Apple caife latte
M
1x Rp 23.000,00 Rp 23.000,00
Total Items 3
Subtotal Rp 71.000,00
Pajak Rp 7.100,00
Pembulatan Rp 400,00
Total Rp 78.500,00
Pembayaran
QRIS Rp 78.500,00
Kembalian Rp 0,00
instagram: Benefitcoffee
Thankyou And Enjoy With Benef it <3
Hai kak Jika ada masalah terhadap pemesanan
Dan pelayanan hub 0813-6681-8619
Sandi WiFi : benef it77
`;
const device = parseReceiptText(BENEFIT_DEVICE_OCR);
check('3 item terbaca dari OCR asli', device.length, 3);
check('nama & harga sesuai struk', priced(device), [
  'Blueberry caffe latte M:23000',
  'Moun blanc coffee:25000',
  'Apple caife latte M:23000',
]);
check('subtotal 71.000', sum(device), 71000);
const deviceExtras = detectReceiptExtras(BENEFIT_DEVICE_OCR, sum(device));
check('pajak 7.100', deviceExtras.taxNominal, 7100);
check('service hanya pembulatan 400 (bukan nomor HP)', deviceExtras.serviceCharge, 400);
check('total aplikasi = total struk', appTotal(BENEFIT_DEVICE_OCR), 78500);

// ---------------------------------------------------------------------------
// 2. Alfamart Jogja — nama di baris sendiri, tanpa pajak
// ---------------------------------------------------------------------------
const ALFAMART = `
Alfamart Jogja
Jl. Kenangan Jogja
08987482739
18.7.2024 08:49 #281
Cimory
1x 2.000 2.000
Cimory hazelnut
1x 9.000 9.000
Fresta madu
1x 8.000 8.000
Ice cream aice
1x 5.000 5.000
Kanzler
1x 10.000 10.000
Le Minerale
1x 4.000 4.000
Total Rp38.000
Tunai Rp38.000
Lunas
Barang yang sudah dibeli tidak bisa dikembalikan lagi
Kasir : Sinta
Terima kasih
`;

console.log('\n[2] Alfamart Jogja — 6 item, total 38.000');
const alfamart = parseReceiptText(ALFAMART);
check('jumlah item', alfamart.length, 6);
check('nama & harga', priced(alfamart), [
  'Cimory:2000',
  'Cimory hazelnut:9000',
  'Fresta madu:8000',
  'Ice cream aice:5000',
  'Kanzler:10000',
  'Le Minerale:4000',
]);
check('total aplikasi = total struk', appTotal(ALFAMART), 38000);

// ---------------------------------------------------------------------------
// 3. Indomaret Jatinangor (foto) — diskon per item + "DISKON : (1)"
// ---------------------------------------------------------------------------
const INDOMARET = `
PT.INDOMARCO PRISMATAMA
JL.RAYA JATINANGOR-SUMEDANG
KAB-SUMEDANG
NPWP:02.123.157.5-446.021
Indomaret
JATINANGOR KM.20-SUMEDA
14.09.16-06:46 2.0.31 914115/ALIA MU/01
S/ROTI KRIM KEJU 72G 4 4500 18,000
CIMORY MIX BERRY 22S 1 8500 8,500
CAFELA ESPRESSO 200ML 1 3500 3,500
FF LOW FAT VAN 225 1 5200 5,200
PLASTIK SDG 1 1
DISKON : (1)
HARGA JUAL : 35,200
DISKON FRISIAN FLAG : (1,300)
TOTAL : 33,900
TUNAI : 40,000
KEMBALI : 6,100
ANDA HEMAT : 1,300
TERIMA KASIH. SELAMAT BELANJA KEMBALI
`;

console.log('\n[3] Indomaret — 7 item, diskon 1.300, total 33.900');
const indomaret = parseReceiptText(INDOMARET);
check('jumlah item', indomaret.length, 7);
check('subtotal', sum(indomaret), 35200);
check('total aplikasi = total struk', appTotal(INDOMARET), 33900);

// ---------------------------------------------------------------------------
// 4. Struk PESANAN — menu bernomor + "1 X Rp ..." dan Total QTY
// ---------------------------------------------------------------------------
const PESANAN = `
PESANAN
No. 267632-2177
Waktu : 2026-09-29 14:39:13
Kasir : Luthfi Aditya
Struk Pesanan
1. Es Kopi Lemon
 1 X Rp 12.000 Rp 12.000
2. Es Kopi Susu Aren
 1 X Rp 15.000 Rp 15.000
3. Mineral water
 1 X Rp 5.000 Rp 5.000
4. Kopi Asik
 1 X Rp 5.000 Rp 5.000
Total QTY: 4
Subtotal Rp 37.000
Total Rp 37.000
Bukan Bukti Pembayaran
`;

console.log('\n[4] Struk PESANAN — 4 menu, total 37.000');
const pesanan = parseReceiptText(PESANAN);
check('nama & harga', priced(pesanan), [
  'Es Kopi Lemon:12000',
  'Es Kopi Susu Aren:15000',
  'Mineral water:5000',
  'Kopi Asik:5000',
]);
check('total aplikasi = total struk', appTotal(PESANAN), 37000);

// ---------------------------------------------------------------------------
// 5-6. 88 SHOT: header alamat panjang tidak boleh menempel ke nama item
// ---------------------------------------------------------------------------
const CAREN = `
88 SHOT
Jl. Kiwi No.18/08, Sidodadi,
Kec. Kedaton, Kota Bandar
Lampung, Lampung 35141,
Indonesia, 35141
Date : 17/10/2026 17:18
Order Number : POS-171026-28
Sales Type : Normal
User : niko
Cashier : niko
CAREN
1x 14.000 14.000
Total Item 1
Total 14.000
Tender
 QR Payment 14.000
Change 0
`;

const SQUASH = `
88 SHOT
Jl. Kiwi No.18/08, Sidodadi,
Kec. Kedaton, Kota Bandar
Lampung, Lampung 35141,
Indonesia, 35141
Date : 17/10/2026 16:31
Order Number : POS-171026-20
Customer : 3
Sales Type : Normal
User : salwa
Cashier : salwa
SQUASH PRESSO
1x 17.000 17.000
Total Item 1
Total 17.000
Tender
 Cash 20.000
Change 3.000
`;

console.log('\n[5] 88 SHOT CAREN — nama item tetap "CAREN"');
check('nama item', names(parseReceiptText(CAREN)), ['CAREN']);
check('total aplikasi = total struk', appTotal(CAREN), 14000);

console.log('\n[6] 88 SHOT SQUASH — "Customer : 3" bukan bagian nama');
check('nama item', names(parseReceiptText(SQUASH)), ['SQUASH PRESSO']);
check('total aplikasi = total struk', appTotal(SQUASH), 17000);

// ---------------------------------------------------------------------------
// 7-9. Faste Coffee (3 struk) — @harga satuan, pembulatan senyap
// ---------------------------------------------------------------------------
const FASTE_2409 = `
Faste Coffee Rajabasa
No : FCR01202609240235
Tanggal : 24-09-2026 23:09
Jam Masuk : 24-09-2026 23:09
No Meja : Quick Service
Mode : DINE IN
Kasir : KASIR
MOCHACCINO REGULAR
2x @15.455 30.910
FASTE REGULAR
1x @15.455 15.455
3 item
Subtotal : 46.365
Service Charge & : 4.637
TAX
Grand Total : 51.000
B - EDC MANDIRI : 51.000
- Thank You -
`;

const FASTE_0110 = `
Faste Coffee Rajabasa
No : FCR01202610010033
Tanggal : 01-10-2026 13:23
Jam Masuk : 01-10-2026 13:23
No Meja : Quick Service
Mode : DINE IN
Kasir : KASIR
HIBISCUS PUNCH STRAWBERRY
REGULAR
1x @18.182 18.182
AMERICANO LYCHEE REGULAR
1x @17.273 17.273
2 item
Subtotal : 35.455
Service Charge & : 3.546
TAX
Grand Total : 39.000
B - EDC BCA : 39.000
- Thank You -
`;

const FASTE_UNILA = `
Faste Coffee Unila
Jl. Prof. Dr. Ir. Sumantri Brojonegoro, Gedong Meneng,
Kec. Rajabasa, Kota Bandar Lampung,
Lampung
No : FCU04202609170111
Penjualan : SFCU048962766279
Tanggal : 17-09-2026 13:47
Jam Masuk : 17-09-2026 13:47
No Meja : Quick Service
Mode : DINE IN
Kasir : Kasir Faste Coffee Unila
MONT BLANC REGULAR
1x @18.182 18.182
COFFEE CHEESE REGULAR
1x @17.273 17.273
EXPERT REGULAR
1x @16.364 16.364
CHOCO BANANA REGULAR
1x @18.182 18.182
4 item
Subtotal : 70.001
Service Charge & : 7.000
TAX
Total : 77.001
Pembulatan : (1)
Grand Total : 77.000
B - EDC MANDIRI : 77.000
`;

console.log('\n[7] Faste 24-09 — 3 item, pajak gabungan, grand total dibulatkan');
const f1 = parseReceiptText(FASTE_2409);
check('jumlah item', f1.length, 3);
check('semua harga satuan', f1.every((i) => i.harga === 15455), true);
check('subtotal', sum(f1), 46365);
check('pajak gabungan', detectReceiptExtras(FASTE_2409, sum(f1)).taxNominal, 4637);
check('total aplikasi = total struk', appTotal(FASTE_2409), 51000);

console.log('\n[8] Faste 01-10 — varian "REGULAR" di baris terpisah');
const f2 = parseReceiptText(FASTE_0110);
check('nama & harga', priced(f2), [
  'HIBISCUS PUNCH STRAWBERRY Regular:18182',
  'AMERICANO LYCHEE Regular:17273',
]);
check('total aplikasi = total struk', appTotal(FASTE_0110), 39000);

console.log('\n[9] Faste Unila — baris "Pembulatan : (1)"');
const f3 = parseReceiptText(FASTE_UNILA);
check('jumlah item', f3.length, 4);
check('subtotal', sum(f3), 70001);
check('pembulatan negatif jadi diskon', detectReceiptExtras(FASTE_UNILA, sum(f3)).discount, 1);
check('total aplikasi = total struk', appTotal(FASTE_UNILA), 77000);

// ---------------------------------------------------------------------------
// 10. StopOne cafe — footer terpotong OCR ("al Item 6", "otal 77.000")
// ---------------------------------------------------------------------------
const STOPONE = `
Stopone cafe
Order Type : Normal
User : Stopone cafe
Cashier : Stopone Cafe
Air putih
1x 2.000 2.000
Latte
Regular
3x 15.000 45.000
Great Ocean
Regular
1x 18.000 18.000
Long black
Regular
1x 12.000 12.000
al Item 6
otal 77.000
Tender
QR BNI 77.000
Change 0
`;

console.log('\n[10] StopOne — 6 item, footer terpotong');
const so = parseReceiptText(STOPONE);
check('jumlah item', so.length, 6);
check('nama item', names(so), [
  'Air putih',
  'Latte Regular',
  'Latte Regular',
  'Latte Regular',
  'Great Ocean Regular',
  'Long black Regular',
]);
check('total aplikasi = total struk', appTotal(STOPONE), 77000);

console.log(`\n${failures === 0 ? 'SEMUA TEST LULUS' : `${failures} TEST GAGAL`}`);
if (failures > 0) throw new Error(`${failures} test struk asli 2026 gagal`);
