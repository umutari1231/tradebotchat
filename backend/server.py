from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
import logging
import asyncio
import json
import bcrypt
import jwt
import secrets
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field
from typing import List, Optional

from models import AgentPersonality, TelegramAccount, ChatMessage, AgentMemory, AdminCommand
from agents_data import PREDEFINED_AGENTS
from telegram_manager import TelegramAccountManager
from orchestrator import ConversationOrchestrator

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Telegram AI Trading Community")
api_router = APIRouter(prefix="/api")

# Logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# JWT Config
JWT_ALGORITHM = "HS256"

def get_jwt_secret():
    return os.environ["JWT_SECRET"]

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(minutes=60), "type": "access"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["_id"] = str(user["_id"])
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# WebSocket Manager
class WebSocketManager:
    def __init__(self):
        self.connections: List[WebSocket] = []
    
    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.connections.append(ws)
    
    def disconnect(self, ws: WebSocket):
        if ws in self.connections:
            self.connections.remove(ws)
    
    async def broadcast(self, data: dict):
        dead = []
        for ws in self.connections:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

ws_manager = WebSocketManager()
telegram_mgr = TelegramAccountManager(db)
orchestrator = ConversationOrchestrator(db, telegram_mgr, ws_manager)


# ==================== AUTH ====================
class LoginRequest(BaseModel):
    email: str
    password: str

class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str = "Admin"

