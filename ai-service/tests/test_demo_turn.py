"""Integration tests for the local simulator through the authenticated chat route."""
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app


@pytest.fixture
def chat():
    config = Settings(llm_provider="mock", internal_service_key="test-demo-key-for-local-tests")
    app.dependency_overrides[get_settings] = lambda: config
    try:
        with TestClient(app) as client:
            def send(message, bookings, history=None):
                response = client.post("/ai/v1/chat/turn", headers={
                    "X-Internal-Service-Key": config.internal_service_key,
                }, json={
                    "business_id": "demo",
                    "conversation_id": "turn-1",
                    "agent": {
                        "agent_id": "demo", "agent_version": 1,
                        "compiled_system_prompt": "Rental PS",
                        "current_local_datetime_iso": "2026-12-27T11:00:00",
                    },
                    "user_message": message,
                    "history": history or [],
                    "demo": {
                        "prefix": "SW", "label": "jam",
                        "enabled": ["check_availability", "create_booking", "update_status"],
                        "units": [
                            {"unit_id": name, "tipe_ps": name[:3], "tarif": 15000, "status": "Tersedia"}
                            for name in ["PS4-01", "PS5-02"]
                        ],
                        "bookings": bookings,
                    },
                })
                assert response.status_code == 200, response.text
                return response.json()["executed_actions"]
            yield send
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_demo_round_trip(chat):
    question = "Berapa tarif sewa PS5?"
    assert chat(question, [])[0]["tool_name"] == "check_availability"
    action = chat("Booking 2 jam", [], [{"role": "user", "content": question}])[0]
    assert action["tool_name"] == "create_booking"
    assert action["dry_run"]
    booking = dict(action["data"], status="Aktif")
    assert booking["unit_id"] == "PS5-02"
    assert booking["total_biaya"] == 30000
    assert not chat("Booking PS5 2 jam", [booking])
    assert not chat("Batalkan SW-002", [booking])
    assert chat("Batalkan SW-001", [booking])[0]["tool_name"] == "cancel_booking"
    booking["status"] = "Dibatalkan"
    assert chat("Cek PS5", [booking])[0]["data"]["units"] == ["PS5-02"]
    assert not chat("Booking PS5 0 jam", [booking])
