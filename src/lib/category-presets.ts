import type {
  ActivityLogItem,
  BookingRecord,
  PSUnit,
  SheetRelation,
} from "./mock-data";

export type BookingUnitType = "jam" | "hari" | "sesi";

export interface CategoryPreset {
  category: string;
  templateTitle: string;
  templateDescription: string;
  spreadsheetTitle: string;
  resourceSheetName: string;
  customerSheetName: string;
  bookingSheetName: string;
  resourceIdKey: string;
  resourceTypeKey: string;
  resourceTypeLabel: string;
  bookingIdKey: string;
  bookingPrefix: string;
  unitLabel: BookingUnitType;
  resourceMetricTitle: string;
  resourceMetricUnit: string;
  bookingMetricTitle: string;
  defaultUnits: PSUnit[];
  defaultBookings: BookingRecord[];
  defaultLogs: ActivityLogItem[];
  defaultRelations: SheetRelation[];
  defaultAgentInstructions: string;
  quickScenarios: [string, string, string];
  defaultCancelId: string;
}

const RENTAL_PS_PRESET: CategoryPreset = {
  category: "Rental PlayStation",
  templateTitle: "Template Rental PS",
  templateDescription:
    "Struktur lengkap untuk pengelolaan unit konsol, data member, dan log penyewaan per jam.",
  spreadsheetTitle: "Rental_PS_Database",
  resourceSheetName: "Data_PS",
  customerSheetName: "Pelanggan",
  bookingSheetName: "Penyewaan",
  resourceIdKey: "unit_id",
  resourceTypeKey: "tipe_ps",
  resourceTypeLabel: "Tipe PS",
  bookingIdKey: "sewa_id",
  bookingPrefix: "SW",
  unitLabel: "jam",
  resourceMetricTitle: "Unit Tersedia",
  resourceMetricUnit: "unit",
  bookingMetricTitle: "Booking Aktif",
  defaultUnits: [
    {
      unit_id: "PS5-01",
      nama_unit: "PS5 VIP Ruang 1 (TV 55 inci)",
      tipe_ps: "PS5 Disc",
      jumlah_stik: 2,
      tarif: 15000,
      status: "Tersedia",
    },
    {
      unit_id: "PS5-02",
      nama_unit: "PS5 VIP Ruang 2 (TV 55 inci)",
      tipe_ps: "PS5 Digital",
      jumlah_stik: 2,
      tarif: 15000,
      status: "Tersedia",
    },
    {
      unit_id: "PS4-03",
      nama_unit: "PS4 Pro Reguler Bilik 3",
      tipe_ps: "PS4 Pro",
      jumlah_stik: 2,
      tarif: 10000,
      status: "Disewa",
    },
    {
      unit_id: "PS4-04",
      nama_unit: "PS4 Pro Reguler Bilik 4",
      tipe_ps: "PS4 Pro",
      jumlah_stik: 2,
      tarif: 10000,
      status: "Tersedia",
    },
  ],
  defaultBookings: [
    {
      sewa_id: "SW-002",
      pelanggan_id: "PLG-002",
      nama_pelanggan: "Dimas Wijaya",
      unit_id: "PS5-01",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "20:30",
      durasi_jam: 2,
      total_biaya: 30000,
      status: "Aktif",
    },
    {
      sewa_id: "SW-001",
      pelanggan_id: "PLG-001",
      nama_pelanggan: "Raka Pratama",
      unit_id: "PS4-03",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "19:00",
      durasi_jam: 3,
      total_biaya: 30000,
      status: "Aktif",
    },
    {
      sewa_id: "SW-003",
      pelanggan_id: "PLG-003",
      nama_pelanggan: "Sari Wulandari",
      unit_id: "PS4-04",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "15:00",
      durasi_jam: 2,
      total_biaya: 20000,
      status: "Selesai",
    },
  ],
  defaultLogs: [
    {
      id: "log_04",
      action: "create_booking",
      target: "Penyewaan (SW-002)",
      timestampWib: "20:31 WIB",
      status: "Berhasil",
    },
    {
      id: "log_03",
      action: "check_availability",
      target: "Data_PS",
      timestampWib: "20:30 WIB",
      status: "Berhasil",
    },
    {
      id: "log_02",
      action: "create_booking",
      target: "Penyewaan (SW-001)",
      timestampWib: "19:02 WIB",
      status: "Berhasil",
    },
    {
      id: "log_01",
      action: "sync_schema",
      target: "Rental_PS_Database",
      timestampWib: "18:45 WIB",
      status: "Berhasil",
    },
  ],
  defaultRelations: [
    {
      id: "rel_booking_resource",
      fromSheet: "Penyewaan",
      fromColumn: "unit_id",
      toSheet: "Data_PS",
      toColumn: "unit_id",
      cardinality: "many-to-one",
      description: "Memastikan setiap transaksi booking merujuk ke unit konsol yang valid di Data_PS.",
    },
    {
      id: "rel_booking_customer",
      fromSheet: "Penyewaan",
      fromColumn: "pelanggan_id",
      toSheet: "Pelanggan",
      toColumn: "pelanggan_id",
      cardinality: "many-to-one",
      description: "Menghubungkan jadwal penyewaan dengan identitas dan nomor HP di sheet Pelanggan.",
    },
  ],
  defaultAgentInstructions:
    "1. Jam operasional toko: 09:00 - 23:00 WIB.\n2. Selalu cek ketersediaan unit di tab Data_PS sebelum mengonfirmasi jadwal.\n3. Sebelum mencatat booking baru, wajib minta nama lengkap, durasi sewa, dan nomor HP aktif pelanggan.\n4. Informasikan total tarif berdasarkan tarif per jam sebelum menyimpan ke tab Penyewaan.",
  quickScenarios: ["Cek PS5 jam 19:00", "Booking 2 jam", "Batalkan SW-002"],
  defaultCancelId: "SW-002",
};

