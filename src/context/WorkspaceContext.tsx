"use client";

import type { SheetsSource } from "@/lib/sheets";
import React, { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { getCategoryPreset, type BookingUnitType, type CategoryPreset } from "@/lib/category-presets";
import {
  buildSheetsFromOperationalData,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_AGENT_CONFIG,
  INITIAL_API_KEYS,
  INITIAL_BOOKINGS,
  INITIAL_BUSINESS_PROFILE,
  INITIAL_CUSTOMERS,
  INITIAL_NOTIFICATIONS,
  INITIAL_SHEET_RELATIONS,
  INITIAL_UNITS,
  type ActivityLogItem,
  type AgentConfig,
  type ApiKeyRecord,
  type BookingRecord,
  type BusinessProfile,
  type CustomerRecord,
  type NotificationItem,
  type PSUnit,
  type SheetDefinition,
  type SheetRelation,
} from "@/lib/mock-data";


export interface WorkspaceProgressState {
  isGoogleConnected: boolean;
  isSheetsConnected: boolean;
  isSchemaApproved: boolean;
  isAgentConfigured: boolean;
  isTelegramConnected: boolean;
  isBotPublished: boolean;
}

export interface SimulatedBookingInput {
  nama_pelanggan: string;
  nomor_hp?: string;
  telegram?: string;
  unit_id: string;
  tanggal_sewa: string;
  jam_mulai: string;
  durasi_jam: number;
  total_biaya?: number;
}

interface PersistedWorkspaceState extends WorkspaceProgressState {
  explicitDemo?: boolean;
  businessProfile: BusinessProfile;
  units: PSUnit[];
  customers: CustomerRecord[];
  bookings: BookingRecord[];
  activityLogs: ActivityLogItem[];
  lastSyncedAt: string;
  relations: SheetRelation[];
  agentConfig: AgentConfig;
  apiKeys: ApiKeyRecord[];
  notifications: NotificationItem[];
}

interface WorkspaceContextValue extends PersistedWorkspaceState {
  isHydrated: boolean;
  activePreset: CategoryPreset;
  sheets: SheetDefinition[];
  completedStepsCount: number;
  isReadyToPublish: boolean;
  unreadNotificationsCount: number;
  availableUnitsCount: number;
  totalUnitsCount: number;
  activeBookingsCount: number;
  totalCustomersCount: number;
  sheetsSource: SheetsSource;
  setSchemaApproved: (approved: boolean) => void;
  setAgentConfigured: (configured: boolean) => void;
  setTelegramConnected: (connected: boolean) => void;
  publishBot: () => void;
  unpublishBot: () => void;
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => void;
  applyCategoryPreset: (category: string, options?: { businessName?: string; customBusinessType?: string; bookingUnit?: BookingUnitType; resetProgress?: boolean }) => void;
  updateAgentConfig: (config: AgentConfig) => void;
  addSimulatedBooking: (input: SimulatedBookingInput) => BookingRecord;
  cancelBooking: (sewaId: string) => boolean;
  disconnectIntegrations: () => void;
  appendActivityLog: (log: Omit<ActivityLogItem, "id" | "timestampWib">) => void;
  addApiKey: (record: ApiKeyRecord) => void;
  revokeApiKey: (id: string) => void;
  markAllNotificationsRead: () => void;
  loadConnectedDemo: () => void;
  resetDemo: () => void;
}

function formatCurrentWib(): string {
  const now = new Date();
  const time = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${time.replace(".", ":")} WIB`;
}

function withPreset(
  base: PersistedWorkspaceState,
  preset: CategoryPreset,
  nextName: string,
  category: string,
  options?: { customBusinessType?: string; bookingUnit?: BookingUnitType }
): PersistedWorkspaceState {
  return {
    ...base,
    businessProfile: {
      ...base.businessProfile,
      name: nextName,
      category,
      customBusinessType: options?.customBusinessType ?? base.businessProfile.customBusinessType,
      bookingUnit: options?.bookingUnit ?? preset.unitLabel,
      spreadsheetTitle: preset.spreadsheetTitle,
    },
    units: preset.defaultUnits.map((u) => ({ ...u })),
    bookings: preset.defaultBookings.map((b) => ({ ...b })),
    activityLogs: preset.defaultLogs.map((l) => ({ ...l })),
    relations: preset.defaultRelations.map((r) => ({ ...r })),
    agentConfig: {
      ...base.agentConfig,
      name: `Asisten ${nextName}`,
      systemInstructions: preset.defaultAgentInstructions,
      tools: [
        {
          name: "check_availability",
          label: "Cek Ketersediaan",
          description: `Membaca tab ${preset.resourceSheetName} dan ${preset.bookingSheetName}.`,
          targetSheets: [preset.resourceSheetName, preset.bookingSheetName],
          enabled: true,
        },
        {
          name: "create_booking",
          label: "Simpan Booking Baru",
          description: `Mencatat pelanggan dan baris transaksi baru ke tab ${preset.bookingSheetName}.`,
          targetSheets: [preset.customerSheetName, preset.bookingSheetName],
          enabled: true,
        },
        {
          name: "update_status",
          label: "Ubah Status atau Batalkan",
          description: `Memperbarui status transaksi pada tab ${preset.bookingSheetName}.`,
          targetSheets: [preset.bookingSheetName],
          enabled: true,
        },
      ],
    },
  };
}

type OwnerProfile = Pick<BusinessProfile, "id" | "name" | "category" | "bookingUnit" | "ownerName" | "ownerEmail"> & Partial<BusinessProfile>;

function createWorkspaceStore(profile: OwnerProfile) {
  const STORAGE_KEY = "bpai_agent_workspace_state_v3:" + profile.id;
  function createInitialState(): PersistedWorkspaceState {
    const { category, customBusinessType, bookingUnit, name } = profile;
    const preset = getCategoryPreset(category, customBusinessType, bookingUnit);
    const base: PersistedWorkspaceState = {
      isGoogleConnected: false,
      isSheetsConnected: false,
      isSchemaApproved: false,
      isAgentConfigured: false,
      isTelegramConnected: false,
      isBotPublished: false,
      businessProfile: { ...INITIAL_BUSINESS_PROFILE },
      units: INITIAL_UNITS.map((u) => ({ ...u })),
      customers: INITIAL_CUSTOMERS.map((c) => ({ ...c })),
      bookings: INITIAL_BOOKINGS.map((b) => ({ ...b })),
      activityLogs: INITIAL_ACTIVITY_LOGS.map((l) => ({ ...l })),
      lastSyncedAt: "Baru saja",
      relations: INITIAL_SHEET_RELATIONS.map((rel) => ({ ...rel })),
      agentConfig: {
        ...INITIAL_AGENT_CONFIG,
        bookingRules: [...INITIAL_AGENT_CONFIG.bookingRules],
        tools: INITIAL_AGENT_CONFIG.tools.map((tool) => ({ ...tool })),
      },
      apiKeys: INITIAL_API_KEYS.map((key) => ({ ...key })),
      notifications: INITIAL_NOTIFICATIONS.map((item) => ({ ...item })),
    };
    const data = withPreset(base, preset, name, category, { customBusinessType, bookingUnit });
    return { ...data, businessProfile: {
      ...data.businessProfile, ...profile,
      operatingHours: "09:00 - 23:00 " + profile.timezone?.split(" ")[0],
      initials: name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase(),
    } };
  }

  const SERVER_SNAPSHOT: PersistedWorkspaceState = createInitialState();
  let clientSnapshot: PersistedWorkspaceState | null = null;
  const listeners = new Set<() => void>();

  function emitChange() {
    listeners.forEach((listener) => listener());
  }

  function hydrateClientSnapshot(): PersistedWorkspaceState {
    if (clientSnapshot) return clientSnapshot;
    const fallback = SERVER_SNAPSHOT;
    if (typeof window === "undefined") {
      return fallback;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const hours = window.localStorage.getItem("bpai_hours_" + profile.id);
      if (!raw && hours) {
        const { openTime, closeTime } = JSON.parse(hours);
        clientSnapshot = { ...fallback, businessProfile: {
          ...fallback.businessProfile, openTime, closeTime,
          operatingHours: openTime + " - " + closeTime + " " + profile.timezone?.split(" ")[0],
        } };
        return clientSnapshot;
      }
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
        clientSnapshot = {
          ...fallback,
          ...parsed,
          // Hanya demo eksplisit boleh memulihkan status simulasi lama.
          isGoogleConnected: parsed.explicitDemo === true,
          isSheetsConnected: parsed.explicitDemo === true,
          isSchemaApproved: parsed.explicitDemo === true && parsed.isSchemaApproved === true,
          isBotPublished: parsed.explicitDemo === true && parsed.isBotPublished === true,
          businessProfile: parsed.businessProfile
            ? { ...fallback.businessProfile, ...parsed.businessProfile, ...profile }
            : fallback.businessProfile,
          units: Array.isArray(parsed.units) && parsed.units.length > 0 ? parsed.units : fallback.units,
          customers:
            Array.isArray(parsed.customers) && parsed.customers.length > 0
              ? parsed.customers
              : fallback.customers,
          bookings:
            Array.isArray(parsed.bookings) && parsed.bookings.length > 0
              ? parsed.bookings
              : fallback.bookings,
          activityLogs:
            Array.isArray(parsed.activityLogs) && parsed.activityLogs.length > 0
              ? parsed.activityLogs
              : fallback.activityLogs,
          lastSyncedAt:
            typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : fallback.lastSyncedAt,
          relations: Array.isArray(parsed.relations) ? parsed.relations : fallback.relations,
          agentConfig: parsed.agentConfig
            ? { ...fallback.agentConfig, ...parsed.agentConfig }
            : fallback.agentConfig,
          apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : fallback.apiKeys,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : fallback.notifications,
        };
        return clientSnapshot;
      }
    } catch {
      // Abaikan jika penyimpanan lokal tidak dapat dibaca
    }
    clientSnapshot = fallback;
    return clientSnapshot;
  }

  function setWorkspaceState(
    updater: (prev: PersistedWorkspaceState) => PersistedWorkspaceState
  ) {
    const prev = hydrateClientSnapshot();
    const next = updater(prev);
    clientSnapshot = next;
    if (typeof window !== "undefined") {
      try {
        const safeProfile = { ...next.businessProfile };
        delete safeProfile.ownerEmail;
        delete safeProfile.ownerName;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, businessProfile: safeProfile }));
      } catch {
        // Abaikan jika kuota localStorage penuh
      }
    }
    emitChange();
  }

  function subscribeWorkspace(listener: () => void) {
    listeners.add(listener);
    if (typeof window === "undefined") {
      return () => {
        listeners.delete(listener);
      };
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        clientSnapshot = null;
        emitChange();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  function getClientSnapshot(): PersistedWorkspaceState {
    return hydrateClientSnapshot();
  }

  function getServerSnapshot(): PersistedWorkspaceState {
    return SERVER_SNAPSHOT;
  }
  function reset() {
    setWorkspaceState(() => createInitialState());
  }
  return { subscribeWorkspace, getClientSnapshot, getServerSnapshot, setWorkspaceState, createInitialState, reset };
}

function subscribeHydration() {
  return () => {};
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children, profile, sheetsSource }: {
  children: React.ReactNode; profile: OwnerProfile; sheetsSource: SheetsSource
}) {
  const store = useMemo(() => createWorkspaceStore(profile), [profile]);
  const { subscribeWorkspace, getClientSnapshot, getServerSnapshot } = store;
  const demo = useSyncExternalStore(
    subscribeWorkspace,
    getClientSnapshot,
    getServerSnapshot
  );
  const state = useMemo(() => {
    if (!sheetsSource.connected && demo.explicitDemo) return demo;
    return {
      ...demo,
      isGoogleConnected: sheetsSource.connected, isSheetsConnected: !!sheetsSource.file,
      isSchemaApproved: sheetsSource.schemaApproved, isAgentConfigured: sheetsSource.agentConfigured,
      isTelegramConnected: sheetsSource.telegramConnected,
      isBotPublished: sheetsSource.telegramActive,
      businessProfile: {
        ...demo.businessProfile,
        spreadsheetTitle: sheetsSource.file?.title ?? "",
        spreadsheetId: sheetsSource.file?.id ?? "",
      },
    };
  }, [demo, sheetsSource]);
  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );

  const activePreset = useMemo(
    () => getCategoryPreset(state.businessProfile.category, state.businessProfile.customBusinessType, state.businessProfile.bookingUnit),
    [state.businessProfile.category, state.businessProfile.customBusinessType, state.businessProfile.bookingUnit]
  );

  const sheets = useMemo(
    () => buildSheetsFromOperationalData(state.units, state.customers, state.bookings, activePreset),
    [state.units, state.customers, state.bookings, activePreset]
  );

  const completedStepsCount = useMemo(() => {
    let count = 0;
    if (state.isSheetsConnected) count += 1;
    if (state.isSchemaApproved) count += 1;
    if (state.isAgentConfigured) count += 1;
    if (state.isBotPublished) count += 1;
    return count;
  }, [
    state.isSheetsConnected,
    state.isSchemaApproved,
    state.isAgentConfigured,
    state.isBotPublished,
  ]);

  const isReadyToPublish = completedStepsCount === 3 && state.isTelegramConnected && !state.isBotPublished;

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((item) => !item.read).length,
    [state.notifications]
  );

  const availableUnitsCount = useMemo(
    () => state.units.filter((u) => u.status === "Tersedia").length,
    [state.units]
  );

  const totalUnitsCount = state.units.length;

  const activeBookingsCount = useMemo(
    () => state.bookings.filter((b) => b.status === "Aktif").length,
    [state.bookings]
  );

  const totalCustomersCount = state.customers.length;

  const setSchemaApproved = useCallback((approved: boolean) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      isSchemaApproved: approved,
      isBotPublished: approved ? prev.isBotPublished : false,
      lastSyncedAt: approved ? "Baru saja" : prev.lastSyncedAt,
    }));
  }, [store]);

  const setAgentConfigured = useCallback((configured: boolean) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      isAgentConfigured: configured,
      isBotPublished: configured ? prev.isBotPublished : false,
    }));
  }, [store]);

  const setTelegramConnected = useCallback((connected: boolean) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      isTelegramConnected: connected,
      isBotPublished: connected ? prev.isBotPublished : false,
    }));
  }, [store]);

  const publishBot = useCallback(() => {
    store.setWorkspaceState((prev) => {
      const ready =
        !sheetsSource.connected && prev.isSheetsConnected &&
        prev.isSchemaApproved &&
        prev.isAgentConfigured &&
        prev.isTelegramConnected;
      if (!ready) return prev;

      const publishNotification: NotificationItem = {
        id: `notif_pub_${Date.now()}`,
        title: "Bot Telegram aktif",
        detail: `${prev.businessProfile.telegramBotUsername} kini melayani booking otomatis ke Google Sheets.`,
        timeLabel: "Baru saja",
        type: "success",
        read: false,
      };

      return {
        ...prev,
        isBotPublished: true,
        lastSyncedAt: "Baru saja",
        notifications: [publishNotification, ...prev.notifications],
      };
    });
  }, [store, sheetsSource.connected]);

  const unpublishBot = useCallback(() => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      isBotPublished: false,
    }));
  }, [store]);

  const applyCategoryPreset = useCallback(
    (
      category: string,
      options?: {
        businessName?: string;
        customBusinessType?: string;
        bookingUnit?: BookingUnitType;
        resetProgress?: boolean;
      }
    ) => {
      const preset = getCategoryPreset(
        category,
        options?.customBusinessType,
        options?.bookingUnit
      );
      store.setWorkspaceState((prev) => {
        const nextName = options?.businessName?.trim() || prev.businessProfile.name;
        const base = options?.resetProgress ? store.createInitialState() : prev;
        return withPreset(base, preset, nextName, category, options);
      });
    },
    [store]
  );

  const updateBusinessProfile = useCallback((patch: Partial<BusinessProfile>) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      businessProfile: {
        ...prev.businessProfile,
        ...patch,
      },
    }));
  }, [store]);

  const updateAgentConfig = useCallback((config: AgentConfig) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      agentConfig: config,
      isAgentConfigured: true,
    }));
  }, [store]);

  const appendActivityLog = useCallback(
    (log: Omit<ActivityLogItem, "id" | "timestampWib">) => {
      const timestampWib = formatCurrentWib();
      store.setWorkspaceState((prev) => ({
        ...prev,
        lastSyncedAt: timestampWib,
        activityLogs: [
          {
            id: `log_${Date.now()}`,
            timestampWib,
            ...log,
          },
          ...prev.activityLogs,
        ],
      }));
    },
    [store]
  );

  const addSimulatedBooking = useCallback(
    (input: SimulatedBookingInput): BookingRecord => {
      const current = store.getClientSnapshot();
      const nextNum = current.bookings.length + 1;
      const preset = getCategoryPreset(current.businessProfile.category, current.businessProfile.customBusinessType, current.businessProfile.bookingUnit);
      const sewaId = `${preset.bookingPrefix}-${String(nextNum).padStart(3, "0")}`;
      const matchedUnit = current.units.find((u) => u.unit_id === input.unit_id);
      if (!matchedUnit || matchedUnit.status !== "Tersedia" ||
          current.bookings.some(b => b.unit_id === input.unit_id && b.status === "Aktif")) {
        throw new Error("Unit sudah terpakai. Cek ketersediaan lagi.");
      }
      const tarif = matchedUnit.tarif;
      const totalBiaya = input.total_biaya ?? tarif * input.durasi_jam;

      const existingCustomer = current.customers.find(
        (c) => c.nama.toLowerCase() === input.nama_pelanggan.trim().toLowerCase()
      );
      const pelangganId =
        existingCustomer?.pelanggan_id ??
        `PLG-${String(current.customers.length + 1).padStart(3, "0")}`;

      const newBooking: BookingRecord = {
        sewa_id: sewaId,
        pelanggan_id: pelangganId,
        nama_pelanggan: input.nama_pelanggan.trim(),
        unit_id: input.unit_id,
        tanggal_sewa: input.tanggal_sewa,
        jam_mulai: input.jam_mulai,
        durasi_jam: input.durasi_jam,
        total_biaya: totalBiaya,
        status: "Aktif",
      };

      const timestampWib = formatCurrentWib();

      store.setWorkspaceState((prev) => {
        const nextCustomers = existingCustomer
          ? prev.customers
          : [
              {
                pelanggan_id: pelangganId,
                nama: input.nama_pelanggan.trim(),
                nomor_hp: input.nomor_hp || "0812-0000-0000",
                telegram:
                  input.telegram ||
                  `@${input.nama_pelanggan.toLowerCase().replace(/\s+/g, "")}`,
                terdaftar_sejak: input.tanggal_sewa,
              },
              ...prev.customers,
            ];

        const nextUnits = prev.units.map((u) =>
          u.unit_id === input.unit_id ? { ...u, status: "Disewa" as const } : u
        );

        const newLog: ActivityLogItem = {
          id: `log_${Date.now()}`,
          action: "create_booking",
          target: `${preset.bookingSheetName} (${sewaId})`,
          timestampWib,
          status: "Berhasil",
        };

        const bookingNotif: NotificationItem = {
          id: `notif_sim_${Date.now()}`,
          title: `Booking baru ${sewaId} tercatat`,
          detail: `${newBooking.nama_pelanggan} menyewa ${newBooking.unit_id} selama ${newBooking.durasi_jam} jam.`,
          timeLabel: "Baru saja",
          type: "success",
          read: false,
        };

        return {
          ...prev,
          units: nextUnits,
          customers: nextCustomers,
          bookings: [newBooking, ...prev.bookings],
          activityLogs: [newLog, ...prev.activityLogs],
          lastSyncedAt: timestampWib,
          notifications: [bookingNotif, ...prev.notifications],
        };
      });

      return newBooking;
    },
    [store]
  );

  const cancelBooking = useCallback((sewaId: string): boolean => {
    const current = store.getClientSnapshot();
    const target = current.bookings.find(
      (b) => b.sewa_id.toUpperCase() === sewaId.trim().toUpperCase()
    );
    if (!target || target.status !== "Aktif") return false;

    const timestampWib = formatCurrentWib();
    store.setWorkspaceState((prev) => {
      const nextBookings = prev.bookings.map((b) =>
        b.sewa_id === target.sewa_id ? { ...b, status: "Dibatalkan" as const } : b
      );
      const stillBooked = nextBookings.some(b => b.unit_id === target.unit_id && b.status === "Aktif");
      const nextUnits = prev.units.map((u) =>
        u.unit_id === target.unit_id && !stillBooked && u.status !== "Perawatan" ? { ...u, status: "Tersedia" as const } : u
      );
      const cancelLog: ActivityLogItem = {
        id: `log_cancel_${Date.now()}`,
        action: "cancel_booking",
        target: `${getCategoryPreset(prev.businessProfile.category, prev.businessProfile.customBusinessType, prev.businessProfile.bookingUnit).bookingSheetName} (${target.sewa_id})`,
        timestampWib,
        status: "Berhasil",
      };
      return {
        ...prev,
        bookings: nextBookings,
        units: nextUnits,
        activityLogs: [cancelLog, ...prev.activityLogs],
        lastSyncedAt: timestampWib,
      };
    });
    return true;
  }, [store]);

  const disconnectIntegrations = useCallback(() => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      explicitDemo: false,
      isGoogleConnected: false,
      isSheetsConnected: false,
      isSchemaApproved: false,
      isTelegramConnected: false,
      isBotPublished: false,
    }));
  }, [store]);

  const addApiKey = useCallback((record: ApiKeyRecord) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      apiKeys: [record, ...prev.apiKeys],
    }));
  }, [store]);

  const revokeApiKey = useCallback((id: string) => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((item) =>
        item.id === id ? { ...item, status: "revoked" } : item
      ),
    }));
  }, [store]);

  const markAllNotificationsRead = useCallback(() => {
    store.setWorkspaceState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((item) => ({ ...item, read: true })),
    }));
  }, [store]);

  const loadConnectedDemo = useCallback(() => {
    store.setWorkspaceState(() => {
      const fresh = store.createInitialState();
      return {
        ...fresh,
        explicitDemo: true,
        isGoogleConnected: true,
        isSheetsConnected: true,
        isSchemaApproved: true,
        isAgentConfigured: true,
        isTelegramConnected: true,
        isBotPublished: true,
        lastSyncedAt: "Baru saja",
        notifications: [
          {
            id: `notif_demo_${Date.now()}`,
            title: "Data demo Rental PS Nusantara aktif",
            detail: "Semua 4 langkah terhubung dan bot Telegram siap diuji di Simulasi Chat.",
            timeLabel: "Baru saja",
            type: "success",
            read: false,
          },
        ],
      };
    });
  }, [store]);

  const resetDemo = useCallback(() => store.reset(), [store]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      isHydrated,
      activePreset,
      sheets,
      completedStepsCount,
      isReadyToPublish,
      unreadNotificationsCount,
      availableUnitsCount,
      totalUnitsCount,
      activeBookingsCount,
      totalCustomersCount,
      sheetsSource,
      setSchemaApproved,
      setAgentConfigured,
      setTelegramConnected,
      publishBot,
      unpublishBot,
      updateBusinessProfile,
      applyCategoryPreset,
      updateAgentConfig,
      addSimulatedBooking,
      cancelBooking,
      disconnectIntegrations,
      appendActivityLog,
      addApiKey,
      revokeApiKey,
      markAllNotificationsRead,
      loadConnectedDemo,
      resetDemo,
    }),
    [
      state,
      isHydrated,
      activePreset,
      sheets,
      completedStepsCount,
      isReadyToPublish,
      unreadNotificationsCount,
      availableUnitsCount,
      totalUnitsCount,
      activeBookingsCount,
      totalCustomersCount,
      sheetsSource,
      setSchemaApproved,
      setAgentConfigured,
      setTelegramConnected,
      publishBot,
      unpublishBot,
      updateBusinessProfile,
      applyCategoryPreset,
      updateAgentConfig,
      addSimulatedBooking,
      cancelBooking,
      disconnectIntegrations,
      appendActivityLog,
      addApiKey,
      revokeApiKey,
      markAllNotificationsRead,
      loadConnectedDemo,
      resetDemo,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace harus digunakan di dalam WorkspaceProvider.");
  }
  return ctx;
}
