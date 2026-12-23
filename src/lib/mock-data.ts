export type ColumnDataType = "string" | "number" | "currency" | "date" | "enum" | "phone";

export interface SheetColumn {
  key: string;
  label: string;
  type: ColumnDataType;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  references?: {
    sheet: string;
    column: string;
  };
  required: boolean;
  description: string;
}

export interface SheetRelation {
  id: string;
  fromSheet: string;
  fromColumn: string;
  toSheet: string;
  toColumn: string;
  cardinality: "many-to-one" | "one-to-many";
  description: string;
}

export type SheetRowValue = string | number | boolean;
export type SheetRow = Record<string, SheetRowValue>;

export interface SheetDefinition {
  name: string;
  displayName: string;
  description: string;
  primaryKey: string;
  columns: SheetColumn[];
  rows: SheetRow[];
}

export interface PSUnit {
  unit_id: string;
  nama_unit: string;
  tipe_ps: string;
  jumlah_stik: number;
  tarif: number;
  status: "Tersedia" | "Disewa" | "Perawatan";
}

export interface CustomerRecord {
  pelanggan_id: string;
  nama: string;
  nomor_hp: string;
  telegram: string;
  terdaftar_sejak: string;
}

export interface BookingRecord {
  sewa_id: string;
  pelanggan_id: string;
  nama_pelanggan: string;
  unit_id: string;
  tanggal_sewa: string;
  jam_mulai: string;
  durasi_jam: number;
  total_biaya: number;
  status: "Aktif" | "Selesai" | "Dibatalkan";
}

export interface ActivityLogItem {
  id: string;
  action: "check_availability" | "create_booking" | "cancel_booking" | "sync_schema" | "update_status" | "oauth_connect";
  target: string;
  timestampWib: string;
  status: "Berhasil" | "Gagal";
}

export interface BusinessProfile {
  id: string;
  name: string;
  initials: string;
  category: string;
  city: string;
  operatingHours: string;
  contactPhone: string;
  telegramBotUsername: string;
  spreadsheetTitle: string;
  spreadsheetId: string;
  description?: string;
  openTime?: string;
  closeTime?: string;
  timezone?: string;
  ownerName?: string;
  ownerEmail?: string;
  customBusinessType?: string;
  bookingUnit?: "jam" | "hari" | "sesi";
}

export interface AgentToolConfig {
  name: "check_availability" | "create_booking" | "update_status";
  label: string;
  description: string;
  targetSheets: string[];
  enabled: boolean;
}

export interface AgentConfig {
  id: string;
  name: string;
  tone: "ramah_formal" | "santai_sopan" | "ringkas_langsung";
  greetingMessage: string;
  systemInstructions: string;
  bookingRules: string[];
  fallbackMessage: string;
  tools: AgentToolConfig[];
}

export interface ToolCallTrace {
  id: string;
  toolName: "check_availability" | "create_booking";
  status: "success" | "error";
  durationMs: number;
  arguments: Record<string, string | number>;
  result: Record<string, unknown>;
}

export interface SimulatorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolCalls?: ToolCallTrace[];
}

export interface SimulationScenario {
  id: string;
  title: string;
  description: string;
  customerPrompt: string;
  messages: SimulatorMessage[];
  generatedBooking?: Omit<BookingRecord, "sewa_id">;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  maskedKey: string;
  scope: "webhook_telegram" | "sheets_sync" | "full_access";
  status: "active" | "revoked";
  createdAt: string;
  lastUsedAt: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  type: "info" | "success" | "warning";
  read: boolean;
}

export const INITIAL_BUSINESS_PROFILE: BusinessProfile = {
  id: "ws_rental_ps_nusantara",
  name: "Rental PS Nusantara",
  initials: "RN",
  category: "Rental Konsol PlayStation",
  city: "Bandung, Jawa Barat",
  operatingHours: "10:00 - 23:00 WIB",
  contactPhone: "0812-2408-9910",
  telegramBotUsername: "@RentalPSNusantaraBot",
  spreadsheetTitle: "Rental_PS_Database",
  spreadsheetId: "1NusantaraPS_Sheet_2026_Operasional",
  description: "Penyewaan PS4 Pro dan PS5 VIP dengan TV 55 inci untuk main di tempat maupun paket sewa.",
  openTime: "09:00",
  closeTime: "23:00",
  timezone: "WIB (UTC+7)",
  ownerName: "Budi Santoso",
  ownerEmail: "admin@rentalpsnusantara.id",
};

