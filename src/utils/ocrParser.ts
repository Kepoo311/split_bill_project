import { BillItem } from '../types/index';
import { generateId } from './ids';

/**
 * Versi logika parser. Dinaikkan setiap kali `parseReceiptText` /
 * `detectReceiptExtras` berubah cara kerjanya.
 *
 * Dipakai dua hal:
 *  - `ocrLearning.buildLearningIndex` hanya memakai cache koreksi (L1) yang
 *    dibuat parser versi yang SAMA. Tanpa ini, struk yang pernah di-scan dan
 *    dikoreksi sebelum perbaikan parser akan selalu menampilkan hasil lama —
 *    seolah perbaikan tidak jalan (kasus nyata: struk Benefit tetap 2 dari 3
 *    menu walau parser sudah diperbaiki, karena foto yang sama menghasilkan
 *    teks OCR identik dan cache lama dipakai ulang).
 *  - Entri learning lama (tanpa `parserVersion`) diperlakukan sebagai versi 0.
 */
export const PARSER_VERSION = 2;

const normalizeReceiptText = (text: string) =>
  text
    .replace(/(\d+)\s*[.,]\s*(\d{3})\b/g, '$1.$2')
    // Sen gaya "Rp 23.000,00" / "Rp 25.000, 00" (OCR kadang menyisipkan spasi
    // sebelum nol) — dua nol di belakang pemisah bukan bagian dari harga.
    .replace(/(\d)[.,]\s*0{2}(?=$|\s)/g, '$1')
    // "IDR 15.000" / "Rp.15.000" → bentuk kanonik "Rp 15.000".
    .replace(/\bIDR\b/gi, 'Rp')
    .replace(/\brp\.?\s*/gi, 'Rp ')
    // Format "2 x 15.000 = 30.000" (POS tertentu mencetak tanda sama dengan).
    .replace(/\s*=\s*/g, ' ')
    // Sufiks gaya Indonesia "Rp 15.000,-".
    .replace(/(\d)\s*[-−]\s*(?=$)/gm, '$1')
    .replace(/\bix\s*@/gi, '1x @')
    .replace(/\bix\b/gi, '1x')
    .replace(/regul\s*ar/gi, 'Regular')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*([.,])\s*(?=\d{3}\b)/g, '$1')
    .trim();

/**
 * Pecah teks OCR jadi baris bersih. Titik dua/koma penutup dibuang karena
 * mengganggu pola harga di ujung baris ("Subtotal :" / "15.000,").
 */
const splitReceiptLines = (text: string) =>
  normalizeReceiptText(text)
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/[,;:]+$/, '').trim())
    .filter(Boolean);

const moneyPattern = /(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})(?!\d)/i;
const parseMoney = (value: string) => {
  const digits = value.replace(/\D/g, '');
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : 0;
};

const makeItem = (name: string, price: number): BillItem => ({
  id: generateId(),
  nama_item: name.trim().replace(/\s+/g, ' '),
  harga: price,
  assignedTo: [],
});

/**
 * Baris alamat/kontak toko. Digeneralisasi (jalan/kecamatan/kota/provinsi)
 * plus kode pos 5 digit setelah koma, supaya struk dari merchant & kota mana
 * pun terbuang tanpa menambah nama merchant satu per satu. Nama lama tetap
 * dipertahankan agar perlindungan regresi tidak berubah.
 */
const isAddress = (line: string) =>
  /(?:j[l1]\.?\s|jln\.?\s|jalan|prof\.\s*dr|gedong\s*meneng|sumantri|brojonegoro|kedaton|sidodadi|raj\s*abasa|kec\.|kecamatan|kel\.|kelurahan|kota|kab\.|kabupaten|provinsi|lampung|indonesia|\b35\d{3}\b)/i.test(line) ||
  // "Bandar Lampung, 35145" — kode pos hanya dikenali bila didahului koma,
  // supaya harga 5 digit ("Nasi Goreng 15000") tidak ikut dianggap alamat.
  /[A-Za-z]\s*,\s*\d{5}\s*$/.test(line);

const isMeta = (line: string) =>
  /^(?:(?:\d+[.)]\s*)?pesanan|struk pesanan|no\.?|nomor|tanggal|tangga\s*l|jam masuk|jam|waktu|no meja|mode|kasir|cashier|user|date|sales type|order type|order number|customer|pelanggan|pengguna|tipe\s*penjualan|penjualan|caps|lock|shift|microsoft|office|home 2024|classic apps|total qty)\b/i.test(line) ||
  /^\d+\s+items?\b/i.test(line) ||
  /(?:quick service|dine in|take away|faste coffee|stopone cafe|unila|rajabasa)/i.test(line) ||
  /^[:\s]*(?:FC[RUO]|SFC|POS-|no\.\s*\d|[0-3]?\d[-/][01]?\d[-/]\d{2,4}|kasir|cashier)\b/i.test(line) ||
  // Identitas/kontak toko: tidak pernah berisi item yang bisa dibagi.
  /(?:npwp|nib\b|no\.?\s*(?:hp|telp|wa)\b|telp|telepon|whatsapp|instagram|invoice|no\.?\s*nota|sn\b|tid\b|stan\b|batch|kode\s*pos|id\s*pelanggan|struk\s*no)/i.test(
    line,
  ) ||
  // Keterangan pajak yang sudah termasuk harga — bukan item, bukan biaya.
  /(?:termasuk|sudah\s*termasuk|include[sd]?|incl\.?|inc\.?)\s*(?:pajak|tax|ppn|pb1)/i.test(line);