const SEWA_LAPANGAN_PRESET: CategoryPreset = {
  category: "Sewa Lapangan & Ruang",
  templateTitle: "Template Sewa Lapangan",
  templateDescription:
    "Struktur jadwal lapangan futsal, badminton, atau ruang acara dengan validasi slot jam.",
  spreadsheetTitle: "Jadwal_Lapangan_Database",
  resourceSheetName: "Daftar_Lapangan",
  customerSheetName: "Pelanggan",
  bookingSheetName: "Jadwal_Lapangan",
  resourceIdKey: "lapangan_id",
  resourceTypeKey: "jenis_lapangan",
  resourceTypeLabel: "Jenis Lapangan",
  bookingIdKey: "booking_id",
  bookingPrefix: "LPG",
  unitLabel: "jam",
  resourceMetricTitle: "Lapangan Tersedia",
  resourceMetricUnit: "lapangan",
  bookingMetricTitle: "Jadwal Aktif",
  defaultUnits: [
    {
      unit_id: "FUT-01",
      nama_unit: "Lapangan Futsal Vinyl A",
      tipe_ps: "Futsal Vinyl",
      jumlah_stik: 1,
      tarif: 120000,
      status: "Tersedia",
    },
    {
      unit_id: "FUT-02",
      nama_unit: "Lapangan Futsal Sintetis B",
      tipe_ps: "Futsal Sintetis",
      jumlah_stik: 1,
      tarif: 100000,
      status: "Disewa",
    },
    {
      unit_id: "BDM-01",
      nama_unit: "Lapangan Badminton Karpet 1",
      tipe_ps: "Badminton",
      jumlah_stik: 1,
      tarif: 45000,
      status: "Tersedia",
    },
    {
      unit_id: "BDM-02",
      nama_unit: "Lapangan Badminton Karpet 2",
      tipe_ps: "Badminton",
      jumlah_stik: 1,
      tarif: 45000,
      status: "Tersedia",
    },
  ],
  defaultBookings: [
    {
      sewa_id: "LPG-002",
      pelanggan_id: "PLG-002",
      nama_pelanggan: "Dimas Wijaya",
      unit_id: "FUT-01",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "20:00",
      durasi_jam: 2,
      total_biaya: 240000,
      status: "Aktif",
    },
    {
      sewa_id: "LPG-001",
      pelanggan_id: "PLG-001",
      nama_pelanggan: "Raka Pratama",
      unit_id: "FUT-02",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "19:00",
      durasi_jam: 1,
      total_biaya: 100000,
      status: "Aktif",
    },
    {
      sewa_id: "LPG-003",
      pelanggan_id: "PLG-003",
      nama_pelanggan: "Sari Wulandari",
      unit_id: "BDM-01",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "16:00",
      durasi_jam: 2,
      total_biaya: 90000,
      status: "Selesai",
    },
  ],
  defaultLogs: [
    {
      id: "log_lpg_04",
      action: "create_booking",
      target: "Jadwal_Lapangan (LPG-002)",
      timestampWib: "20:05 WIB",
      status: "Berhasil",
    },
    {
      id: "log_lpg_03",
      action: "check_availability",
      target: "Daftar_Lapangan",
      timestampWib: "20:04 WIB",
      status: "Berhasil",
    },
    {
      id: "log_lpg_02",
      action: "create_booking",
      target: "Jadwal_Lapangan (LPG-001)",
      timestampWib: "18:55 WIB",
      status: "Berhasil",
    },
    {
      id: "log_lpg_01",
      action: "sync_schema",
      target: "Jadwal_Lapangan_Database",
      timestampWib: "18:30 WIB",
      status: "Berhasil",
    },
  ],
  defaultRelations: [
    {
      id: "rel_booking_resource",
      fromSheet: "Jadwal_Lapangan",
      fromColumn: "lapangan_id",
      toSheet: "Daftar_Lapangan",
      toColumn: "lapangan_id",
      cardinality: "many-to-one",
      description: "Memastikan slot jadwal merujuk ke lapangan yang valid di Daftar_Lapangan.",
    },
    {
      id: "rel_booking_customer",
      fromSheet: "Jadwal_Lapangan",
      fromColumn: "pelanggan_id",
      toSheet: "Pelanggan",
      toColumn: "pelanggan_id",
      cardinality: "many-to-one",
      description: "Menghubungkan jadwal booking dengan nama dan nomor HP pemesan.",
    },
  ],
  defaultAgentInstructions:
    "1. Jam operasional arena: 08:00 - 23:00 WIB.\n2. Cek ketersediaan slot di tab Daftar_Lapangan dan Jadwal_Lapangan sebelum konfirmasi.\n3. Wajib minta nama pemesan, jenis lapangan, jam main, durasi jam, dan nomor HP aktif.\n4. Informasikan total tarif sewa sebelum mencatat booking baru.",
  quickScenarios: ["Cek lapangan jam 19:00", "Booking 2 jam", "Batalkan LPG-002"],
  defaultCancelId: "LPG-002",
};

