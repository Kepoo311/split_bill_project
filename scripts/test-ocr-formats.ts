/**
 * Test parser OCR untuk JENIS STRUK YANG LEBIH LUAS (batch "support semua
 * jenis struk"). Fokus utama:
 *  - item yang datang SETELAH baris diskon/promo/voucher tidak boleh hilang
 *  - baris berbobot (KG/GR), satuan hitung (PCS/BKS), qty dalam kurung
 *  - harga di depan nama (IDR / Rp. / "15.000,-")
 *  - biaya pesan-antar (ongkir + kemasan) dan pembulatan ikut menutup total
 *  - regresi: struk lama (Indomaret, Faste, warung) tetap sama
 *
 * Jalankan: npx tsx scripts/test-ocr-formats.ts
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

// ---------------------------------------------------------------------------
// 1. Supermarket: diskon per item di TENGAH daftar belanja
// ---------------------------------------------------------------------------
console.log('\n[1] Diskon/promo di tengah daftar — item setelahnya tetap terbaca');
const SUPERMARKET = `
SUPERINDO
Jl. Merdeka No 5, Bandung, 40111
SUSU UHT 1L 2 18.000 36.000
DISKON SUSU (2.000)
ROTI TAWAR 1 15.000 15.000
PROMO ROTI (1.500)
TELUR 1KG 1 32.000 32.000
SUBTOTAL 80.000
TOTAL 80.000
TUNAI 100.000
KEMBALI 20.000
`;
const sm = parseReceiptText(SUPERMARKET);
check('item setelah diskon ikut terbaca', sm.length, 4);
check('subtotal item = subtotal struk', sum(sm), 83000);
check(
  'harga satuan susu (2 x 18.000)',
  sm.filter((i) => i.nama_item === 'SUSU UHT 1L').map((i) => i.harga),
  [18000, 18000],
);
check('baris DISKON tidak jadi item', names(sm).some((n) => /diskon|promo/i.test(n)), false);
check('diskon terbesar terbaca', detectReceiptExtras(SUPERMARKET, sum(sm)).discount, 2000);

// ---------------------------------------------------------------------------
// 2. Pasar / toko buah: baris berbobot
// ---------------------------------------------------------------------------
console.log('\n[2] Baris berbobot (KG/GR) — satu item, harga = total baris');
const PASAR = `
PASAR SEGAR
APEL FUJI 1,25 KG x 20.000 25.000
BAWANG MERAH 250 GR 40.000 10.000
TOMAT 0.5KG 12.000 6.000
TOTAL 41.000
`;
const pasar = parseReceiptText(PASAR);
check('jumlah item berbobot', pasar.length, 3);
check('nama + harga berbobot', priced(pasar), [
  'APEL FUJI (1,25 KG):25000',
  'BAWANG MERAH (250 GR):10000',
  'TOMAT (0.5 KG):6000',
]);
check('total berbobot = total struk', sum(pasar), 41000);

// ---------------------------------------------------------------------------
// 3. Harga di DEPAN nama (IDR / Rp. / format ",-")
// ---------------------------------------------------------------------------
console.log('\n[3] Harga di depan nama: IDR, Rp., dan sufiks ",-"');
const APOTEK = `
APOTEK SEHAT
IDR 12.500,- PARACETAMOL
Rp.8.000 VITAMIN C
TOTAL Rp. 20.500
TUNAI Rp. 25.000
`;
const apotek = parseReceiptText(APOTEK);
check('jumlah item apotek', apotek.length, 2);
check('nama + harga apotek', priced(apotek), ['PARACETAMOL:12500', 'VITAMIN C:8000']);
check('total apotek', sum(apotek), 20500);

// ---------------------------------------------------------------------------
// 4. Struk pesan-antar: ongkir + biaya kemasan + pajak
// ---------------------------------------------------------------------------
console.log('\n[4] Pesan-antar: ongkir + kemasan masuk biaya layanan');
const DELIVERY = `
GOFOOD - WARUNG MAKAN
Nasi Goreng Spesial 25.000
Es Teh Manis 5.000
Biaya Pengiriman 9.000
Biaya Kemasan 2.000
Pajak 3.000
Total 44.000
`;
const delivery = parseReceiptText(DELIVERY);
check('item delivery', priced(delivery), ['Nasi Goreng Spesial:25000', 'Es Teh Manis:5000']);
const deliveryExtras = detectReceiptExtras(DELIVERY, sum(delivery));
check('ongkir + kemasan dijumlah', deliveryExtras.serviceCharge, 11000);
check('pajak delivery', deliveryExtras.taxNominal, 3000);
check(
  'item + extras = total struk',
  sum(delivery) + deliveryExtras.serviceCharge + deliveryExtras.taxNominal - deliveryExtras.discount,
  44000,
);

// ---------------------------------------------------------------------------
// 5. Pajak sudah termasuk & pembulatan
// ---------------------------------------------------------------------------
console.log('\n[5] Pajak sudah termasuk harga + baris pembulatan');
const RESTO = `
RESTO PADANG
Rendang 30.000
Ayam Pop 28.000
Harga sudah termasuk pajak
PEMBULATAN 136
TOTAL 58.136
TUNAI 60.000
`;
const resto = parseReceiptText(RESTO);
check('item resto', priced(resto), ['Rendang:30000', 'Ayam Pop:28000']);
check('baris PEMBULATAN bukan item', names(resto).some((n) => /pembulatan/i.test(n)), false);
const restoExtras = detectReceiptExtras(RESTO, sum(resto));
check('pajak tidak diinferensi saat "termasuk pajak"', restoExtras.taxNominal, 0);
check('pembulatan ikut menutup total', restoExtras.serviceCharge, 136);

// ---------------------------------------------------------------------------
// 6. Satuan hitung (BKS/PCS) dan qty dalam kurung
// ---------------------------------------------------------------------------
console.log('\n[6] Satuan hitung dan qty dalam kurung tidak masuk nama');
const SEMBAKO = `
TOKO SEMBAKO
INDOMIE GORENG 2 BKS 3.500 7.000
SABUN MANDI 1 PCS 6.000 6.000
KOPI SACHET (3) 1.500 4.500
TOTAL 17.500
`;
const sembako = parseReceiptText(SEMBAKO);
check('jumlah item satuan', sembako.length, 6);
check('nama bersih tanpa satuan/qty', [...new Set(names(sembako))], [
  'INDOMIE GORENG',
  'SABUN MANDI',
  'KOPI SACHET',
]);
check(
  'harga satuan dipakai',
  sembako.filter((i) => i.nama_item === 'INDOMIE GORENG').map((i) => i.harga),
  [3500, 3500],
);
check('total satuan', sum(sembako), 17500);

// ---------------------------------------------------------------------------
// 7. Format "2 x 15.000 = 30.000" (tanda sama dengan)
// ---------------------------------------------------------------------------
console.log('\n[7] Tanda "=" pada "qty x harga = total"');
const WARTEG = `
WARTEG BAHARI
2 x 15.000 = 30.000
Nasi Rames
1 x 12.000 = 12.000
TOTAL 42.000
`;
const warteg = parseReceiptText(WARTEG);
check('jumlah item warteg', warteg.length, 3);
check('harga satuan (bukan total baris)', warteg.filter((i) => i.harga === 15000).length, 2);
check('total warteg', sum(warteg), 42000);

// ---------------------------------------------------------------------------
// 8. Nama retail yang terpotong ke baris sebelumnya
// ---------------------------------------------------------------------------
console.log('\n[8] Nama produk terpotong ke baris sebelumnya');
const WRAPPED = `
MINIMARKET
S/ROTI KRIM KEJU
72G 4 4500 18.000
CIMORY 1 8500 8.500
TOTAL 26.500
`;
const wrapped = parseReceiptText(WRAPPED);
check('nama tersambung utuh', names(wrapped)[0], 'S/ROTI KRIM KEJU 72G');
check('nama toko tidak menempel', /MINIMARKET/.test(names(wrapped)[0]), false);
check('total terpotong', sum(wrapped), 26500);

// ---------------------------------------------------------------------------
// 9. Struk invoice bergaya tabel + label "JUMLAH BAYAR"
// ---------------------------------------------------------------------------
console.log('\n[9] Invoice tabel & label "JUMLAH BAYAR"');
const INVOICE = `
INVOICE No. 1234
ITEM           QTY   HARGA     JUMLAH
Kertas A4       2     35.000    70.000
Tinta Printer   1    120.000   120.000
JUMLAH BAYAR 190.000
`;
const invoice = parseReceiptText(INVOICE);
check('item invoice', priced(invoice), ['Kertas A4:35000', 'Kertas A4:35000', 'Tinta Printer:120000']);
check('total invoice', sum(invoice), 190000);

// ---------------------------------------------------------------------------
// 10. Pajak/service yang dicetak SEBELUM daftar item
// ---------------------------------------------------------------------------
console.log('\n[10] Biaya dicetak sebelum item — item tidak boleh hilang');
const FEE_FIRST = `
RESTO KAMPUNG
PAJAK 10% 5.000
SERVICE 3.000
Nasi Uduk 25.000
Ayam Bakar 20.000
TOTAL 53.000
`;
const feeFirst = parseReceiptText(FEE_FIRST);
check('item tetap terbaca', priced(feeFirst), ['Nasi Uduk:25000', 'Ayam Bakar:20000']);
const feeFirstExtras = detectReceiptExtras(FEE_FIRST, sum(feeFirst));
check('pajak persen terbaca', feeFirstExtras.taxPercent, 10);
check('service terbaca', feeFirstExtras.serviceCharge, 3000);

// ---------------------------------------------------------------------------
// 11. Baris pengganggu tidak boleh menjadi item / memotong parsing
// ---------------------------------------------------------------------------
console.log('\n[11] Baris pengganggu: voucher, gratis');
const NOISE = `
ALFAMART
Teh Botol 1 5.000 5.000
VOUCHER (2.000)
Air Mineral 3.000
GRATIS TISSUE
Multi 8.000
TOTAL 14.000
`;
const noise = parseReceiptText(NOISE);
check('item noise', priced(noise), ['Teh Botol:5000', 'Air Mineral:3000', 'Multi:8000']);
check('baris VOUCHER/GRATIS tidak jadi item', names(noise).some((n) => /voucher|gratis/i.test(n)), false);
check('diskon voucher', detectReceiptExtras(NOISE, sum(noise)).discount, 2000);

// ---------------------------------------------------------------------------
// 12. Regresi: harga 5 digit tanpa pemisah ribuan bukan alamat
// ---------------------------------------------------------------------------
console.log('\n[12] Regresi: "Nasi Goreng 15000" tetap dianggap item');
const FIVE_DIGIT = `
WARUNG PAK TONO
Nasi Goreng 15000
Es Jeruk 5000
TOTAL 20000
`;
check('item harga tanpa titik', priced(parseReceiptText(FIVE_DIGIT)), [
  'Nasi Goreng:15000',
  'Es Jeruk:5000',
]);

// ---------------------------------------------------------------------------
// 13. Regresi: struk Indomaret tetap sama
// ---------------------------------------------------------------------------
console.log('\n[13] Regresi: struk Indomaret tetap sama');
const INDOMARET = `
Indomaret
S/ROTI KRIM KEJU 72G 4 4500 18.000
CIMORY MIX BERRY 22S 1 8500 8.500
DISKON : (1)
HARGA JUAL : 26.500
DISKON FRISIAN FLAG : (1.300)
TOTAL : 25.200
TUNAI : 30.000
`;
const ind = parseReceiptText(INDOMARET);
check('jumlah item Indomaret', ind.length, 5);
check('subtotal Indomaret', sum(ind), 26500);
const indExtras = detectReceiptExtras(INDOMARET, sum(ind));
check('diskon Indomaret', indExtras.discount, 1300);
check('Indomaret: tanpa pajak/service', [indExtras.taxNominal, indExtras.serviceCharge], [0, 0]);

console.log('\n' + (failures === 0 ? 'SEMUA TEST LULUS' : `${failures} TEST GAGAL`));
if (failures > 0) throw new Error(`${failures} test format struk gagal`);