export const INITIAL_UNITS: PSUnit[] = [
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
];

export const INITIAL_CUSTOMERS: CustomerRecord[] = [
  {
    pelanggan_id: "PLG-001",
    nama: "Raka Pratama",
    nomor_hp: "0812-3409-1120",
    telegram: "@rakapratama",
    terdaftar_sejak: "2026-08-14",
  },
  {
    pelanggan_id: "PLG-002",
    nama: "Dimas Wijaya",
    nomor_hp: "0813-8821-4502",
    telegram: "@dimaswjy",
    terdaftar_sejak: "2026-09-02",
  },
  {
    pelanggan_id: "PLG-003",
    nama: "Sari Wulandari",
    nomor_hp: "0857-2190-7741",
    telegram: "@sariwul",
    terdaftar_sejak: "2026-10-19",
  },
  {
    pelanggan_id: "PLG-004",
    nama: "Bagus Santoso",
    nomor_hp: "0819-4420-8811",
    telegram: "@bagussantoso",
    terdaftar_sejak: "2026-11-05",
  },
  {
    pelanggan_id: "PLG-005",
    nama: "Nadia Kusuma",
    nomor_hp: "0821-7754-3308",
    telegram: "@nadiaksm",
    terdaftar_sejak: "2026-12-01",
  },
];

export const INITIAL_BOOKINGS: BookingRecord[] = [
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
];

export const INITIAL_ACTIVITY_LOGS: ActivityLogItem[] = [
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
];

export interface SheetBuilderPreset {
  resourceSheetName: string;
  customerSheetName: string;
  bookingSheetName: string;
  resourceIdKey: string;
  resourceTypeKey: string;
  resourceTypeLabel: string;
  bookingIdKey: string;
  unitLabel: "jam" | "hari" | "sesi";
}

const DEFAULT_SHEET_BUILDER_PRESET: SheetBuilderPreset = {
  resourceSheetName: "Data_PS",
  customerSheetName: "Pelanggan",
  bookingSheetName: "Penyewaan",
  resourceIdKey: "unit_id",
  resourceTypeKey: "tipe_ps",
  resourceTypeLabel: "Tipe PS",
  bookingIdKey: "sewa_id",
  unitLabel: "jam",
};