const BARBERSHOP_PRESET: CategoryPreset = {
  category: "Barbershop & Salon",
  templateTitle: "Template Barbershop & Salon",
  templateDescription:
    "Struktur jadwal layanan cukur, paket perawatan, dan antrean pelanggan per sesi.",
  spreadsheetTitle: "Antrean_Barbershop_Database",
  resourceSheetName: "Layanan_Kapster",
  customerSheetName: "Pelanggan",
  bookingSheetName: "Janji_Temu",
  resourceIdKey: "layanan_id",
  resourceTypeKey: "kategori_layanan",
  resourceTypeLabel: "Kategori Layanan",
  bookingIdKey: "antrean_id",
  bookingPrefix: "ANT",
  unitLabel: "sesi",
  resourceMetricTitle: "Layanan Tersedia",
  resourceMetricUnit: "layanan",
  bookingMetricTitle: "Janji Temu Aktif",
  defaultUnits: [
    {
      unit_id: "SVC-01",
      nama_unit: "Haircut Reguler + Cuci (Kapster Ardi)",
      tipe_ps: "Haircut",
      jumlah_stik: 1,
      tarif: 45000,
      status: "Tersedia",
    },
    {
      unit_id: "SVC-02",
      nama_unit: "Haircut + Beard Trim (Kapster Hendra)",
      tipe_ps: "Grooming",
      jumlah_stik: 1,
      tarif: 65000,
      status: "Tersedia",
    },
    {
      unit_id: "SVC-03",
      nama_unit: "Hair Coloring & Toning",
      tipe_ps: "Coloring",
      jumlah_stik: 1,
      tarif: 150000,
      status: "Disewa",
    },
    {
      unit_id: "SVC-04",
      nama_unit: "Creambath & Pijat Kepala",
      tipe_ps: "Perawatan",
      jumlah_stik: 1,
      tarif: 55000,
      status: "Tersedia",
    },
  ],
  defaultBookings: [
    {
      sewa_id: "ANT-002",
      pelanggan_id: "PLG-002",
      nama_pelanggan: "Dimas Wijaya",
      unit_id: "SVC-01",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "19:30",
      durasi_jam: 1,
      total_biaya: 45000,
      status: "Aktif",
    },
    {
      sewa_id: "ANT-001",
      pelanggan_id: "PLG-001",
      nama_pelanggan: "Raka Pratama",
      unit_id: "SVC-02",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "18:30",
      durasi_jam: 1,
      total_biaya: 65000,
      status: "Aktif",
    },
    {
      sewa_id: "ANT-003",
      pelanggan_id: "PLG-003",
      nama_pelanggan: "Sari Wulandari",
      unit_id: "SVC-04",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "15:00",
      durasi_jam: 1,
      total_biaya: 55000,
      status: "Selesai",
    },
  ],
  defaultLogs: [
    {
      id: "log_ant_04",
      action: "create_booking",
      target: "Janji_Temu (ANT-002)",
      timestampWib: "19:18 WIB",
      status: "Berhasil",
    },
    {
      id: "log_ant_03",
      action: "check_availability",
      target: "Layanan_Kapster",
      timestampWib: "19:17 WIB",
      status: "Berhasil",
    },
    {
      id: "log_ant_02",
      action: "create_booking",
      target: "Janji_Temu (ANT-001)",
      timestampWib: "18:10 WIB",
      status: "Berhasil",
    },
    {
      id: "log_ant_01",
      action: "sync_schema",
      target: "Antrean_Barbershop_Database",
      timestampWib: "17:45 WIB",
      status: "Berhasil",
    },
  ],
  defaultRelations: [
    {
      id: "rel_booking_resource",
      fromSheet: "Janji_Temu",
      fromColumn: "layanan_id",
      toSheet: "Layanan_Kapster",
      toColumn: "layanan_id",
      cardinality: "many-to-one",
      description: "Memastikan janji temu merujuk ke paket layanan yang tersedia di Layanan_Kapster.",
    },
    {
      id: "rel_booking_customer",
      fromSheet: "Janji_Temu",
      fromColumn: "pelanggan_id",
      toSheet: "Pelanggan",
      toColumn: "pelanggan_id",
      cardinality: "many-to-one",
      description: "Menghubungkan antrean janji temu dengan nama dan nomor HP pelanggan.",
    },
  ],
  defaultAgentInstructions:
    "1. Jam layanan: 10:00 - 21:00 WIB.\n2. Cek jadwal layanan kosong di tab Layanan_Kapster sebelum konfirmasi jam datang.\n3. Wajib minta nama pelanggan, paket layanan yang dipilih, jam kedatangan, dan nomor HP aktif.\n4. Ingatkan pelanggan hadir 10 menit sebelum sesi dimulai.",
  quickScenarios: ["Cek jadwal haircut 19:00", "Booking 1 sesi", "Batalkan ANT-002"],
  defaultCancelId: "ANT-002",
};

