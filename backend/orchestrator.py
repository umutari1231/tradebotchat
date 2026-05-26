"""
Orchestrator Engine - Controls agent conversation flow, scheduling, and behavior
"""
import asyncio
import random
import logging
from datetime import datetime, timezone
from ai_engine import generate_agent_message, analyze_sentiment
from realism import humanize_message, get_response_delay, should_agent_respond, get_random_reaction

logger = logging.getLogger(__name__)


class ConversationOrchestrator:
    """Manages autonomous conversation flow between agents"""
    
    def __init__(self, db, telegram_manager, websocket_manager):
        self.db = db
        self.telegram_manager = telegram_manager
        self.ws_manager = websocket_manager
        self.is_running = False
        self.current_topic = None
        self.current_mood = "neutral"
        self.message_count_24h = 0
        self.active_agents = []
        self.conversation_task = None
        self.group_id = None
        self.anti_spam_tracker = {}
        self.last_messages = []
    
    async def start(self, group_id=None):
        """Start the orchestrator"""
        self.is_running = True
        self.group_id = group_id
        
        agents = await self.db.agents.find({"is_active": True}).to_list(100)
        self.active_agents = [self._doc_to_dict(a) for a in agents]
        
        logger.info(f"Orchestrator started with {len(self.active_agents)} active agents")
        
        self.conversation_task = asyncio.create_task(self._conversation_loop())
        return {"status": "started", "active_agents": len(self.active_agents)}
    
    async def stop(self):
        """Stop the orchestrator"""
        self.is_running = False
        if self.conversation_task:
            self.conversation_task.cancel()
        logger.info("Orchestrator stopped")
        return {"status": "stopped"}
    
    async def _conversation_loop(self):
        """Main conversation loop"""
        while self.is_running:
            try:
                if not self.active_agents:
                    await asyncio.sleep(30)
                    continue
                
                # Decide what to do
                action = self._decide_action()
                
                if action == "initiate":
                    await self._initiate_conversation()
                elif action == "respond":
                    await self._respond_to_recent()
                elif action == "react":
                    await self._send_reaction()
                elif action == "topic_change":
                    await self._change_topic()
                elif action == "silence":
                    pass  # Do nothing
                
                # Wait before next action
                delay = random.uniform(30, 180)
                if self.current_mood in ["euphoric", "panic"]:
                    delay *= 0.3
                elif self.current_mood == "calm":
                    delay *= 2
                
                await asyncio.sleep(delay)
                
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Orchestrator loop error: {e}")
                await asyncio.sleep(60)
    
    def _decide_action(self):
        """Decide what action to take next"""
        weights = {
            "initiate": 0.3,
            "respond": 0.35,
            "react": 0.1,
            "topic_change": 0.1,
            "silence": 0.15,
        }
        
        if self.current_mood in ["euphoric", "panic"]:
            weights["initiate"] = 0.4
            weights["respond"] = 0.4
            weights["silence"] = 0.05
        
        actions = list(weights.keys())
        probs = list(weights.values())
        return random.choices(actions, weights=probs, k=1)[0]
    
    async def _initiate_conversation(self):
        """Start a new conversation"""
        agent = self._pick_agent()
        if not agent:
            return
        
        recent = await self._get_recent_messages(10)
        topic = self.current_topic or self._pick_random_topic()
        
        message = await generate_agent_message(
            agent, {},
            recent_messages=recent,
            topic=topic,
            mood_override=self.current_mood if self.current_mood != "neutral" else None
        )
        
        if message:
            message = humanize_message(message, agent)
            await self._send_agent_message(agent, message, topic=topic)
    
    async def _respond_to_recent(self):
        """Respond to a recent message"""
        recent = await self._get_recent_messages(10)
        if not recent:
            return await self._initiate_conversation()
        
        target_msg = random.choice(recent[-5:]) if len(recent) > 1 else recent[0]
        
        # Pick a different agent than the one who wrote the target message
        agent = self._pick_agent(exclude_name=target_msg.get("agent_name"))
        if not agent:
            return
        
        message = await generate_agent_message(
            agent, {},
            recent_messages=recent,
            reply_to=target_msg
        )
        
        if message:
            message = humanize_message(message, agent)
            await self._send_agent_message(agent, message, reply_to_id=target_msg.get("id"))
    
    async def _send_reaction(self):
        """Send just an emoji reaction"""
        agent = self._pick_agent()
        if not agent:
            return
        reaction = get_random_reaction()
        await self._send_agent_message(agent, reaction)
    
    async def _change_topic(self):
        """Change the conversation topic"""
        self.current_topic = self._pick_random_topic()
        agent = self._pick_agent()
        if not agent:
            return
        
        message = await generate_agent_message(
            agent, {},
            topic=self.current_topic,
            recent_messages=await self._get_recent_messages(5)
        )
        
        if message:
            message = humanize_message(message, agent)
            await self._send_agent_message(agent, message, topic=self.current_topic)
    
    def _pick_agent(self, exclude_name=None):
        """Pick an agent to speak based on activity rates"""
        available = [a for a in self.active_agents if a.get("name") != exclude_name]
        if not available:
            return None
        
        # Check anti-spam
        available = [a for a in available if self._can_speak(a)]
        if not available:
            return None
        
        # Weight by activity rate
        weights = [a.get("activity_rate", 0.5) for a in available]
        
        # Check online hours
        current_hour = datetime.now(timezone.utc).hour
        for i, a in enumerate(available):
            if current_hour not in a.get("online_hours", list(range(24))):
                weights[i] *= 0.1
        
        return random.choices(available, weights=weights, k=1)[0]
    
    def _can_speak(self, agent):
        """Anti-spam check"""
        name = agent.get("name")
        now = datetime.now(timezone.utc).timestamp()
        
        if name in self.anti_spam_tracker:
            last_time, count = self.anti_spam_tracker[name]
            if now - last_time < 60 and count >= 3:
                return False
            if now - last_time >= 60:
                self.anti_spam_tracker[name] = (now, 0)
        
        return True
    
    async def _send_agent_message(self, agent, text, reply_to_id=None, topic=None):
        """Send a message and log it"""
        # Update anti-spam
        name = agent.get("name")
        now = datetime.now(timezone.utc).timestamp()
        if name in self.anti_spam_tracker:
            last_time, count = self.anti_spam_tracker[name]
            self.anti_spam_tracker[name] = (last_time, count + 1)
        else:
            self.anti_spam_tracker[name] = (now, 1)
        
        # Store in DB
        msg_doc = {
            "agent_id": agent.get("id") or str(agent.get("_id", "")),
            "agent_name": name,
            "message_text": text,
            "message_type": "text",
            "is_from_agent": True,
            "sentiment": await analyze_sentiment(text) if len(text) > 5 else "neutral",
            "topic": topic or self.current_topic,
            "group_id": self.group_id,
            "reply_to_message_id": reply_to_id,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        result = await self.db.messages.insert_one(msg_doc)
        msg_doc["_id"] = str(result.inserted_id)
        
        # Broadcast via WebSocket
        if self.ws_manager:
            await self.ws_manager.broadcast({
                "type": "new_message",
                "data": {
                    "id": msg_doc["_id"],
                    "agent_name": name,
                    "message_text": text,
                    "sentiment": msg_doc.get("sentiment", "neutral"),
                    "topic": msg_doc.get("topic"),
                    "timestamp": msg_doc["timestamp"],
                    "is_from_agent": True
                }
            })
        
        # Send via Telegram if connected
        tg_account_id = agent.get("telegram_account_id")
        if tg_account_id and self.group_id:
            account = await self.db.telegram_accounts.find_one({"_id": tg_account_id})
            if account and account.get("is_connected"):
                await self.telegram_manager.send_message(
                    account["phone_number"],
                    self.group_id,
                    text,
                    reply_to=reply_to_id
                )
        
        self.message_count_24h += 1
        logger.info(f"[{name}]: {text[:50]}...")
    
    async def _get_recent_messages(self, limit=10):
        """Get recent messages from DB"""
        messages = await self.db.messages.find(
            {},
            {"_id": 0, "agent_name": 1, "real_user_name": 1, "message_text": 1, "timestamp": 1, "sentiment": 1}
        ).sort("timestamp", -1).limit(limit).to_list(limit)
        return list(reversed(messages))
    
    def _pick_random_topic(self):
        """Pick a random trading topic"""
        topics = [
            "BTC fiyat hareketi", "ETH güncellemesi", "altcoin rallisi",
            "market düşüşü", "whale hareketi", "liquidation dalgası",
            "yeni coin listesi", "DeFi gelişmeleri", "meme coin çılgınlığı",
            "teknik analiz", "Fed toplantısı", "kripto regülasyon haberi",
            "NFT piyasası", "Layer 2 gelişmeleri", "AI coin'ler",
            "Solana ekosistemi", "staking ödülleri", "airdrop fırsatları",
            "exchange hacklenme haberi", "kripto vergi yasası"
        ]
        return random.choice(topics)
    
    async def execute_command(self, command, params=None):
        """Execute an admin command"""
        params = params or {}
        
        if command == "/discuss":
            self.current_topic = params.get("topic", "genel market")
            await self._initiate_conversation()
            return {"status": "ok", "message": f"Topic set to: {self.current_topic}"}
        
        elif command == "/debate":
            if len(self.active_agents) >= 2:
                agents = random.sample(self.active_agents, 2)
                topic = params.get("topic", "BTC'nin geleceği")
                self.current_topic = topic
                from ai_engine import generate_debate_messages
                msg1, msg2 = await generate_debate_messages(agents[0], agents[1], topic)
                if msg1:
                    await self._send_agent_message(agents[0], humanize_message(msg1, agents[0]), topic=topic)
                if msg2:
                    await asyncio.sleep(random.uniform(3, 8))
                    await self._send_agent_message(agents[1], humanize_message(msg2, agents[1]), topic=topic)
                return {"status": "ok", "message": f"Debate started between {agents[0]['name']} and {agents[1]['name']}"}
            return {"status": "error", "message": "Need at least 2 active agents"}
        
        elif command == "/bullish":
            self.current_mood = "euphoric"
            for agent in self.active_agents:
                if agent.get("market_view") != "Bearish":
                    agent["mood"] = "euphoric"
            return {"status": "ok", "message": "Market mood set to BULLISH"}
        
        elif command == "/bearish":
            self.current_mood = "bearish"
            for agent in self.active_agents:
                agent["mood"] = "bearish" if agent.get("aggressiveness", 0.5) > 0.5 else "anxious"
            return {"status": "ok", "message": "Market mood set to BEARISH"}
        
        elif command == "/marketpanic":
            self.current_mood = "panic"
            for agent in self.active_agents:
                agent["mood"] = "panic"
            return {"status": "ok", "message": "MARKET PANIC activated"}
        
        elif command == "/markethype":
            self.current_mood = "euphoric"
            for agent in self.active_agents:
                agent["mood"] = "euphoric"
            return {"status": "ok", "message": "MARKET HYPE activated"}
        
        elif command == "/forceconversation":
            for _ in range(3):
                await self._initiate_conversation()
                await asyncio.sleep(random.uniform(2, 5))
            return {"status": "ok", "message": "Forced conversation burst"}
        
        elif command == "/settopic":
            self.current_topic = params.get("topic", "genel market")
            return {"status": "ok", "message": f"Topic set: {self.current_topic}"}
        
        elif command == "/setemotion":
            self.current_mood = params.get("emotion", "neutral")
            return {"status": "ok", "message": f"Emotion set: {self.current_mood}"}
        
        elif command == "/settrend":
            self.current_mood = params.get("trend", "neutral")
            return {"status": "ok", "message": f"Trend set: {self.current_mood}"}
        
        return {"status": "error", "message": f"Unknown command: {command}"}
    
    async def get_stats(self):
        """Get orchestrator statistics"""
        total_messages = await self.db.messages.count_documents({})
        agent_messages = await self.db.messages.count_documents({"is_from_agent": True})
        
        return {
            "is_running": self.is_running,
            "active_agents": len(self.active_agents),
            "current_topic": self.current_topic,
            "current_mood": self.current_mood,
            "total_messages": total_messages,
            "agent_messages": agent_messages,
            "message_count_24h": self.message_count_24h,
            "group_id": self.group_id
        }
    
    def _doc_to_dict(self, doc):
        """Convert MongoDB document to dict"""
        if doc is None:
            return None
        d = dict(doc)
        if "_id" in d:
            d["id"] = str(d["_id"])
            d["_id"] = str(d["_id"])
        return d