/**
 * Baris ringkasan/pembayaran: daftar item selesai, parsing dihentikan.
 */
const isSummaryLine = (line: string) =>
  /^(?:(?:\d+[.)]\s*)?(?:sub\s*total|grand\s*total|brand\s*total|al\s*item\b|harga\s*jual|total(?:\s*(?:bayar|belanja|tagihan|harga|akhir|item|qty|produk|disc|diskon|hemat|qris|edc))?\b|jumlah\s*(?:bayar|total|harga|item)\b|tunai|cash\b|kembali(?:an)?|change\b|tender|terbayar|payment|pembayaran|qris\b|qr\s*[a-z]+|b\s*-?\s*edc|edc\b|debit|kredit|kartu|gopay|ovo\b|dana\b|shopeepay|linkaja|thank|terima|bukti|fastesukam|hembui|bulcan))/i.test(
    line,
  ) ||
  // OCR kerap memotong huruf awal label: "otal 77.000".
  /^otal\b/i.test(line);

/**
 * Baris biaya/potongan (diskon, service, pajak, voucher, pembulatan).
 * BUKAN item, tetapi TIDAK menghentikan parsing: banyak struk supermarket
 * mencetak diskon per item di tengah daftar belanja.
 */
const isAdjustmentLine = (line: string) =>
  /^(?:\d+[.)]\s*)?(?:service\b|biaya\s*(?:layanan|service|kemasan|kirim|pengiriman|tambahan)|ongkir|ongkos\s*kirim|tax\b|pajak|pb1|ppn|vat|gst|dis(?:c(?:ount)?|kon)\b|promo|voucher|potongan|hemat|cashback|rounding|pembulatan|penyesuaian|adjustment|gratis|free\b|member\b|poin\b|stamp\b)/i.test(
    line,
  );

/**
 * Gabungan (ringkasan + biaya) — dipakai jalur yang memang harus berhenti di
 * baris biaya: ekstraksi pajak/service dan fallback POS.
 */
const isFooter = (line: string) => isSummaryLine(line) || isAdjustmentLine(line);

/**
 * Baris item yang ikut menempel dengan label footer karena ML Kit menggabung
 * dua baris visual ("1x Rp 23.000,00 Rp 23.000,00 Total Items 3") membuat item
 * terakhir hilang — baris seperti itu tidak cocok pola harga mana pun.
 * Potongan footer di ujung dibuang lebih dulu.
 *
 * Sengaja sempit: hanya label footer yang sudah dikenal, dan "total" hanya
 * dipotong bila disertai "Rp" — supaya nama produk seperti "PAKET TOTAL
 * 25.000" tidak ikut terpotong.
 */
const stripTrailingSummary = (line: string) =>
  line
    .replace(/\s+(?:grand\s*)?(?:total\s*(?:items?|qty|produk)|al\s*item)\s*[:.]?\s*\d*\s*$/i, '')
    .replace(/\s+(?:sub\s*total|grand\s*total|total\s*bayar|harga\s*jual)\s*[:.]?\s*(?:rp\s*)?[\d.,]+\s*$/i, '')
    .replace(/\s+(?:t|o)tal\s*[:.]?\s*rp\s*[\d.,]+\s*$/i, '')
    .trim();

/**
 * Label "Dine In" / "Take Away" / "Quick Service" sering tercetak di tengah
 * daftar menu (mis. di antara nama item dan baris harganya). Ketika ML Kit
 * menggabungkannya dengan baris tetangga — "Moun blanc coffee Dine In" atau
 * "Dine In 1x Rp 25.000,00" — baris itu dulu diklasifikasi metadata sehingga
 * NAMA ITEM ikut terbuang dan item hilang. Label seperti ini hanya dibuang
 * dari ujung baris, bukan membuang seluruh baris.
 */
const stripVendorNoise = (line: string) => {
  const stripped = line
    .replace(/^(?:dine\s*in|take\s*away|quick\s*service)\b[\s:.-]*/i, '')
    .replace(/[\s:.-]+(?:dine\s*in|take\s*away|quick\s*service)\b[\s:.-]*$/i, '')
    .trim();
  // Baris yang isinya memang hanya label itu dibiarkan utuh agar tetap
  // dikenali sebagai metadata.
  return stripped || line;
};

const isNonItemLine = (line: string) =>
  !line ||
  isAddress(line) ||
  isMeta(line) ||
  /^(?:\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}:\d{2}(?::\d{2})?|[.:,\-\s]+)$/i.test(line);