const SEWA_KAMERA_PRESET: CategoryPreset = {
  category: "Sewa Kamera & Alat",
  templateTitle: "Template Sewa Kamera",
  templateDescription:
    "Struktur katalog kamera, lensa, tarif harian, dan log peminjaman alat operasional.",
  spreadsheetTitle: "Inventaris_Kamera_Database",
  resourceSheetName: "Katalog_Alat",
  customerSheetName: "Pelanggan",
  bookingSheetName: "Peminjaman",
  resourceIdKey: "alat_id",
  resourceTypeKey: "kategori_alat",
  resourceTypeLabel: "Kategori Alat",
  bookingIdKey: "pinjam_id",
  bookingPrefix: "PNJ",
  unitLabel: "hari",
  resourceMetricTitle: "Alat Tersedia",
  resourceMetricUnit: "alat",
  bookingMetricTitle: "Peminjaman Aktif",
  defaultUnits: [
    {
      unit_id: "CAM-01",
      nama_unit: "Sony A7 IV Body Only",
      tipe_ps: "Mirrorless",
      jumlah_stik: 1,
      tarif: 250000,
      status: "Tersedia",
    },
    {
      unit_id: "CAM-02",
      nama_unit: "Fujifilm X-T4 + Kit 18-55mm",
      tipe_ps: "Mirrorless",
      jumlah_stik: 1,
      tarif: 175000,
      status: "Tersedia",
    },
    {
      unit_id: "LNS-01",
      nama_unit: "Sony FE 24-70mm f/2.8 GM",
      tipe_ps: "Lensa",
      jumlah_stik: 1,
      tarif: 150000,
      status: "Disewa",
    },
    {
      unit_id: "GMB-01",
      nama_unit: "DJI RS 3 Pro Gimbal",
      tipe_ps: "Stabilizer",
      jumlah_stik: 1,
      tarif: 120000,
      status: "Tersedia",
    },
  ],
  defaultBookings: [
    {
      sewa_id: "PNJ-002",
      pelanggan_id: "PLG-002",
      nama_pelanggan: "Dimas Wijaya",
      unit_id: "CAM-01",
      tanggal_sewa: "2026-12-24",
      jam_mulai: "10:00",
      durasi_jam: 2,
      total_biaya: 500000,
      status: "Aktif",
    },
    {
      sewa_id: "PNJ-001",
      pelanggan_id: "PLG-001",
      nama_pelanggan: "Raka Pratama",
      unit_id: "LNS-01",
      tanggal_sewa: "2026-12-23",
      jam_mulai: "09:00",
      durasi_jam: 1,
      total_biaya: 150000,
      status: "Aktif",
    },
    {
      sewa_id: "PNJ-003",
      pelanggan_id: "PLG-003",
      nama_pelanggan: "Sari Wulandari",
      unit_id: "GMB-01",
      tanggal_sewa: "2026-12-22",
      jam_mulai: "11:00",
      durasi_jam: 1,
      total_biaya: 120000,
      status: "Selesai",
    },
  ],
  defaultLogs: [
    {
      id: "log_pnj_04",
      action: "create_booking",
      target: "Peminjaman (PNJ-002)",
      timestampWib: "16:20 WIB",
      status: "Berhasil",
    },
    {
      id: "log_pnj_03",
      action: "check_availability",
      target: "Katalog_Alat",
      timestampWib: "16:19 WIB",
      status: "Berhasil",
    },
    {
      id: "log_pnj_02",
      action: "create_booking",
      target: "Peminjaman (PNJ-001)",
      timestampWib: "10:05 WIB",
      status: "Berhasil",
    },
    {
      id: "log_pnj_01",
      action: "sync_schema",
      target: "Inventaris_Kamera_Database",
      timestampWib: "09:30 WIB",
      status: "Berhasil",
    },
  ],
  defaultRelations: [
    {
      id: "rel_booking_resource",
      fromSheet: "Peminjaman",
      fromColumn: "alat_id",
      toSheet: "Katalog_Alat",
      toColumn: "alat_id",
      cardinality: "many-to-one",
      description: "Memastikan transaksi pinjam merujuk ke kode alat yang valid di Katalog_Alat.",
    },
    {
      id: "rel_booking_customer",
      fromSheet: "Peminjaman",
      fromColumn: "pelanggan_id",
      toSheet: "Pelanggan",
      toColumn: "pelanggan_id",
      cardinality: "many-to-one",
      description: "Menghubungkan peminjaman dengan identitas dan nomor HP penyewa.",
    },
  ],
  defaultAgentInstructions:
    "1. Jam pengambilan dan pengembalian alat: 09:00 - 21:00 WIB.\n2. Cek ketersediaan alat di tab Katalog_Alat sebelum konfirmasi tanggal sewa.\n3. Wajib minta nama lengkap, durasi hari sewa, dan nomor HP aktif pelanggan.\n4. Informasikan bahwa penyewa wajib menunjukkan KTP asli saat pengambilan alat.",
  quickScenarios: ["Cek kamera tersedia", "Booking 2 hari", "Batalkan PNJ-002"],
  defaultCancelId: "PNJ-002",
};