export function buildSheetsFromOperationalData(
  units: PSUnit[],
  customers: CustomerRecord[],
  bookings: BookingRecord[],
  preset: SheetBuilderPreset = DEFAULT_SHEET_BUILDER_PRESET
): SheetDefinition[] {
  const durationKey =
    preset.unitLabel === "hari"
      ? "durasi_hari"
      : preset.unitLabel === "sesi"
      ? "jumlah_sesi"
      : "durasi_jam";
  const durationLabel =
    preset.unitLabel === "hari"
      ? "Durasi (Hari)"
      : preset.unitLabel === "sesi"
      ? "Jumlah Sesi"
      : "Durasi (Jam)";

  return [
    {
      name: preset.resourceSheetName,
      displayName: `Daftar ${preset.resourceSheetName}`,
      description: `Master data layanan/unit yang tersedia di tab ${preset.resourceSheetName}.`,
      primaryKey: preset.resourceIdKey,
      columns: [
        {
          key: preset.resourceIdKey,
          label: "ID",
          type: "string",
          isPrimaryKey: true,
          required: true,
          description: `Kode unik di tab ${preset.resourceSheetName}.`,
        },
        {
          key: preset.resourceTypeKey,
          label: preset.resourceTypeLabel,
          type: "enum",
          required: true,
          description: `Kategori atau tipe item pada ${preset.resourceSheetName}.`,
        },
        {
          key: "tarif",
          label: `Tarif per ${preset.unitLabel} (Rp)`,
          type: "currency",
          required: true,
          description: `Harga standar dalam Rupiah per ${preset.unitLabel}.`,
        },
        {
          key: "status",
          label: "Status",
          type: "enum",
          required: true,
          description: "Tersedia, Disewa, atau Perawatan.",
        },
      ],
      rows: units.map((u) => ({
        [preset.resourceIdKey]: u.unit_id,
        [preset.resourceTypeKey]: u.tipe_ps,
        tarif: u.tarif,
        status: u.status,
      })),
    },
    {
      name: preset.customerSheetName,
      displayName: "Data Pelanggan",
      description: "Direktori pelanggan dengan akun Telegram dan nomor HP aktif.",
      primaryKey: "pelanggan_id",
      columns: [
        {
          key: "pelanggan_id",
          label: "ID Pelanggan",
          type: "string",
          isPrimaryKey: true,
          required: true,
          description: "Kode unik pelanggan (contoh: PLG-001).",
        },
        {
          key: "nama",
          label: "Nama Lengkap",
          type: "string",
          required: true,
          description: "Nama pelanggan sesuai identitas verifikasi.",
        },
        {
          key: "nomor_hp",
          label: "Nomor HP",
          type: "phone",
          required: true,
          description: "Nomor HP aktif pelanggan untuk konfirmasi booking.",
        },
        {
          key: "telegram",
          label: "Username Telegram",
          type: "string",
          required: false,
          description: "Handle Telegram pelanggan (diawali @).",
        },
      ],
      rows: customers.map((c) => ({
        pelanggan_id: c.pelanggan_id,
        nama: c.nama,
        nomor_hp: c.nomor_hp,
        telegram: c.telegram,
      })),
    },
    {
      name: preset.bookingSheetName,
      displayName: `Transaksi ${preset.bookingSheetName}`,
      description: `Log jadwal booking yang dibaca dan ditulis langsung oleh bot Telegram ke tab ${preset.bookingSheetName}.`,
      primaryKey: preset.bookingIdKey,
      columns: [
        {
          key: preset.bookingIdKey,
          label: "ID Transaksi",
          type: "string",
          isPrimaryKey: true,
          required: true,
          description: `Nomor transaksi unik pada tab ${preset.bookingSheetName}.`,
        },
        {
          key: "pelanggan_id",
          label: "ID Pelanggan",
          type: "string",
          isForeignKey: true,
          references: {
            sheet: preset.customerSheetName,
            column: "pelanggan_id",
          },
          required: true,
          description: "Relasi ke kolom pelanggan_id pada sheet Pelanggan.",
        },
        {
          key: preset.resourceIdKey,
          label: "ID Resource",
          type: "string",
          isForeignKey: true,
          references: {
            sheet: preset.resourceSheetName,
            column: preset.resourceIdKey,
          },
          required: true,
          description: `Relasi ke kolom ${preset.resourceIdKey} pada sheet ${preset.resourceSheetName}.`,
        },
        {
          key: durationKey,
          label: durationLabel,
          type: "number",
          required: true,
          description: `Jumlah ${preset.unitLabel} yang dipesan.`,
        },
        {
          key: "total_biaya",
          label: "Total Biaya (Rp)",
          type: "currency",
          required: true,
          description: `Total tarif dari tarif x ${durationKey}.`,
        },
        {
          key: "status",
          label: "Status",
          type: "enum",
          required: true,
          description: "Aktif, Selesai, atau Dibatalkan.",
        },
      ],
      rows: bookings.map((b) => ({
        [preset.bookingIdKey]: b.sewa_id,
        pelanggan_id: b.pelanggan_id,
        [preset.resourceIdKey]: b.unit_id,
        [durationKey]: b.durasi_jam,
        total_biaya: b.total_biaya,
        status: b.status,
      })),
    },
  ];
}

export const INITIAL_SHEETS: SheetDefinition[] = buildSheetsFromOperationalData(
  INITIAL_UNITS,
  INITIAL_CUSTOMERS,
  INITIAL_BOOKINGS
);

export const INITIAL_SHEET_RELATIONS: SheetRelation[] = [
  {
    id: "rel_penyewaan_unit",
    fromSheet: "Penyewaan",
    fromColumn: "unit_id",
    toSheet: "Data_PS",
    toColumn: "unit_id",
    cardinality: "many-to-one",
    description: "Memastikan setiap transaksi booking merujuk ke unit konsol yang valid di Data_PS.",
  },
  {
    id: "rel_penyewaan_pelanggan",
    fromSheet: "Penyewaan",
    fromColumn: "pelanggan_id",
    toSheet: "Pelanggan",
    toColumn: "pelanggan_id",
    cardinality: "many-to-one",
    description: "Menghubungkan jadwal penyewaan dengan identitas dan nomor HP di sheet Pelanggan.",
  },
];

export const INITIAL_AGENT_CONFIG: AgentConfig = {
  id: "default",
  name: "Asisten Rental PS Nusantara",
  tone: "santai_sopan",
  greetingMessage:
    "Halo! Selamat datang di Rental PS Nusantara. Mau cek unit PS4 atau PS5 yang tersedia hari ini, atau langsung jadwalkan booking?",
  systemInstructions:
    "Bantu pelanggan memeriksa ketersediaan unit konsol dari sheet Data_PS dan mencatat booking baru ke sheet Penyewaan. Selalu minta nama lengkap, nomor HP aktif, tipe unit, tanggal sewa, jam mulai, dan durasi sebelum memanggil create_booking. Gunakan Bahasa Indonesia yang jelas dan operasional.",
  bookingRules: [
    "Jam operasional booking: 10:00 sampai 23:00 WIB.",
    "Durasi sewa minimum 1 jam dan kelipatan 1 jam.",
    "Unit berstatus Perawatan tidak boleh ditawarkan untuk booking.",
    "Konfirmasi ulang total biaya sebelum menyimpan baris ke sheet Penyewaan.",
  ],
  fallbackMessage:
    "Maaf, permintaan ini perlu dicek langsung oleh admin toko. Silakan hubungi nomor HP admin di 0812-2408-9910.",
  tools: [
    {
      name: "check_availability",
      label: "Cek Ketersediaan Unit",
      description: "Membaca sheet Data_PS dan Penyewaan untuk memeriksa unit kosong pada tanggal dan jam tertentu.",
      targetSheets: ["Data_PS", "Penyewaan"],
      enabled: true,
    },
    {
      name: "create_booking",
      label: "Simpan Booking Baru",
      description: "Mencatat pelanggan baru (jika belum ada) di Pelanggan dan menambahkan baris transaksi ke Penyewaan.",
      targetSheets: ["Pelanggan", "Penyewaan"],
      enabled: true,
    },
    {
      name: "update_status",
      label: "Ubah Status atau Batalkan",
      description: "Memperbarui kolom status_sewa di tab Penyewaan saat pelanggan menjadwal ulang atau membatalkan booking.",
      targetSheets: ["Penyewaan"],
      enabled: true,
    },
  ],
};