const pushPrice = (
  items: BillItem[],
  name: string,
  priceText: string,
  quantity = 1,
  minimumPrice = 100,
) => {
  const price = parseMoney(priceText);
  const cleanName = name
    .replace(/^\d+\s*[.)-]\s*/, '')
    // Awalan qty POS (mis. "1 MIE AYAM") dibuang hanya bila sisa nama masih
    // >= 2 kata, agar nama produk 1 kata berawasan angka seperti "7 UP" utuh.
    .replace(/^\d{1,2}\s+(?=\S+\s+\S)/, '')
    // Qty yang menempel di nama: "NASI GORENG (2)", "MIE AYAM 2 PCS".
    .replace(/\s*[([]\s*\d{1,2}\s*[)\]]\s*$/, '')
    .replace(/\s*[,;:]?\s*\b\d{1,3}\s*(?:pcs|bks|btg|box|pak|pack|ctn|sachet|sch|pouch|btl|botol|klg|kaleng|dus|set)\b\.?\s*$/i, '')
    // Sisa tanda buka yang terpotong OCR ("KOPI (") — tutup kurung yang
    // seimbang seperti "(1,25 KG)" tidak boleh dibuang.
    .replace(/^[\s:,\-)\]]+/, '')
    .replace(/[\s:,\-([{]+$/, '')
    .replace(/\s+/g, ' ');
  if (!cleanName || cleanName.length < 2 || price < minimumPrice || price > 10000000) return;

  // Keep one bill item per purchased unit so existing per-item assignment still works.
  const count = Math.max(1, Math.min(quantity, 30));
  for (let i = 0; i < count; i++) items.push(makeItem(cleanName, price));
};

interface RetailRow {
  name: string;
  quantity: number;
  unitPrice: number;
  /**
   * Total baris apa adanya. Dipakai baris berbobot/qty pecahan (mis.
   * "APEL 1,25 KG 20.000 25.000") yang tidak masuk akal dipecah per unit —
   * satu item dengan harga = total baris, supaya uangnya tidak hilang.
   */
  lineTotal?: number;
}

const retailNumber = String.raw`\d{1,7}(?:[.,]\s?\d{3})*`;

const totalsMatch = (quantity: number, unitPrice: number, total: number) =>
  quantity > 0 &&
  unitPrice > 0 &&
  total > 0 &&
  Math.abs(quantity * unitPrice - total) <= Math.max(2, unitPrice * 0.02);

/** Satuan hitung yang sering dicetak di kolom qty ("2 BKS", "1 PCS"). */
const COUNT_UNIT_TOKENS =
  /(\b\d{1,4})\s*(?:PCS|PC|BKS|BTG|BOX|PAK|PACK|CTN|SACHET|SCH|POUCH|BTL|BOTOL|KLG|KALENG|DUS|SET)\b\.?/gi;

const stripCountUnits = (line: string) => line.replace(COUNT_UNIT_TOKENS, '$1');

const WEIGHT_UNIT = String.raw`(KG|KGS|KILO|KILOGRAM|ONS|GR|GRM|GRAM|LTR|LITER|LT|ML)`;

/**
 * Baris berbobot: "APEL FUJI 1,25 KG x 20.000 25.000", "BAWANG 250 GR 40.000
 * 10.000", "SUSU 1 LTR 18.000 18.000". Divalidasi dengan rumus
 * qty × harga-satuan ≈ total (gram dianggap harga per kg) supaya baris sampah
 * tidak ikut jadi item.
 */
const parseWeightRows = (line: string): RetailRow[] => {
  if (/^(?:diskon|promo|voucher|potongan|harga jual|sub\s*total|total|tunai|kembali)\b/i.test(line)) {
    return [];
  }
  const match = line.match(
    new RegExp(
      String.raw`^(.+?)\s+(\d{1,6}(?:[.,]\d{1,3})?)\s*` +
        WEIGHT_UNIT +
        String.raw`\.?\s*(?:[x×@]\s*)?(?:rp\s*)?(` +
        retailNumber +
        String.raw`)\s+(?:rp\s*)?(` +
        retailNumber +
        String.raw`)\s*$`,
      'i',
    ),
  );
  if (!match) return [];

  const name = match[1].replace(/[\s,;:.-]+$/, '').trim();
  if (!/[A-Za-zÀ-ÿ]{2,}/.test(name) || name.length < 2) return [];

  const rawQty = Number(match[2].replace(',', '.'));
  const unitLabel = match[3].toUpperCase() === 'KGS' ? 'KG' : match[3].toUpperCase();
  const unitPrice = parseMoney(match[4]);
  const lineTotal = parseMoney(match[5]);
  if (!(rawQty > 0) || unitPrice <= 0 || lineTotal <= 0) return [];

  // Gram/ons dicetak dengan harga per kg, jadi harga per gram = harga / 1000
  // (ons: / 100 atau 10 ons = 1 kg).
  const perUnit =
    /^(GR|GRM|GRAM)$/.test(unitLabel)
      ? unitPrice / 1000
      : unitLabel === 'ONS'
        ? unitPrice / 100
        : unitPrice;
  const tolerance = Math.max(2, lineTotal * 0.04);
  if (Math.abs(rawQty * perUnit - lineTotal) > tolerance) return [];

  const label = `${match[2]} ${unitLabel}`;
  if (!Number.isInteger(rawQty) || perUnit !== unitPrice) {
    return [{ name: `${name} (${label})`, quantity: 1, unitPrice: lineTotal, lineTotal }];
  }
  return [{ name, quantity: rawQty, unitPrice }];
};

const splitMergedRetailNames = (text: string, expectedCount: number): string[] => {
  const boundaries = [...text.matchAll(/\b\d{2,4}(?:\s*(?:ML|G|GR))?\s+(?=[A-Z])/gi)]
    .map((match) => (match.index ?? 0) + match[0].search(/\s/))
    .filter((index) => index > 0);

  if (expectedCount === 1) return [text.trim()];
  if (boundaries.length < expectedCount - 1) return [];

  const names: string[] = [];
  let start = 0;
  for (let i = 0; i < expectedCount - 1; i++) {
    const boundary = boundaries[i];
    names.push(text.slice(start, boundary).trim());
    start = boundary;
  }
  names.push(text.slice(start).trim());
  return names.every(Boolean) ? names : [];
};

const parseRetailRows = (rawLine: string): RetailRow[] => {
  // "2 BKS" / "1 PCS" di kolom qty: satuannya dibuang agar qty tetap terbaca
  // sebagai kolom angka, bukan ikut menjadi bagian nama produk.
  const line = stripCountUnits(rawLine);
  if (/^(?:diskon|harga jual|total|tunai|kembali|anda hemat)\b/i.test(line)) return [];

  // Numbers glued to letters ("45OO" garble, "72G"/"500ML" pack sizes) are
  // not price columns — drop them so they stay part of the product name.
  const matches = [...line.matchAll(new RegExp(retailNumber, 'g'))].filter((match) => {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    return !/[A-Za-zÀ-ÿ]/.test(line[start - 1] ?? '') && !/[A-Za-zÀ-ÿ]/.test(line[end] ?? '');
  });
  if (matches.length < 2) return [];
  const values = matches.map((match) => parseMoney(match[0]));
  // Retail rows end with their total column; header/license lines keep
  // trailing text after the numbers, so they never reach the row logic.
  const last = matches[matches.length - 1];
  if ((last.index ?? 0) + last[0].length < line.trimEnd().length) return [];
  const nameBefore = (count: number) => {
    const match = matches[matches.length - count];
    return match ? line.slice(0, match.index ?? 0).trim() : '';
  };

  // Two product entries were sometimes joined into one OCR row. POS columns
  // print both quantities, then both unit prices, then both line totals.
  if (values.length >= 6) {
    const [qtyA, qtyB, unitA, unitB, totalA, totalB] = values.slice(-6);
    const namePrefix = nameBefore(6);
    if (
      /[A-Za-zÀ-ÿ]/.test(namePrefix) &&
      Number.isInteger(qtyA) &&
      Number.isInteger(qtyB) &&
      totalsMatch(qtyA, unitA, totalA) &&
      totalsMatch(qtyB, unitB, totalB)
    ) {
      const names = splitMergedRetailNames(namePrefix, 2);
      if (names.length === 2) {
        return [
          { name: names[0], quantity: qtyA, unitPrice: unitA },
          { name: names[1], quantity: qtyB, unitPrice: unitB },
        ];
      }
    }
  }

  // OCR may omit a repeated unit-price column for a cheap second product,
  // leaving qtyA, qtyB, unitA, totalA, totalB. Infer unitB only if integral.
  if (values.length >= 5) {
    const [qtyA, qtyB, unitA, totalA, totalB] = values.slice(-5);
    const unitB = qtyB > 0 ? totalB / qtyB : 0;
    const namePrefix = nameBefore(5);
    if (
      /[A-Za-zÀ-ÿ]/.test(namePrefix) &&
      Number.isInteger(qtyA) &&
      Number.isInteger(qtyB) &&
      Number.isInteger(unitB) &&
      totalsMatch(qtyA, unitA, totalA) &&
      totalsMatch(qtyB, unitB, totalB)
    ) {
      const names = splitMergedRetailNames(namePrefix, 2);
      if (names.length === 2) {
        return [
          { name: names[0], quantity: qtyA, unitPrice: unitA },
          { name: names[1], quantity: qtyB, unitPrice: unitB },
        ];
      }
    }
  }

  const [quantity, unitPrice, total] = values.slice(-3);
  const namePrefix = nameBefore(3);
  if (
    values.length >= 3 &&
    /[A-Za-zÀ-ÿ]/.test(namePrefix) &&
    Number.isInteger(quantity) &&
    totalsMatch(quantity, unitPrice, total)
  ) {
    return [{ name: namePrefix, quantity, unitPrice }];
  }

  // ML Kit can garble or drop a single numeric column on a row (e.g. unit
  // price read as "45OO", or the qty digit missed). When qty x unit no
  // longer matches the printed total, re-read the last two columns as
  // [qty, total] or [unit, total]. Accept only exact division in sane
  // ranges; the name must have two consecutive letters so bare "1x ..."
  // price rows never qualify.
  const fallbackName = nameBefore(2);
  const [mid, totalValue] = values.slice(-2);
  // Nama wajib berisi kata (>= 3 huruf): "1x Rp" hanya qty+mata uang, bukan
  // nama produk — biarkan jalur "qty x harga" yang menanganinya.
  if (/[A-Za-zÀ-ÿ]{3,}/.test(fallbackName) && Number.isInteger(mid)) {
    if (mid >= 1 && mid <= 99 && totalValue % mid === 0) {
      const unit = totalValue / mid;
      if (unit >= 100 && unit <= 10000000) {
        return [{ name: fallbackName, quantity: mid, unitPrice: unit }];
      }
    }
    if (mid >= 100 && mid <= 10000000 && totalValue % mid === 0) {
      const qty = totalValue / mid;
      if (qty >= 1 && qty <= 99) {
        return [{ name: fallbackName, quantity: qty, unitPrice: mid }];
      }
    }
  }

  return [];
};

const parseNumberedReceipt = (lines: string[]): BillItem[] => {
  const names: string[] = [];
  const prices: { price: string; quantity: number }[] = [];

  for (const line of lines) {
    if (isSummaryLine(line)) break;
    if (isAdjustmentLine(line)) continue;
    if (isMeta(line) || isAddress(line)) continue;

    const numbered = line.match(/^\d{1,2}[.)]\s*([A-Za-zÀ-ÿ].*)$/);
    if (numbered) {
      const name = numbered[1]
        .replace(/\s+\d{1,2}\s*[x×]\s*(?:@\s*)?(?:rp\s*)?.*$/i, '')
        .trim();
      if (name) names.push(name);
    }

    const price = line.match(
      /(\d{1,2})\s*[x×]\s*(?:@\s*)?(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})/i,
    );
    if (price) prices.push({ quantity: Number(price[1]), price: price[2] });
  }

  if (names.length < 2 || prices.length < names.length) return [];

  const items: BillItem[] = [];
  for (let i = 0; i < names.length; i++) {
    pushPrice(items, names[i], prices[i].price, prices[i].quantity);
  }
  return items;
};

