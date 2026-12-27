import {
  INITIAL_AGENT_CONFIG,
  INITIAL_API_KEYS,
  INITIAL_BUSINESS_PROFILE,
  INITIAL_SHEET_RELATIONS,
  INITIAL_SHEETS,
  type AgentConfig,
  type ApiKeyRecord,
  type BusinessProfile,
  type SheetDefinition,
  type SheetRelation,
} from "./mock-data";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    const message = await response.text().catch(() => "Terjadi kesalahan pada server.");
    throw new Error(message || `Permintaan gagal dengan status ${response.status}`);
  }

  return (await response.json()) as T;
}

export interface WorkspaceOverviewResponse {
  profile: BusinessProfile;
  sheets: SheetDefinition[];
  relations: SheetRelation[];
  agent: AgentConfig;
}

export async function fetchWorkspaceOverview(): Promise<WorkspaceOverviewResponse> {
  if (USE_MOCK) {
    return {
      profile: INITIAL_BUSINESS_PROFILE,
      sheets: INITIAL_SHEETS,
      relations: INITIAL_SHEET_RELATIONS,
      agent: INITIAL_AGENT_CONFIG,
    };
  }
  return requestJson<WorkspaceOverviewResponse>("/workspace/overview");
}

export async function fetchSheetsSchema(): Promise<{
  sheets: SheetDefinition[];
  relations: SheetRelation[];
}> {
  if (USE_MOCK) {
    return {
      sheets: INITIAL_SHEETS,
      relations: INITIAL_SHEET_RELATIONS,
    };
  }
  return requestJson("/sheets/schema");
}

export async function approveSheetsSchema(
  relations: SheetRelation[]
): Promise<{ approved: boolean; relations: SheetRelation[] }> {
  if (USE_MOCK) {
    return { approved: true, relations };
  }
  return requestJson("/sheets/schema/approve", {
    method: "POST",
    body: JSON.stringify({ relations }),
  });
}

export async function saveAgentConfig(config: AgentConfig): Promise<AgentConfig> {
  if (USE_MOCK) {
    return config;
  }
  return requestJson<AgentConfig>(`/agents/${config.id}`, {
    method: "PUT",
    body: JSON.stringify(config),
  });
}

interface DemoTurn {
  reply: string;
  action?:
    | { tool_name: "check_availability"; data: { units: string[] } }
    | { tool_name: "create_booking"; data: import("@/context/WorkspaceContext").SimulatedBookingInput & { sewa_id: string } }
    | { tool_name: "cancel_booking"; data: { sewa_id: string; unit_id: string } };
}

export async function sendSimulatorPrompt(payload: Record<string, unknown>): Promise<DemoTurn> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Permintaan demo gagal.");
  return result;
}

export async function fetchApiKeys(): Promise<ApiKeyRecord[]> {
  if (USE_MOCK) {
    return INITIAL_API_KEYS;
  }
  return requestJson<ApiKeyRecord[]>("/settings/api-keys");
}

export async function generateApiKey(
  name: string,
  scope: ApiKeyRecord["scope"]
): Promise<{ record: ApiKeyRecord; plainKey: string }> {
  if (USE_MOCK) {
    const randomPart = Math.random().toString(16).slice(2, 6);
    const tailPart = Math.random().toString(16).slice(2, 6);
    const plainKey = `biz_live_${randomPart}${Math.random().toString(16).slice(2, 14)}${tailPart}`;
    const record: ApiKeyRecord = {
      id: `key_${Date.now()}`,
      name,
      prefix: `biz_live_${randomPart}`,
      maskedKey: `biz_live_${randomPart}••••••••••••••••${tailPart}`,
      scope,
      status: "active",
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsedAt: null,
    };
    return { record, plainKey };
  }

  return requestJson("/settings/api-keys", {
    method: "POST",
    body: JSON.stringify({ name, scope }),
  });
}

export async function publishTelegramBot(): Promise<{ published: boolean }> {
  if (USE_MOCK) {
    return { published: true };
  }
  return requestJson("/integrations/telegram/publish", { method: "POST" });
}

export function isUsingMockApi(): boolean {
  return USE_MOCK;
}
