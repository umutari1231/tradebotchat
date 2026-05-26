from pydantic import BaseModel, Field, ConfigDict, BeforeValidator
from typing import Optional, List, Annotated
from datetime import datetime, timezone
from bson import ObjectId


def validate_object_id(v):
    if isinstance(v, ObjectId):
        return str(v)
    if isinstance(v, str):
        return v
    raise ValueError("Invalid ObjectId")


PyObjectId = Annotated[str, BeforeValidator(validate_object_id)]


class BaseDocument(BaseModel):
    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)
    id: Optional[PyObjectId] = Field(default=None, alias="_id")

    def to_mongo(self):
        d = self.model_dump(by_alias=True, exclude_none=True)
        if "_id" in d and d["_id"]:
            d["_id"] = ObjectId(d["_id"])
        else:
            d.pop("_id", None)
        return d

    @classmethod
    def from_mongo(cls, doc):
        if doc is None:
            return None
        doc["_id"] = str(doc["_id"])
        return cls(**doc)


class AgentPersonality(BaseDocument):
    name: str
    age: int
    character: str
    trading_style: str
    market_view: str
    risk_level: str
    speaking_style: str
    emoji_habit: str
    activity_rate: float = 0.5
    mood: str = "neutral"
    aggressiveness: float = 0.5
    online_hours: List[int] = Field(default_factory=lambda: list(range(9, 24)))
    sleep_pattern: str = "normal"
    relationships: dict = Field(default_factory=dict)
    system_prompt: str = ""
    is_active: bool = True
    telegram_account_id: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class TelegramAccount(BaseDocument):
    phone_number: str
    api_id: str
    api_hash: str
    session_string: Optional[str] = None
    proxy: Optional[dict] = None
    is_active: bool = False
    is_connected: bool = False
    assigned_agent_id: Optional[str] = None
    display_name: Optional[str] = None
    last_active: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ChatMessage(BaseDocument):
    agent_id: Optional[str] = None
    agent_name: Optional[str] = None
    telegram_account_id: Optional[str] = None
    group_id: Optional[str] = None
    message_text: str
    message_type: str = "text"
    reply_to_message_id: Optional[str] = None
    is_from_agent: bool = True
    is_from_real_user: bool = False
    real_user_name: Optional[str] = None
    sentiment: Optional[str] = None
    topic: Optional[str] = None
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class AgentMemory(BaseDocument):
    agent_id: str
    memory_type: str  # short_term, long_term, relationship, sentiment, topic
    content: str
    related_user: Optional[str] = None
    related_topic: Optional[str] = None
    importance: float = 0.5
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    expires_at: Optional[str] = None


class SystemConfig(BaseDocument):
    key: str
    value: str
    description: Optional[str] = None
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class AdminCommand(BaseDocument):
    command: str
    params: dict = Field(default_factory=dict)
    executed_by: Optional[str] = None
    result: Optional[str] = None
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