/**
 * Parses line-oriented receipt text. Input can be ML Kit's raw text or rows
 * reconstructed from its bounding boxes. Koreksi user tidak dipakai di sini —
 * pemakaiannya ada di ocrLearning.applyLearning.
 */
export const parseReceiptText = (ocrRawText: string): BillItem[] => {
  const lines = splitReceiptLines(ocrRawText);
  const numberedItems = parseNumberedReceipt(lines);
  if (numberedItems.length > 0) return numberedItems;

  const items: BillItem[] = [];
  let pendingName = '';
  /** Fragmen nama pada baris terakhir saja — dipakai menyambung nama retail yang terpotong. */
  let pendingTail = '';
  let pendingQuantity = 1;
  // Nama item bisa terpecah beberapa baris ("HIBISCUS PUNCH STRAWBERRY" +
  // "REGULAR"). Dibatasi 2 fragmen terakhir supaya blok identitas toko di atas
  // struk tidak ikut menempel ke nama item pertama, tapi varian tetap utuh.
  const MAX_PENDING_PARTS = 2;
  const pendingParts: string[] = [];
  const addPending = (part: string) => {
    const clean = part.trim();
    if (!clean) return;
    pendingParts.push(clean);
    while (pendingParts.length > MAX_PENDING_PARTS) pendingParts.shift();
    pendingName = pendingParts.join(' ');
    pendingTail = clean;
  };
  const resetPending = () => {
    pendingParts.length = 0;
    pendingName = '';
    pendingTail = '';
    pendingQuantity = 1;
  };

  for (const rawLine of lines) {
    // Label vendor yang menempel & potongan footer dipotong dulu, supaya nama
    // dan harga item tidak ikut hilang (lihat stripVendorNoise / stripTrailingSummary).
    const line = stripVendorNoise(stripTrailingSummary(rawLine));
    if (isSummaryLine(line)) break;
    if (isAdjustmentLine(line)) continue;
    if (isNonItemLine(line)) {
      // Baris alamat menandai akhir blok identitas toko: nama toko yang sudah
      // terkumpul dibuang agar tidak menempel ke nama item pertama.
      if (isAddress(line)) resetPending();
      continue;
    }

    // Cafe POS: the first amount after @ is the unit price; the rightmost
    // amount is the extended line total and must never become the item name.
    const atUnitPrice = line.match(
      /^(.*?)\s*(\d{1,2})\s*[x×]\s*@\s*(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})(?:\s+(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,}))?$/i,
    );
    if (atUnitPrice) {
      const name = atUnitPrice[1].trim() || pendingName;
      if (name) pushPrice(items, name, atUnitPrice[3], Number(atUnitPrice[2]));
      resetPending();
      continue;
    }

    // Baris berbobot/qty desimal: "APEL 1,25 KG x 20.000 25.000" atau
    // "BAWANG 250 GR 40.000 10.000". Satu item dengan harga = total baris,
    // karena qty pecahan tidak bisa dipecah per unit tanpa mengubah uang.
    const weightRows = parseWeightRows(line);
    if (weightRows.length > 0) {
      for (const row of weightRows) {
        pushPrice(items, row.name, String(row.lineTotal ?? row.unitPrice), 1, 1);
      }
      resetPending();
      continue;
    }

    // Retail receipt row: product, quantity, unit price, extended total.
    // Accept it only when quantity × unit price agrees with the printed total.
    const retailRow = parseRetailRows(line);
    if (retailRow.length > 0) {
      for (const row of retailRow) {
        // Nama produk yang terpotong ke baris sebelumnya (baris nama hanya
        // berisi ukuran/satuan, mis. "72G") disatukan lagi dengan fragmen nama
        // terakhir — bukan seluruh nama tertunda, agar nama toko di header
        // tidak ikut menempel.
        const rowName =
          row.name.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 3
            ? row.name
            : [pendingTail, row.name].filter(Boolean).join(' ').trim();
        pushPrice(items, rowName, String(row.unitPrice), row.quantity, 1);
      }
      resetPending();
      continue;
    }

    // Numbered menu name: "1. Es Kopi Lemon"
    const numberedName = line.match(/^\d{1,2}[.)]\s*([A-Za-zÀ-ÿ].+)$/);
    if (numberedName) {
      resetPending();
      addPending(numberedName[1]);
      continue;
    }

    // "1 X Rp 12.000 Rp 12.000": use the first printed price, not the duplicate
    // right-aligned amount. Also supports qty-price lines without the Rp prefix.
    const quantityPrice = line.match(
      /^(\d{1,2})\s*[x×]\s*(?:@\s*)?(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})(?:\s+(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,}))?$/i,
    );
    if (quantityPrice) {
      if (pendingName) pushPrice(items, pendingName, quantityPrice[2], Number(quantityPrice[1]));
      resetPending();
      continue;
    }

    // OCR can split "1x @15.000" into separate "1x" and "@15.000" rows.
    // Keep quantity separate from the item name until its amount is read.
    const quantityOnly = line.match(/^(?:(.+?)\s+)?(\d{1,2})\s*[x×]$/i);
    if (quantityOnly) {
      const namePart = quantityOnly[1]?.trim();
      if (namePart) addPending(namePart);
      pendingQuantity = Number(quantityOnly[2]);
      continue;
    }

    // Item name and amount on one OCR row, including tabular receipt columns.
    const inlinePrice = line.match(
      /^(.*?)(?:\s+|@+\s*)(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})\s*$/i,
    );
    if (inlinePrice) {
      const name = inlinePrice[1]
        .replace(/^\d{1,2}\s*[x×]\s*/i, '')
        .replace(/[@:]+/g, ' ')
        .trim();
      if (name) {
        pushPrice(items, name, inlinePrice[2]);
        resetPending();
        continue;
      }
    }

    // Standalone price after an item name.
    const standalonePrice = line.match(
      /^(?:@\s*)?(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})$/i,
    );
    if (standalonePrice) {
      if (pendingName) {
        pushPrice(items, pendingName, standalonePrice[1], pendingQuantity);
        resetPending();
      }
      continue;
    }

    // Harga di depan nama (sebagian struk mencetak nominal lebih dulu):
    // "Rp 12.500,- PARACETAMOL", "8.000 VITAMIN C". Nama wajib berisi huruf
    // dan tanpa angka, supaya baris kolom angka/tanggal tidak ikut masuk.
    const priceFirst = line.match(
      /^(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|(\d{4,}))\s*[,.]?\s*[-−]?\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'/&+()-]*)$/i,
    );
    if (priceFirst) {
      const firstName = priceFirst[3].trim();
      // Nama wajib "nama barang", bukan label biaya/ringkasan yang kebetulan
      // dicetak setelah nominal ("18.000 DISKON").
      if (
        !/\d/.test(firstName) &&
        firstName.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 3 &&
        !isFooter(firstName)
      ) {
        pushPrice(items, firstName, priceFirst[1]);
        resetPending();
        continue;
      }
    }

    if (/[A-Za-zÀ-ÿ]/.test(line)) {
      const nameFragment = line
        .replace(/\s+\d{1,2}\s*[x×]\s*$/i, '')
        .replace(/[:]+/g, ' ')
        .trim();
      if (nameFragment) addPending(nameFragment);
    }
  }

  // Fallback for POS layouts that print all "@ unit price" values separately
  // from product names. Only use it if the sequential parser found no items.
  if (items.length === 0) {
    const prices: number[] = [];
    const names: string[] = [];
    for (const line of lines) {
      if (isFooter(line)) break;
      const atPrice = line.match(/@\s*(?:rp\s*)?((?:\d{1,3}(?:[.,]\s?\d{3})+)|\d{4,})/i);
      if (atPrice) prices.push(parseMoney(atPrice[1]));
      if (!isNonItemLine(line) && !isFooter(line) && /[A-Za-zÀ-ÿ]/.test(line) &&
        !/^(?:kasir|cashier)$/i.test(line) &&
        !/^(?:\d+\s*[x×]|subtotal|total|tax|pajak|service|payment)/i.test(line)) {
        const name = line.replace(/@\s*[\d.,]+/g, '').trim();
        if (name && !moneyPattern.test(name)) {
          if (/^(?:regular|small|medium|large)$/i.test(name) && names.length > 0) {
            names[names.length - 1] += ` ${name}`;
          } else {
            names.push(name);
          }
        }
      }
    }

    const count = Math.min(prices.length, names.length);
    for (let i = 0; i < count; i++) pushPrice(items, names[i], String(prices[i]));
  }

  return items;
};

