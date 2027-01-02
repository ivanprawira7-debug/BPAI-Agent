export type SheetsSource = {
  email: string;
  connected: boolean;
  file: { id: string; title: string } | null;
  schemaApproved: boolean;
  agentConfigured: boolean;
  telegramConnected: boolean;
  telegramActive: boolean;
};

export type SpreadsheetPreview = {
  id: string;
  title: string;
  timezone: string;
  locale: string;
  tabs: { gid: number; title: string; headers: string[] }[];
};

export type PickerAccess = { token: string; appId: string; apiKey?: string };

export const sheetErrors: Record<string, string> = {
  cancelled: "Izin dibatalkan. File dan data usaha tetap seperti sebelumnya.",
  expired: "Sesi izin Google berakhir. Coba hubungkan kembali.",
  account: "Pilih akun Google yang sama dengan akun login Anda.",
  permission: "Akses file belum diberikan. Setujui izin untuk file yang Anda pilih.",
  reconnect: "Izin kedaluwarsa atau telah dicabut. Hubungkan kembali akun Google Anda.",
  config: "Konfigurasi akses Google belum lengkap. Periksa konfigurasi server.",
  vault_key: "Kunci enkripsi token Google belum tersedia atau tidak valid. Isi GOOGLE_TOKEN_ENCRYPTION_KEY dengan 32 byte Base64 di .env server, lalu mulai ulang aplikasi.",
  google_credentials: "GOOGLE_CLIENT_ID atau GOOGLE_CLIENT_SECRET belum tersedia di server. Periksa .env lalu mulai ulang aplikasi.",
  picker: "Google Picker tidak dapat dibuka. Cek Google Picker API, nomor proyek, API key browser, dan origin situs di Google Cloud.",
  access: "File tidak dapat dibaca. Periksa akses file, Google Sheets API, dan izin akun ini.",
  invalid: "Pilih satu file Google Sheets yang valid.",
  quota: "Batas permintaan Google tercapai. Tunggu sebentar sebelum mencoba lagi.",
  network: "Google Sheets tidak merespons. Periksa jaringan dan coba lagi.",
  failed: "Koneksi ke Google Sheets gagal. Silakan coba lagi.",
  session: "Sesi berakhir. Silakan masuk kembali.",
};
