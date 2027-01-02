"""Entry point FastAPI untuk BizAgent AI Service.

Endpoint aktif:
- GET  /health                    : Health check service
- GET  /docs                      : Swagger UI interaktif berisi seluruh kontrak API
- POST /ai/v1/analyze-spreadsheet : [AI-2] Hybrid Database Analyzer
- POST /ai/v1/detect-schema-drift : [AI-2] Schema Drift Detector
- POST /ai/v1/compile-agent       : [AI-3] Prompt Compiler & Dynamic Tool Registry
- POST /ai/v1/chat/turn           : [AI-4] AI Agent Runtime, Guardrails, & Memory
- POST /ai/v1/evaluate            : [AI-5] Automated Evaluation Suite (10 Skenario Wajib)
"""

import logging

from fastapi import Depends, FastAPI, Header, HTTPException, status

logger = logging.getLogger("uvicorn.error")

from app.actions import GoogleSheetsActionEngine, GoogleSheetsClient
from app.agent import AgentRuntime, compile_agent_config
from app.analyzer import SpreadsheetAnalyzer, detect_schema_drift as run_drift_detection
from app.evaluation import AgentEvaluator
from app.contracts import (
    AnalyzeSpreadsheetRequest,
    ChatTurnRequest,
    ChatTurnResponse,
    CompileAgentRequest,
    CompiledAgentResponse,
    EvaluateAgentRequest,
    EvaluateAgentResponse,
    SchemaAnalysisResponse,
    SchemaDriftRequest,
    SchemaDriftResponse,
)
from app.core.config import Settings, get_settings
from app.core.security import verify_internal_service_key
from app.llm import (
    BaseLLMProvider,
    LLMConfigurationError,
    LLMProviderAPIError,
    LLMStructuredOutputError,
    create_llm_provider,
)
from app.demo import DemoSnapshot, simulate


class ServiceTurn(ChatTurnRequest):
    demo: DemoSnapshot | None = None


def get_llm_provider(settings: Settings = Depends(get_settings)) -> BaseLLMProvider:
    """Dependency injection untuk menyediakan LLM provider sesuai konfigurasi aktif."""
    try:
        return create_llm_provider(settings)
    except LLMConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "LLM_CONFIGURATION_ERROR", "message": str(exc)},
        ) from exc