export const SIMULATION_SCENARIOS: SimulationScenario[] = [
  {
    id: "scen_check_and_book_ps5",
    title: "Cek & Booking PS5 Malam Ini",
    description: "Pelanggan menanyakan slot PS5 kosong lalu menyelesaikan booking 2 jam via Telegram.",
    customerPrompt:
      "Halo min, PS5 buat besok tanggal 25 Desember jam 19:00 kosong? Mau booking 2 jam atas nama Bagus Santoso, nomor HP 0819-4420-8811.",
    messages: [
      {
        id: "msg_1",
        role: "user",
        content:
          "Halo min, PS5 buat besok tanggal 25 Desember jam 19:00 kosong? Mau booking 2 jam atas nama Bagus Santoso, nomor HP 0819-4420-8811.",
        timestamp: "19:12",
      },
      {
        id: "msg_2",
        role: "assistant",
        content:
          "Unit PS5-02 (PS5 VIP Ruang 2, 2 stik) tersedia untuk tanggal 25 Desember 2026 pukul 19:00 WIB selama 2 jam dengan total biaya Rp30.000. Booking Anda sudah tercatat dengan kode SW-004 atas nama Bagus Santoso (0819-4420-8811).",
        timestamp: "19:12",
        toolCalls: [
          {
            id: "tc_1",
            toolName: "check_availability",
            status: "success",
            durationMs: 310,
            arguments: {
              tipe_ps: "PS5 Digital",
              tanggal_sewa: "2026-12-25",
              jam_mulai: "19:00",
              durasi_jam: 2,
            },
            result: {
              available: true,
              unit_id: "PS5-02",
              tarif: 15000,
              total_biaya: 30000,
            },
          },
          {
            id: "tc_2",
            toolName: "create_booking",
            status: "success",
            durationMs: 440,
            arguments: {
              nama: "Bagus Santoso",
              nomor_hp: "0819-4420-8811",
              unit_id: "PS5-02",
              tanggal_sewa: "2026-12-25",
              jam_mulai: "19:00",
              durasi_jam: 2,
            },
            result: {
              sewa_id: "SW-004",
              pelanggan_id: "PLG-004",
              status: "Aktif",
              sheet_updated: "Penyewaan",
            },
          },
        ],
      },
    ],
    generatedBooking: {
      pelanggan_id: "PLG-004",
      nama_pelanggan: "Bagus Santoso",
      unit_id: "PS5-02",
      tanggal_sewa: "2026-12-25",
      jam_mulai: "19:00",
      durasi_jam: 2,
      total_biaya: 30000,
      status: "Aktif",
    },
  },
  {
    id: "scen_check_ps4_only",
    title: "Tanya Tarif & Slot PS4 Pro",
    description: "Pelanggan hanya mengecek ketersediaan PS4 Pro tanpa langsung membuat booking.",
    customerPrompt: "Min, PS4 Pro buat tanggal 24 Desember jam 20:00 ada yang kosong? Tarif per jamnya berapa?",
    messages: [
      {
        id: "msg_3",
        role: "user",
        content: "Min, PS4 Pro buat tanggal 24 Desember jam 20:00 ada yang kosong? Tarif per jamnya berapa?",
        timestamp: "19:15",
      },
      {
        id: "msg_4",
        role: "assistant",
        content:
          "Tersedia 1 unit PS4 Pro pada tanggal 24 Desember 2026 pukul 20:00 WIB yaitu PS4-04 (Bilik 4) dengan tarif Rp10.000 per jam (sudah termasuk 2 stik). Jika ingin lanjut booking, kirimkan nama lengkap, nomor HP, dan durasi sewa.",
        timestamp: "19:15",
        toolCalls: [
          {
            id: "tc_3",
            toolName: "check_availability",
            status: "success",
            durationMs: 265,
            arguments: {
              tipe_ps: "PS4 Pro",
              tanggal_sewa: "2026-12-24",
              jam_mulai: "20:00",
              durasi_jam: 1,
            },
            result: {
              available: true,
              units: ["PS4-04"],
              tarif: 10000,
            },
          },
        ],
      },
    ],
  },
];

export const INITIAL_API_KEYS: ApiKeyRecord[] = [
  {
    id: "key_01",
    name: "Webhook Telegram Produksi",
    prefix: "biz_live_9f4a",
    maskedKey: "biz_live_9f4a••••••••••••••••7c21",
    scope: "webhook_telegram",
    status: "active",
    createdAt: "2026-12-10",
    lastUsedAt: "2026-12-23 22:14 WIB",
  },
  {
    id: "key_02",
    name: "Sinkronisasi Google Sheets",
    prefix: "biz_live_3d8e",
    maskedKey: "biz_live_3d8e••••••••••••••••1a04",
    scope: "sheets_sync",
    status: "active",
    createdAt: "2026-12-15",
    lastUsedAt: "2026-12-23 21:50 WIB",
  },
  {
    id: "key_03",
    name: "Kunci Uji Lokal (Lama)",
    prefix: "biz_live_0c7b",
    maskedKey: "biz_live_0c7b••••••••••••••••5e90",
    scope: "full_access",
    status: "revoked",
    createdAt: "2026-11-28",
    lastUsedAt: "2026-12-04 14:22 WIB",
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif_1",
    title: "Skema Google Sheets siap ditinjau",
    detail: "3 sheet (Data_PS, Pelanggan, Penyewaan) terdeteksi di Rental_PS_Database.",
    timeLabel: "Baru saja",
    type: "info",
    read: false,
  },
  {
    id: "notif_2",
    title: "Bot masih berstatus Draft",
    detail: "Selesaikan 4 langkah konfigurasi sebelum mempublikasikan bot ke Telegram.",
    timeLabel: "5 menit lalu",
    type: "warning",
    read: false,
  },
];