export interface ParsedExtras {
  taxMode: 'nominal' | 'percent';
  taxPercent: number;
  taxNominal: number;
  serviceCharge: number;
  discount: number;
}

const extractAmounts = (line: string) => {
  const matches = line.match(/(?:rp\s*)?(?:\d{1,3}(?:[.,]\s?\d{3})+|\d{4,})/gi) ?? [];
  return matches.map(parseMoney).filter((amount) => amount > 0);
};

export const detectReceiptExtras = (ocrRawText: string, subtotal = 0): ParsedExtras => {
  const lines = splitReceiptLines(ocrRawText);

  // Baris kontak sering mengandung kata yang mirip label biaya ("Dan
  // pelayanan hub 0813-6661-8619") — nomor HP/WA tidak boleh dibaca sebagai
  // nominal rupiah. Baris seperti ini dilewati sepenuhnya saat mencari biaya.
  const isContactLine = (line: string) =>
    /(?:hub|telp|tlp|telepon|whatsapp|instagram|facebook|email|surel|sms|call\s*center|cs\b|sandi|wifi|password|follow|kunjungi|website|www\.)/i.test(
      line,
    ) || /\b0\d{2,3}[-.\s]?\d{3,4}[-.\s]?\d{3,4}\b/.test(line);

  const labelAmount = (pattern: RegExp) => {
    const candidates: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (!pattern.test(lines[i]) || isContactLine(lines[i])) continue;
      const sameLine = extractAmounts(lines[i]);
      candidates.push(...sameLine);
      if (sameLine.length) continue;

      // Some thermal printers OCR labels and right-aligned values as adjacent rows.
      for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
        if (isFooter(lines[j]) || isContactLine(lines[j]) || /subtotal|grand total|total\b/i.test(lines[j])) break;
        const amounts = extractAmounts(lines[j]);
        candidates.push(...amounts);
        if (amounts.length) break;
      }
    }
    return candidates.length ? Math.max(...candidates) : 0;
  };

  let detectedSubtotal = subtotal;
  const subtotalAmount = labelAmount(/sub\s*total/i);
  if (subtotalAmount > 0) detectedSubtotal = subtotalAmount;

  const percentMatch = lines.join('\n').match(
    /\b(?:tax|pb1|ppn|pajak|vat|gst)\b[^\n%]{0,10}?(\d{1,2}(?:[.,]\d+)?)\s*%/i,
  );
  const taxPercent = percentMatch ? Number(percentMatch[1].replace(',', '.')) : 0;
  const hasTaxLabel = lines.some((line) => /(?:\btax\b|\bpb1\b|\bppn\b|\bpajak\b|\bvat\b|\bgst\b)/i.test(line));
  const combinedFee = labelAmount(/service\s*charge\s*&/i);
  let taxCandidate = labelAmount(/(?:\btax\b|\bpb1\b|\bppn\b|\bpajak\b|\bvat\b|\bgst\b)/i);
  // Biaya tambahan non-pajak (service, ongkir/pengiriman, kemasan) dijumlah
  // per jenis label — bukan diambil maksimum — supaya struk pesan-antar yang
  // mencetak ongkir + kemasan sekaligus tetap tutup totalnya. Nilai kembar
  // dianggap label ganda untuk biaya yang sama, jadi hanya dihitung sekali.
  const feeBuckets = [
    labelAmount(/(?:service|layanan|servis)/i),
    labelAmount(/(?:ongkir|ongkos\s*kirim|biaya\s*(?:kirim|pengiriman|delivery)|delivery)/i),
    labelAmount(/(?:kemasan|packing|kantong)/i),
  ].filter((amount) => amount > 0);
  const seenFeeAmounts = new Set<number>();
  let serviceCharge = 0;
  feeBuckets.forEach((amount) => {
    if (seenFeeAmounts.has(amount)) return;
    seenFeeAmounts.add(amount);
    serviceCharge += amount;
  });
  const discount = labelAmount(/(?:disc(?:ount)?|diskon|promo|voucher|potongan|hemat|cashback)/i);

  // Struk yang menyatakan pajak sudah termasuk harga tidak boleh diinferensi
  // (kalau tidak, pajak terhitung dua kali).
  const taxIncluded = lines.some((line) =>
    /(?:termasuk|sudah\s*termasuk|include[sd]?|incl\.?|inc\.?)\s*(?:pajak|tax|ppn|pb1)/i.test(line),
  );

  // Many cafe receipts print a single "Service Charge &" amount and then a
  // separate "TAX" caption without another amount. Treat the combined amount
  // as the one extra charge, rather than losing it or counting it twice.
  if (combinedFee > 0 && hasTaxLabel) {
    taxCandidate = Math.max(taxCandidate, combinedFee);
    serviceCharge = 0;
  }

  // If the OCR separates all numeric columns from their labels, infer the
  // single tax/fee amount from grand total minus subtotal only when the
  // receipt explicitly has a tax label and no fee amount was read.
  if (
    hasTaxLabel &&
    taxPercent === 0 &&
    taxCandidate === 0 &&
    combinedFee === 0 &&
    serviceCharge === 0 &&
    discount === 0 &&
    !taxIncluded &&
    detectedSubtotal > 0
  ) {
    const totals = lines.flatMap(extractAmounts)
      .filter((amount) => amount > detectedSubtotal && amount <= detectedSubtotal * 1.5)
      .sort((a, b) => a - b);
    if (totals.length > 0) {
      const inferredExtra = totals[0] - detectedSubtotal;
      const nearbyAmounts = lines.flatMap(extractAmounts)
        .filter((amount) =>
          amount > 0 &&
          amount < detectedSubtotal &&
          Math.abs(amount - inferredExtra) <= Math.max(100, inferredExtra * 0.03),
        )
        .sort((a, b) => Math.abs(a - inferredExtra) - Math.abs(b - inferredExtra));
      taxCandidate = nearbyAmounts[0] ?? inferredExtra;
    }
  }

  const validTax = taxPercent === 0 &&
    taxCandidate > 0 &&
    (detectedSubtotal === 0 ||
      (taxCandidate < detectedSubtotal &&
        taxCandidate / detectedSubtotal >= 0.025 &&
        taxCandidate / detectedSubtotal <= 0.2))
    ? taxCandidate
    : 0;

  // Pembulatan ("PEMBULATAN 136" / "ROUNDING (136)") bukan item, tapi tetap
  // uang yang dibayar. Dilipat ke biaya layanan (positif) atau diskon
  // (negatif) supaya total di aplikasi tetap sama dengan struk; batas 2%
  // mencegah baris lain ikut tertangkap.
  const roundingLine = lines.find((line) => /(?:pembulatan|rounding|penyesuaian|adjustment)/i.test(line));
  const roundingMatch = roundingLine?.match(
    /(?:pembulatan|rounding|penyesuaian|adjustment)\s*:?\s*(?:rp\s*)?([-−(]?\s*(?:\d{1,3}(?:[.,]\s?\d{3})+|\d{1,7}))/i,
  );
  const roundingAmount = roundingMatch ? parseMoney(roundingMatch[1]) : 0;
  const roundingIsNegative = !!roundingMatch && /[-−(]/.test(roundingMatch[1]);
  let extraService = serviceCharge;
  let extraDiscount = discount;
  if (roundingAmount > 0 && roundingAmount <= Math.max(1000, detectedSubtotal * 0.02)) {
    if (roundingIsNegative) extraDiscount += roundingAmount;
    else extraService += roundingAmount;
  }

  // Rekonsiliasi total: sebagian POS membulatkan grand total TANPA mencetak
  // baris pembulatan (mis. 46.365 + 4.637 = 51.002 tapi struk menulis
  // "Grand Total 51.000"). Hanya selisih <= Rp 500 yang dianggap pembulatan —
  // batas absolut, bukan persentase, supaya angka struk yang salah baca tidak
  // pernah berubah menjadi "biaya" besar di aplikasi.
  const grandTotalLine =
    lines.find((line) => /grand\s*total/i.test(line)) ??
    lines.find((line) =>
      /^\s*(?:grand\s*)?(?:t|o)tal\b(?!\s*(?:bayar|tunai|item|qty|disc|diskon|hemat|qris|edc))/i.test(line),
    );
  const grandTotalAmount = grandTotalLine ? (extractAmounts(grandTotalLine).pop() ?? 0) : 0;
  if (grandTotalAmount > 0 && detectedSubtotal > 0 && taxPercent === 0) {
    const expected = detectedSubtotal + validTax + extraService - extraDiscount;
    const diff = grandTotalAmount - expected;
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 500) {
      if (diff > 0) extraService += diff;
      else extraDiscount += -diff;
    }
  }

  return {
    taxMode: taxPercent > 0 ? 'percent' : 'nominal',
    taxPercent,
    taxNominal: validTax,
    serviceCharge: extraService > 0 && extraService < (detectedSubtotal || 10000000)
      ? extraService
      : 0,
    discount: extraDiscount > 0 && extraDiscount < (detectedSubtotal || 10000000) ? extraDiscount : 0,
  };
};