def create_app() -> FastAPI:
    """Factory function untuk membuat instance FastAPI (memudahkan pengujian)."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Stateless Python AI Service untuk BPAI Agent SaaS Platform. "
            "Semua endpoint /ai/v1/* membutuhkan header X-Internal-Service-Key."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
    )

    @application.get("/health", tags=["System"])
    def health_check(cfg: Settings = Depends(get_settings)) -> dict[str, str]:
        """Memeriksa kesiapan service dan konfigurasi provider LLM aktif."""
        return {
            "status": "ok",
            "service": cfg.app_name,
            "version": cfg.app_version,
            "env": cfg.app_env,
            "llm_provider": cfg.llm_provider,
        }

    @application.post(
        "/ai/v1/analyze-spreadsheet",
        response_model=SchemaAnalysisResponse,
        tags=["Database Analyzer"],
        dependencies=[Depends(verify_internal_service_key)],
    )
    async def analyze_spreadsheet(
        payload: AnalyzeSpreadsheetRequest,
        llm_provider: BaseLLMProvider = Depends(get_llm_provider),
    ) -> SchemaAnalysisResponse:
        """[AI-2] Menganalisis metadata & sampel Google Sheets menjadi draft schema mapping."""
        analyzer = SpreadsheetAnalyzer(llm_provider=llm_provider)
        try:
            return await analyzer.analyze(payload)
        except LLMProviderAPIError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "LLM_UPSTREAM_ERROR",
                    "message": str(exc),
                    "upstream_status": exc.status_code,
                },
            ) from exc
        except LLMStructuredOutputError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "LLM_INVALID_SCHEMA_OUTPUT",
                    "message": str(exc),
                },
            ) from exc

    @application.post(
        "/ai/v1/detect-schema-drift",
        response_model=SchemaDriftResponse,
        tags=["Database Analyzer"],
        dependencies=[Depends(verify_internal_service_key)],
    )
    async def detect_schema_drift(payload: SchemaDriftRequest) -> SchemaDriftResponse:
        """[AI-2] Mendeteksi perubahan struktur kolom/tab terhadap approved schema."""
        return run_drift_detection(payload)

    @application.post(
        "/ai/v1/compile-agent",
        response_model=CompiledAgentResponse,
        tags=["Agent Engine"],
        dependencies=[Depends(verify_internal_service_key)],
    )
    async def compile_agent(payload: CompileAgentRequest) -> CompiledAgentResponse:
        """[AI-3] Mengompilasi Business Profile, Rules, dan Approved Schema menjadi konfigurasi agent."""
        return compile_agent_config(payload)

    @application.post(
        "/ai/v1/chat/turn",
        response_model=ChatTurnResponse,
        tags=["Agent Runtime"],
        dependencies=[Depends(verify_internal_service_key)],
    )
    async def chat_turn(
        payload: ServiceTurn,
        llm_provider: BaseLLMProvider = Depends(get_llm_provider),
        x_google_access_token: str | None = Header(
            default=None,
            alias="X-Google-Access-Token",
            description=(
                "Opsional: Google OAuth access token sementara (wajib jika `sheets_context` dikirim) "
                "agar Python AI Service langsung membaca/menulis ke Google Sheets."
            ),
        ),
    ) -> ChatTurnResponse:
        """[AI-4] Memproses percakapan (mode Auto-Execute Google Sheets atau Tool-Call Handoff)."""
        if payload.demo is not None:
            if payload.sheets_context is not None or get_settings().llm_provider != "mock":
                raise HTTPException(status_code=400, detail="Demo membutuhkan mock tanpa Sheets.")
            return simulate(payload, payload.demo)

        action_engine: GoogleSheetsActionEngine | None = None
        if payload.sheets_context is not None:
            if not x_google_access_token or not x_google_access_token.strip():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "MISSING_GOOGLE_ACCESS_TOKEN",
                        "message": (
                            "Header X-Google-Access-Token wajib disertakan ketika "
                            "`sheets_context` dikirim untuk eksekusi langsung ke Google Sheets."
                        ),
                    },
                )
            sheets_client = GoogleSheetsClient(access_token=x_google_access_token)
            action_engine = GoogleSheetsActionEngine(
                business_id=payload.business_id,
                spreadsheet_id=payload.sheets_context.spreadsheet_id,
                tools=payload.agent.tools,
                sheets_client=sheets_client,
                dry_run=payload.sheets_context.dry_run,
                default_booking_status=payload.sheets_context.default_booking_status,
                idempotency_key=payload.sheets_context.idempotency_key,
                current_local_datetime_iso=payload.agent.current_local_datetime_iso,
                caller_role=payload.caller_role,
                schema_overview=payload.agent.schema_overview,
                defer_write_tools=payload.sheets_context.defer_write_tools,
            )

        runtime = AgentRuntime(llm_provider=llm_provider)
        try:
            return await runtime.process_turn(payload, action_engine=action_engine)
        except LLMProviderAPIError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "LLM_UPSTREAM_ERROR",
                    "message": str(exc),
                    "upstream_status": exc.status_code,
                },
            ) from exc
        except LLMStructuredOutputError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "LLM_INVALID_TOOL_ARGUMENTS",
                    "message": str(exc),
                },
            ) from exc

    @application.post(
        "/ai/v1/evaluate",
        response_model=EvaluateAgentResponse,
        tags=["Evaluation"],
        dependencies=[Depends(verify_internal_service_key)],
    )
    async def evaluate_agent(
        payload: EvaluateAgentRequest,
        llm_provider: BaseLLMProvider = Depends(get_llm_provider),
    ) -> EvaluateAgentResponse:
        """[AI-5] Menjalankan automated evaluation suite (10 skenario wajib) sebelum publish."""
        evaluator = AgentEvaluator(llm_provider=llm_provider)
        try:
            return await evaluator.evaluate(payload)
        except LLMProviderAPIError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "LLM_UPSTREAM_ERROR",
                    "message": str(exc),
                    "upstream_status": exc.status_code,
                },
            ) from exc

    return application


app = create_app()
