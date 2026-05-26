"""
Telegram Manager - Handles Telegram account connections and messaging via Telethon
Includes full phone verification flow within admin panel
"""
import os
import logging
import asyncio
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

try:
    from telethon import TelegramClient, errors
    from telethon.sessions import StringSession
    TELETHON_AVAILABLE = True
except ImportError:
    TELETHON_AVAILABLE = False
    logger.warning("Telethon not installed. Telegram features will be simulated.")


class TelegramAccountManager:
    """Manages multiple Telegram account connections"""

    def __init__(self, db):
        self.db = db
        self.clients = {}          # phone -> TelegramClient (authenticated)
        self.pending_clients = {}  # phone -> TelegramClient (waiting for code)
        self.pending_hashes = {}   # phone -> phone_code_hash
        self.listeners = {}
        self.is_running = False

    # ── Step 1: send verification code ──────────────────────────────
    async def send_code(self, account):
        """Connect + send login code. Returns status for the UI."""
        if not TELETHON_AVAILABLE:
            return {"status": "simulated", "message": "Telethon not available, simulation mode"}

        phone = account["phone_number"]
        api_id = int(account["api_id"])
        api_hash = account["api_hash"]
        session_str = account.get("session_string") or ""
        proxy = account.get("proxy")

        try:
            client = TelegramClient(
                StringSession(session_str) if session_str else StringSession(),
                api_id, api_hash, proxy=proxy
            )
            await client.connect()

            # Already authorised (session string was valid)
            if await client.is_user_authorized():
                return await self._finalise_connection(phone, client)

            # Send the code
            sent = await client.send_code_request(phone)
            self.pending_clients[phone] = client
            self.pending_hashes[phone] = sent.phone_code_hash
            logger.info(f"Verification code sent to {phone}")
            return {
                "status": "code_sent",
                "message": f"Dogrulama kodu {phone} numarasina gonderildi. Kodu girin."
            }

        except errors.FloodWaitError as e:
            return {"status": "error", "message": f"Telegram rate limit: {e.seconds}s bekleyin."}
        except errors.PhoneNumberInvalidError:
            return {"status": "error", "message": "Gecersiz telefon numarasi."}
        except errors.ApiIdInvalidError:
            return {"status": "error", "message": "Gecersiz API ID veya API Hash."}
        except Exception as e:
            logger.error(f"send_code error for {phone}: {e}")
            return {"status": "error", "message": str(e)}

    # ── Step 2: verify code ─────────────────────────────────────────
    async def verify_code(self, account, code):
        """Verify the SMS / Telegram code the user entered."""
        if not TELETHON_AVAILABLE:
            return {"status": "simulated", "message": "Simulation mode"}

        phone = account["phone_number"]
        client = self.pending_clients.get(phone)
        phone_hash = self.pending_hashes.get(phone)

        if not client or not phone_hash:
            return {"status": "error", "message": "Once kod gonderimi yapin (Send Code)."}

        try:
            await client.sign_in(phone, code, phone_code_hash=phone_hash)
            # Clean up pending state
            self.pending_clients.pop(phone, None)
            self.pending_hashes.pop(phone, None)
            return await self._finalise_connection(phone, client)

        except errors.SessionPasswordNeededError:
            # Two-factor authentication enabled
            return {
                "status": "2fa_required",
                "message": "Bu hesapta 2FA aktif. Lutfen 2FA sifrenizi girin."
            }
        except errors.PhoneCodeInvalidError:
            return {"status": "error", "message": "Girilen kod yanlis. Tekrar deneyin."}
        except errors.PhoneCodeExpiredError:
            self.pending_clients.pop(phone, None)
            self.pending_hashes.pop(phone, None)
            return {"status": "error", "message": "Kodun suresi doldu. Yeniden kod gonderin."}
        except Exception as e:
            logger.error(f"verify_code error for {phone}: {e}")
            return {"status": "error", "message": str(e)}

    # ── Step 3 (optional): 2FA password ─────────────────────────────
    async def verify_2fa(self, account, password):
        """Supply two-factor authentication password."""
        if not TELETHON_AVAILABLE:
            return {"status": "simulated", "message": "Simulation mode"}

        phone = account["phone_number"]
        client = self.pending_clients.get(phone)
        if not client:
            return {"status": "error", "message": "Aktif oturum yok. Once kod gonderin."}

        try:
            await client.sign_in(password=password)
            self.pending_clients.pop(phone, None)
            self.pending_hashes.pop(phone, None)
            return await self._finalise_connection(phone, client)

        except errors.PasswordHashInvalidError:
            return {"status": "error", "message": "2FA sifresi yanlis."}
        except Exception as e:
            logger.error(f"verify_2fa error for {phone}: {e}")
            return {"status": "error", "message": str(e)}

    # ── Connect with existing session string (skip verification) ────
    async def connect_with_session(self, account):
        """Connect using a pre-existing session string. No phone code needed."""
        if not TELETHON_AVAILABLE:
            return {"status": "simulated", "message": "Simulation mode"}

        phone = account["phone_number"]
        session_str = account.get("session_string")
        if not session_str:
            return {"status": "error", "message": "Session string bos. Once dogrulama yapin."}

        api_id = int(account["api_id"])
        api_hash = account["api_hash"]
        proxy = account.get("proxy")

        try:
            client = TelegramClient(StringSession(session_str), api_id, api_hash, proxy=proxy)
            await client.connect()
            if await client.is_user_authorized():
                return await self._finalise_connection(phone, client)
            else:
                return {"status": "error", "message": "Session gecersiz. Yeniden dogrulama gerekli."}
        except Exception as e:
            logger.error(f"connect_with_session error: {e}")
            return {"status": "error", "message": str(e)}

    # ── Internal: finalise & persist session ────────────────────────
    async def _finalise_connection(self, phone, client):
        self.clients[phone] = client
        new_session = client.session.save()
        await self.db.telegram_accounts.update_one(
            {"phone_number": phone},
            {"$set": {
                "session_string": new_session,
                "is_connected": True,
                "is_active": True,
                "last_active": datetime.now(timezone.utc).isoformat()
            }}
        )
        logger.info(f"Connected & session saved for {phone}")
        return {"status": "connected", "message": f"{phone} basariyla baglandi!"}

    # ── Disconnect ──────────────────────────────────────────────────
    async def disconnect_account(self, phone):
        if phone in self.clients:
            try:
                await self.clients[phone].disconnect()
            except Exception:
                pass
            del self.clients[phone]
        await self.db.telegram_accounts.update_one(
            {"phone_number": phone},
            {"$set": {"is_connected": False}}
        )
        return {"status": "disconnected"}

    # ── Messaging ───────────────────────────────────────────────────
    async def send_message(self, phone, group_id, text, reply_to=None):
        if not TELETHON_AVAILABLE or phone not in self.clients:
            logger.info(f"[SIM] {phone} -> {group_id}: {text}")
            return {"status": "simulated", "message_text": text}
        try:
            client = self.clients[phone]
            entity = await client.get_entity(int(group_id))
            async with client.action(entity, 'typing'):
                await asyncio.sleep(min(len(text) * 0.05, 5))
            msg = await client.send_message(entity, text, reply_to=reply_to)
            return {"status": "sent", "message_id": msg.id}
        except Exception as e:
            logger.error(f"Send error from {phone}: {e}")
            return {"status": "error", "message": str(e)}

    async def get_recent_messages(self, phone, group_id, limit=20):
        if not TELETHON_AVAILABLE or phone not in self.clients:
            return []
        try:
            client = self.clients[phone]
            entity = await client.get_entity(int(group_id))
            messages = []
            async for msg in client.iter_messages(entity, limit=limit):
                messages.append({
                    "id": msg.id,
                    "text": msg.text or "",
                    "sender_id": msg.sender_id,
                    "date": msg.date.isoformat() if msg.date else None,
                    "reply_to": msg.reply_to_msg_id
                })
            return messages
        except Exception as e:
            logger.error(f"Get messages error: {e}")
            return []

    async def connect_all_active(self):
        accounts = await self.db.telegram_accounts.find({"is_active": True}).to_list(100)
        results = []
        for acc in accounts:
            result = await self.connect_with_session(acc) if acc.get("session_string") else {"status": "no_session"}
            results.append({"phone": acc["phone_number"], **result})
        return results

    async def disconnect_all(self):
        for phone in list(self.clients.keys()):
            await self.disconnect_account(phone)

    def get_connected_count(self):
        return len(self.clients)

    def is_connected(self, phone):
        return phone in self.clients