@api_router.post("/auth/login")
async def login(req: LoginRequest, response: Response):
    email = req.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    uid = str(user["_id"])
    access = create_access_token(uid, email)
    refresh = create_refresh_token(uid)
    
    response.set_cookie(key="access_token", value=access, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    
    return {"id": uid, "email": email, "name": user.get("name", "Admin"), "role": user.get("role", "admin"), "token": access}

@api_router.post("/auth/register")
async def register(req: RegisterRequest, response: Response):
    email = req.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already exists")
    
    hashed = hash_password(req.password)
    doc = {"email": email, "password_hash": hashed, "name": req.name, "role": "admin", "created_at": datetime.now(timezone.utc).isoformat()}
    result = await db.users.insert_one(doc)
    uid = str(result.inserted_id)
    
    access = create_access_token(uid, email)
    refresh = create_refresh_token(uid)
    
    response.set_cookie(key="access_token", value=access, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    
    return {"id": uid, "email": email, "name": req.name, "role": "admin", "token": access}

@api_router.get("/auth/me")
async def get_me(request: Request):
    user = await get_current_user(request)
    return user

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"message": "Logged out"}

@api_router.post("/auth/refresh")
async def refresh_token(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        new_access = create_access_token(str(user["_id"]), user["email"])
        response.set_cookie(key="access_token", value=new_access, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
        return {"token": new_access}
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")


# ==================== AGENTS ====================
class AgentUpdate(BaseModel):
    name: Optional[str] = None
    character: Optional[str] = None
    trading_style: Optional[str] = None
    market_view: Optional[str] = None
    risk_level: Optional[str] = None
    speaking_style: Optional[str] = None
    emoji_habit: Optional[str] = None
    activity_rate: Optional[float] = None
    mood: Optional[str] = None
    aggressiveness: Optional[float] = None
    is_active: Optional[bool] = None
    system_prompt: Optional[str] = None
    telegram_account_id: Optional[str] = None

@api_router.get("/agents")
async def get_agents(request: Request):
    await get_current_user(request)
    agents = await db.agents.find({}).to_list(100)
    # Enrich with telegram account info
    tg_accounts = {str(a["_id"]): a for a in await db.telegram_accounts.find({}).to_list(100)}
    for a in agents:
        a["_id"] = str(a["_id"])
        tg_id = a.get("telegram_account_id")
        if tg_id and tg_id in tg_accounts:
            tg = tg_accounts[tg_id]
            a["telegram_phone"] = tg.get("phone_number")
            a["telegram_display_name"] = tg.get("display_name")
            a["telegram_connected"] = tg.get("is_connected", False)
        else:
            a["telegram_phone"] = None
            a["telegram_display_name"] = None
            a["telegram_connected"] = False
    return agents

@api_router.get("/agents/{agent_id}")
async def get_agent(agent_id: str, request: Request):
    await get_current_user(request)
    agent = await db.agents.find_one({"_id": ObjectId(agent_id)})
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    agent["_id"] = str(agent["_id"])
    return agent

@api_router.put("/agents/{agent_id}")
async def update_agent(agent_id: str, update: AgentUpdate, request: Request):
    await get_current_user(request)
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")
    await db.agents.update_one({"_id": ObjectId(agent_id)}, {"$set": update_data})
    agent = await db.agents.find_one({"_id": ObjectId(agent_id)})
    agent["_id"] = str(agent["_id"])
    return agent

@api_router.post("/agents/{agent_id}/toggle")
async def toggle_agent(agent_id: str, request: Request):
    await get_current_user(request)
    agent = await db.agents.find_one({"_id": ObjectId(agent_id)})
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    new_status = not agent.get("is_active", True)
    await db.agents.update_one({"_id": ObjectId(agent_id)}, {"$set": {"is_active": new_status}})
    return {"is_active": new_status}


class AssignTelegramRequest(BaseModel):
    telegram_account_id: Optional[str] = None  # None to unassign

@api_router.post("/agents/{agent_id}/assign-telegram")
async def assign_telegram_to_agent(agent_id: str, body: AssignTelegramRequest, request: Request):
    """Assign or unassign a Telegram account to an agent"""
    await get_current_user(request)
    agent = await db.agents.find_one({"_id": ObjectId(agent_id)})
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    # Unassign old telegram account if any
    old_tg_id = agent.get("telegram_account_id")
    if old_tg_id:
        await db.telegram_accounts.update_one(
            {"_id": ObjectId(old_tg_id)},
            {"$set": {"assigned_agent_id": None}}
        )

    if body.telegram_account_id:
        # Verify the telegram account exists
        tg_acc = await db.telegram_accounts.find_one({"_id": ObjectId(body.telegram_account_id)})
        if not tg_acc:
            raise HTTPException(status_code=404, detail="Telegram account not found")

        # Unassign from previous agent if already assigned
        if tg_acc.get("assigned_agent_id"):
            await db.agents.update_one(
                {"_id": ObjectId(tg_acc["assigned_agent_id"])},
                {"$set": {"telegram_account_id": None}}
            )

        # Assign new
        await db.agents.update_one(
            {"_id": ObjectId(agent_id)},
            {"$set": {"telegram_account_id": body.telegram_account_id}}
        )
        await db.telegram_accounts.update_one(
            {"_id": ObjectId(body.telegram_account_id)},
            {"$set": {"assigned_agent_id": agent_id}}
        )
        return {"status": "assigned", "telegram_account_id": body.telegram_account_id}
    else:
        # Just unassign
        await db.agents.update_one(
            {"_id": ObjectId(agent_id)},
            {"$set": {"telegram_account_id": None}}
        )
        return {"status": "unassigned"}


# ==================== TELEGRAM ACCOUNTS ====================
class TelegramAccountCreate(BaseModel):
    phone_number: str
    api_id: str
    api_hash: str
    session_string: Optional[str] = None
    proxy: Optional[dict] = None
    display_name: Optional[str] = None

@api_router.get("/telegram/accounts")
async def get_telegram_accounts(request: Request):
    await get_current_user(request)
    accounts = await db.telegram_accounts.find({}).to_list(100)
    # Enrich with assigned agent info
    agents_map = {str(a["_id"]): a for a in await db.agents.find({}).to_list(100)}
    for a in accounts:
        a["_id"] = str(a["_id"])
        agent_id = a.get("assigned_agent_id")
        if agent_id and agent_id in agents_map:
            a["assigned_agent_name"] = agents_map[agent_id].get("name")
        else:
            a["assigned_agent_name"] = None
    return accounts

@api_router.post("/telegram/accounts")
async def add_telegram_account(acc: TelegramAccountCreate, request: Request):
    await get_current_user(request)
    doc = acc.model_dump()
    doc["is_active"] = False
    doc["is_connected"] = False
    doc["created_at"] = datetime.now(timezone.utc).isoformat()
    result = await db.telegram_accounts.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    return doc

@api_router.delete("/telegram/accounts/{account_id}")
async def delete_telegram_account(account_id: str, request: Request):
    await get_current_user(request)
    await db.telegram_accounts.delete_one({"_id": ObjectId(account_id)})
    return {"status": "deleted"}

@api_router.post("/telegram/accounts/{account_id}/toggle")
async def toggle_telegram_account(account_id: str, request: Request):
    await get_current_user(request)
    acc = await db.telegram_accounts.find_one({"_id": ObjectId(account_id)})
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    new_status = not acc.get("is_active", False)
    await db.telegram_accounts.update_one({"_id": ObjectId(account_id)}, {"$set": {"is_active": new_status}})
    return {"is_active": new_status}

@api_router.post("/telegram/accounts/{account_id}/connect")
async def connect_telegram_account(account_id: str, request: Request):
    await get_current_user(request)
    acc = await db.telegram_accounts.find_one({"_id": ObjectId(account_id)})
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    # If session exists, try direct connect
    if acc.get("session_string"):
        result = await telegram_mgr.connect_with_session(acc)
    else:
        result = await telegram_mgr.send_code(acc)
    return result


class VerifyCodeRequest(BaseModel):
    code: str

@api_router.post("/telegram/accounts/{account_id}/send-code")
async def send_telegram_code(account_id: str, request: Request):
    """Step 1: Send verification code to the phone"""
    await get_current_user(request)
    acc = await db.telegram_accounts.find_one({"_id": ObjectId(account_id)})
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    result = await telegram_mgr.send_code(acc)
    return result

@api_router.post("/telegram/accounts/{account_id}/verify-code")
async def verify_telegram_code(account_id: str, body: VerifyCodeRequest, request: Request):
    """Step 2: Verify the code user received"""
    await get_current_user(request)
    acc = await db.telegram_accounts.find_one({"_id": ObjectId(account_id)})
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    result = await telegram_mgr.verify_code(acc, body.code)
    return result

class Verify2FARequest(BaseModel):
    password: str

@api_router.post("/telegram/accounts/{account_id}/verify-2fa")
async def verify_telegram_2fa(account_id: str, body: Verify2FARequest, request: Request):
    """Step 3: Supply 2FA password if required"""
    await get_current_user(request)
    acc = await db.telegram_accounts.find_one({"_id": ObjectId(account_id)})
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    result = await telegram_mgr.verify_2fa(acc, body.password)
    return result


# ==================== MESSAGES ====================
@api_router.get("/messages")
async def get_messages(request: Request, limit: int = 50, skip: int = 0):
    await get_current_user(request)
    messages = await db.messages.find({}).sort("timestamp", -1).skip(skip).limit(limit).to_list(limit)
    for m in messages:
        m["_id"] = str(m["_id"])
    return list(reversed(messages))

@api_router.get("/messages/stats")
async def get_message_stats(request: Request):
    await get_current_user(request)
    total = await db.messages.count_documents({})
    agent_msgs = await db.messages.count_documents({"is_from_agent": True})
    
    # Sentiment counts
    pipeline = [
        {"$group": {"_id": "$sentiment", "count": {"$sum": 1}}}
    ]
    sentiments = {}
    async for doc in db.messages.aggregate(pipeline):
        if doc["_id"]:
            sentiments[doc["_id"]] = doc["count"]
    
    return {
        "total_messages": total,
        "agent_messages": agent_msgs,
        "sentiments": sentiments
    }


# ==================== ORCHESTRATOR ====================
class CommandRequest(BaseModel):
    command: str
    params: Optional[dict] = None

@api_router.post("/orchestrator/start")
async def start_orchestrator(request: Request):
    await get_current_user(request)
    config = await db.system_config.find_one({"key": "group_id"})
    group_id = config["value"] if config else None
    result = await orchestrator.start(group_id)
    return result

@api_router.post("/orchestrator/stop")
async def stop_orchestrator(request: Request):
    await get_current_user(request)
    result = await orchestrator.stop()
    return result

@api_router.get("/orchestrator/stats")
async def get_orchestrator_stats(request: Request):
    await get_current_user(request)
    return await orchestrator.get_stats()

@api_router.post("/orchestrator/command")
async def execute_command(cmd: CommandRequest, request: Request):
    user = await get_current_user(request)
    
    # Log the command
    cmd_doc = {
        "command": cmd.command,
        "params": cmd.params or {},
        "executed_by": user["email"],
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    
    result = await orchestrator.execute_command(cmd.command, cmd.params)
    cmd_doc["result"] = json.dumps(result)
    await db.admin_commands.insert_one(cmd_doc)
    
    return result

@api_router.get("/orchestrator/commands")
async def get_commands_history(request: Request, limit: int = 20):
    await get_current_user(request)
    commands = await db.admin_commands.find({}).sort("timestamp", -1).limit(limit).to_list(limit)
    for c in commands:
        c["_id"] = str(c["_id"])
    return commands


# ==================== SYSTEM CONFIG ====================
class ConfigUpdate(BaseModel):
    key: str
    value: str

@api_router.get("/config")
async def get_config(request: Request):
    await get_current_user(request)
    configs = await db.system_config.find({}).to_list(100)
    for c in configs:
        c["_id"] = str(c["_id"])
    return configs

@api_router.post("/config")
async def set_config(cfg: ConfigUpdate, request: Request):
    await get_current_user(request)
    await db.system_config.update_one(
        {"key": cfg.key},
        {"$set": {"value": cfg.value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    return {"status": "ok", "key": cfg.key}


# ==================== MEMORY ====================
@api_router.get("/memory/{agent_id}")
async def get_agent_memory(agent_id: str, request: Request, memory_type: str = None):
    await get_current_user(request)
    query = {"agent_id": agent_id}
    if memory_type:
        query["memory_type"] = memory_type
    memories = await db.agent_memories.find(query).sort("created_at", -1).limit(50).to_list(50)
    for m in memories:
        m["_id"] = str(m["_id"])
    return memories


# ==================== DASHBOARD ====================
@api_router.get("/dashboard/stats")
async def get_dashboard_stats(request: Request):
    await get_current_user(request)
    
    total_agents = await db.agents.count_documents({})
    active_agents = await db.agents.count_documents({"is_active": True})
    total_messages = await db.messages.count_documents({})
    total_accounts = await db.telegram_accounts.count_documents({})
    connected_accounts = await db.telegram_accounts.count_documents({"is_connected": True})
    
    orch_stats = await orchestrator.get_stats()
    
    # Recent sentiment distribution
    pipeline = [
        {"$match": {"sentiment": {"$ne": None}}},
        {"$sort": {"timestamp": -1}},
        {"$limit": 100},
        {"$group": {"_id": "$sentiment", "count": {"$sum": 1}}}
    ]
    sentiments = {}
    async for doc in db.messages.aggregate(pipeline):
        if doc["_id"]:
            sentiments[doc["_id"]] = doc["count"]
    
    return {
        "total_agents": total_agents,
        "active_agents": active_agents,
        "total_messages": total_messages,
        "total_accounts": total_accounts,
        "connected_accounts": connected_accounts,
        "orchestrator": orch_stats,
        "sentiments": sentiments
    }


# ==================== WEBSOCKET ====================
@app.websocket("/api/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # Handle incoming WS messages if needed
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


# ==================== STARTUP ====================
async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@tradebot.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        hashed = hash_password(admin_password)
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hashed,
            "name": "Admin",
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info(f"Admin user seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info("Admin password updated")

async def seed_agents():
    count = await db.agents.count_documents({})
    if count == 0:
        for agent_data in PREDEFINED_AGENTS:
            agent_data["is_active"] = True
            await db.agents.insert_one(agent_data)
        logger.info(f"Seeded {len(PREDEFINED_AGENTS)} AI agents")

async def create_indexes():
    await db.users.create_index("email", unique=True)
    await db.messages.create_index("timestamp")
    await db.messages.create_index("agent_id")
    await db.agents.create_index("name")
    await db.telegram_accounts.create_index("phone_number", unique=True)
    await db.system_config.create_index("key", unique=True)

@app.on_event("startup")
async def startup():
    await create_indexes()
    await seed_admin()
    await seed_agents()
    
    # Write test credentials
    os.makedirs("/app/memory", exist_ok=True)
    with open("/app/memory/test_credentials.md", "w") as f:
        f.write(f"# Test Credentials\n\n")
        f.write(f"## Admin\n- Email: {os.environ.get('ADMIN_EMAIL', 'admin@tradebot.com')}\n")
        f.write(f"- Password: {os.environ.get('ADMIN_PASSWORD', 'admin123')}\n")
        f.write(f"- Role: admin\n\n")
        f.write(f"## Auth Endpoints\n- POST /api/auth/login\n- POST /api/auth/register\n- GET /api/auth/me\n- POST /api/auth/logout\n")
    
    logger.info("Server started - AI Trading Community Admin Panel")

@app.on_event("shutdown")
async def shutdown():
    await orchestrator.stop()
    await telegram_mgr.disconnect_all()
    client.close()


# Include router
app.include_router(api_router)

# CORS - allow multiple origins
cors_origins = [
    os.environ.get("FRONTEND_URL", "http://localhost:3000"),
    "http://localhost:3000",
]
# Also add CORS_ORIGINS if set
extra_origins = os.environ.get("CORS_ORIGINS", "")
if extra_origins and extra_origins != "*":
    cors_origins.extend(extra_origins.split(","))

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )