"""Backend API tests for Telegram AI Trading Community admin panel."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://telegram-ai-crew.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@tradebot.com"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="session")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth_token(api_client):
    r = api_client.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"Login failed: {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="session")
def auth_client(api_client, auth_token):
    api_client.headers.update({"Authorization": f"Bearer {auth_token}"})
    return api_client


# ---------- AUTH ----------
class TestAuth:
    def test_login_success(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == ADMIN_EMAIL
        assert data["role"] == "admin"
        assert isinstance(data["token"], str) and len(data["token"]) > 20

    def test_login_invalid(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me_no_token(self, api_client):
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401

    def test_me_with_token(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL


# ---------- AGENTS ----------
class TestAgents:
    def test_get_agents_requires_auth(self):
        r = requests.get(f"{BASE_URL}/api/agents")
        assert r.status_code == 401

    def test_get_agents(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/agents")
        assert r.status_code == 200
        agents = r.json()
        assert isinstance(agents, list)
        assert len(agents) == 18, f"Expected 18 agents, got {len(agents)}"
        a = agents[0]
        assert "name" in a and "mood" in a and "is_active" in a

    def test_update_agent(self, auth_client):
        agents = auth_client.get(f"{BASE_URL}/api/agents").json()
        agent_id = agents[0]["_id"]
        original_mood = agents[0].get("mood", "neutral")
        new_mood = "bullish" if original_mood != "bullish" else "bearish"
        r = auth_client.put(f"{BASE_URL}/api/agents/{agent_id}", json={"mood": new_mood})
        assert r.status_code == 200
        assert r.json()["mood"] == new_mood
        # Verify persistence
        r2 = auth_client.get(f"{BASE_URL}/api/agents/{agent_id}")
        assert r2.status_code == 200
        assert r2.json()["mood"] == new_mood
        # restore
        auth_client.put(f"{BASE_URL}/api/agents/{agent_id}", json={"mood": original_mood})

    def test_toggle_agent(self, auth_client):
        agents = auth_client.get(f"{BASE_URL}/api/agents").json()
        agent_id = agents[0]["_id"]
        original = agents[0]["is_active"]
        r = auth_client.post(f"{BASE_URL}/api/agents/{agent_id}/toggle")
        assert r.status_code == 200
        assert r.json()["is_active"] != original
        # Toggle back
        auth_client.post(f"{BASE_URL}/api/agents/{agent_id}/toggle")


# ---------- DASHBOARD ----------
class TestDashboard:
    def test_dashboard_stats(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/dashboard/stats")
        assert r.status_code == 200
        d = r.json()
        for key in ["total_agents", "active_agents", "total_messages", "total_accounts", "connected_accounts", "orchestrator"]:
            assert key in d
        assert d["total_agents"] == 18


# ---------- MESSAGES ----------
class TestMessages:
    def test_get_messages(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/messages?limit=10")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_message_stats(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/messages/stats")
        assert r.status_code == 200
        d = r.json()
        assert "total_messages" in d


# ---------- TELEGRAM ACCOUNTS ----------
class TestTelegram:
    def test_get_accounts(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/telegram/accounts")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_create_and_delete_account(self, auth_client):
        payload = {
            "phone_number": "+9999000TEST01",
            "api_id": "12345",
            "api_hash": "TEST_hash_abc",
            "display_name": "TEST_Account"
        }
        # Clean up first if exists
        existing = auth_client.get(f"{BASE_URL}/api/telegram/accounts").json()
        for a in existing:
            if a.get("phone_number") == payload["phone_number"]:
                auth_client.delete(f"{BASE_URL}/api/telegram/accounts/{a['_id']}")
        r = auth_client.post(f"{BASE_URL}/api/telegram/accounts", json=payload)
        assert r.status_code == 200, r.text
        acc = r.json()
        assert acc["phone_number"] == payload["phone_number"]
        acc_id = acc["_id"]
        # Verify GET shows it
        all_accs = auth_client.get(f"{BASE_URL}/api/telegram/accounts").json()
        assert any(a["_id"] == acc_id for a in all_accs)
        # Delete
        r2 = auth_client.delete(f"{BASE_URL}/api/telegram/accounts/{acc_id}")
        assert r2.status_code == 200


# ---------- ORCHESTRATOR ----------
class TestOrchestrator:
    def test_orchestrator_stats(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/orchestrator/stats")
        assert r.status_code == 200

    def test_execute_command(self, auth_client):
        r = auth_client.post(f"{BASE_URL}/api/orchestrator/command", json={"command": "status", "params": {}})
        assert r.status_code == 200

    def test_get_commands_history(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/orchestrator/commands")
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------- CONFIG ----------
class TestConfig:
    def test_get_config(self, auth_client):
        r = auth_client.get(f"{BASE_URL}/api/config")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_set_config(self, auth_client):
        r = auth_client.post(f"{BASE_URL}/api/config", json={"key": "TEST_key", "value": "TEST_value"})
        assert r.status_code == 200
        # Verify persistence
        cfgs = auth_client.get(f"{BASE_URL}/api/config").json()
        assert any(c["key"] == "TEST_key" and c["value"] == "TEST_value" for c in cfgs)