function buildCustomServicePreset(
  customBusinessType?: string,
  bookingUnit: BookingUnitType = "sesi"
): CategoryPreset {
  const labelUsaha = customBusinessType?.trim() || "Usaha Jasa";
  const unitText =
    bookingUnit === "hari" ? "hari" : bookingUnit === "jam" ? "jam" : "sesi";
  const durasiSample = bookingUnit === "sesi" ? 1 : 2;

  return {
    category: "Usaha Jasa Lainnya",
    templateTitle: "Template Umum Usaha Jasa",
    templateDescription: `Struktur universal 3 tab (Daftar_Layanan, Pelanggan, Pesanan) yang fleksibel untuk ${labelUsaha}.`,
    spreadsheetTitle: "Operasional_Jasa_Database",
    resourceSheetName: "Daftar_Layanan",
    customerSheetName: "Pelanggan",
    bookingSheetName: "Pesanan",
    resourceIdKey: "item_id",
    resourceTypeKey: "kategori_item",
    resourceTypeLabel: "Kategori Layanan",
    bookingIdKey: "order_id",
    bookingPrefix: "ORD",
    unitLabel: bookingUnit,
    resourceMetricTitle: "Layanan Tersedia",
    resourceMetricUnit: "layanan",
    bookingMetricTitle: "Pesanan Aktif",
    defaultUnits: [
      {
        unit_id: "LYN-01",
        nama_unit: `Paket Reguler ${labelUsaha}`,
        tipe_ps: "Reguler",
        jumlah_stik: 1,
        tarif: 50000,
        status: "Tersedia",
      },
      {
        unit_id: "LYN-02",
        nama_unit: `Paket Lengkap ${labelUsaha}`,
        tipe_ps: "Lengkap",
        jumlah_stik: 1,
        tarif: 85000,
        status: "Tersedia",
      },
      {
        unit_id: "LYN-03",
        nama_unit: `Paket Prioritas ${labelUsaha}`,
        tipe_ps: "Prioritas",
        jumlah_stik: 1,
        tarif: 120000,
        status: "Disewa",
      },
      {
        unit_id: "LYN-04",
        nama_unit: `Konsultasi / Kunjungan ${labelUsaha}`,
        tipe_ps: "Khusus",
        jumlah_stik: 1,
        tarif: 75000,
        status: "Tersedia",
      },
    ],
    defaultBookings: [
      {
        sewa_id: "ORD-002",
        pelanggan_id: "PLG-002",
        nama_pelanggan: "Dimas Wijaya",
        unit_id: "LYN-01",
        tanggal_sewa: "2026-12-23",
        jam_mulai: "19:00",
        durasi_jam: durasiSample,
        total_biaya: 50000 * durasiSample,
        status: "Aktif",
      },
      {
        sewa_id: "ORD-001",
        pelanggan_id: "PLG-001",
        nama_pelanggan: "Raka Pratama",
        unit_id: "LYN-03",
        tanggal_sewa: "2026-12-23",
        jam_mulai: "17:00",
        durasi_jam: 1,
        total_biaya: 120000,
        status: "Aktif",
      },
      {
        sewa_id: "ORD-003",
        pelanggan_id: "PLG-003",
        nama_pelanggan: "Sari Wulandari",
        unit_id: "LYN-02",
        tanggal_sewa: "2026-12-23",
        jam_mulai: "14:00",
        durasi_jam: 1,
        total_biaya: 85000,
        status: "Selesai",
      },
    ],
    defaultLogs: [
      {
        id: "log_ord_04",
        action: "create_booking",
        target: "Pesanan (ORD-002)",
        timestampWib: "19:04 WIB",
        status: "Berhasil",
      },
      {
        id: "log_ord_03",
        action: "check_availability",
        target: "Daftar_Layanan",
        timestampWib: "19:03 WIB",
        status: "Berhasil",
      },
      {
        id: "log_ord_02",
        action: "create_booking",
        target: "Pesanan (ORD-001)",
        timestampWib: "17:01 WIB",
        status: "Berhasil",
      },
      {
        id: "log_ord_01",
        action: "sync_schema",
        target: "Operasional_Jasa_Database",
        timestampWib: "16:40 WIB",
        status: "Berhasil",
      },
    ],
    defaultRelations: [
      {
        id: "rel_booking_resource",
        fromSheet: "Pesanan",
        fromColumn: "item_id",
        toSheet: "Daftar_Layanan",
        toColumn: "item_id",
        cardinality: "many-to-one",
        description: "Memastikan setiap pesanan merujuk ke layanan yang valid di Daftar_Layanan.",
      },
      {
        id: "rel_booking_customer",
        fromSheet: "Pesanan",
        fromColumn: "pelanggan_id",
        toSheet: "Pelanggan",
        toColumn: "pelanggan_id",
        cardinality: "many-to-one",
        description: "Menghubungkan pesanan dengan identitas dan nomor HP di sheet Pelanggan.",
      },
    ],
    defaultAgentInstructions: `1. Layanan ${labelUsaha} beroperasi pukul 09:00 - 21:00 WIB.\n2. Selalu cek ketersediaan layanan di tab Daftar_Layanan sebelum konfirmasi jadwal.\n3. Wajib minta nama lengkap, paket layanan, jumlah ${unitText}, dan nomor HP aktif pelanggan.\n4. Informasikan estimasi biaya sebelum mencatat pesanan ke tab Pesanan.`,
    quickScenarios: [
      "Cek jadwal jam 19:00",
      `Buat pesanan ${durasiSample} ${unitText}`,
      "Batalkan ORD-002",
    ],
    defaultCancelId: "ORD-002",
  };
}

export function getCategoryPreset(
  category: string,
  customBusinessType?: string,
  bookingUnit?: BookingUnitType
): CategoryPreset {
  switch (category) {
    case "Sewa Lapangan & Ruang":
      return SEWA_LAPANGAN_PRESET;
    case "Barbershop & Salon":
      return BARBERSHOP_PRESET;
    case "Sewa Kamera & Alat":
      return SEWA_KAMERA_PRESET;
    case "Usaha Jasa Lainnya":
      return buildCustomServicePreset(customBusinessType, bookingUnit);
    case "Rental PlayStation":
    case "Rental Konsol PlayStation":
    default:
      return RENTAL_PS_PRESET;
  }
}