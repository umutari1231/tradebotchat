"""
AI Engine - Groq integration
"""

import os
import logging
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

client = AsyncOpenAI(
    api_key=os.getenv("GROQ_API_KEY"),
    base_url="https://api.groq.com/openai/v1"
)

MODEL = "llama-3.1-8b-instant"


async def generate_agent_message(
    agent,
    context,
    recent_messages=None,
    reply_to=None,
    topic=None,
    mood_override=None
):

    mood = mood_override or agent.get("mood", "neutral")

    recent_chat = ""

    if recent_messages:

        for msg in recent_messages[-15:]:

            name = (
                msg.get("agent_name")
                or msg.get("real_user_name")
                or "Bilinmeyen"
            )

            recent_chat += (
                f"{name}: "
                f"{msg.get('message_text', '')}\n"
            )

    reply_context = ""

    if reply_to:

        reply_context = f"""
Cevap verdiğin mesaj:
"{reply_to.get('message_text', '')}"

Yazan:
{reply_to.get('agent_name') or reply_to.get('real_user_name', 'Bilinmeyen')}
"""

    topic_context = ""

    if topic:
        topic_context = f"\nKonu: {topic}"

    system_message = f"""
{agent.get('system_prompt', '')}

GENEL KURALLAR:

- Türkçe konuş
- Gerçek Türk trader gibi davran
- AI olduğunu ASLA söyleme
- Ruh halin: {mood}
- Agresiflik: {agent.get('aggressiveness', 0.5)}
- Doğal konuş
- Kısa cevap ver
- Bazen typo yap
- Emoji kullanabilirsin
- "abi", "kanka", "hocam", "ytd", "valla" gibi ifadeler kullan
- Mesajın SADECE mesaj olsun
- İsim yazma

{reply_context}

{topic_context}

Son konuşmalar:

{recent_chat}
"""

    user_prompt = (
        "Trading grubuna kısa doğal mesaj yaz."
    )

    if reply_to:

        user_prompt = (
            f'Şu mesaja cevap ver: '
            f'"{reply_to.get("message_text", "")}"'
        )

    elif topic:

        user_prompt = (
            f"{topic} hakkında doğal yorum yap."
        )

    if mood in ["euphoric", "hyped"]:
        user_prompt += " Çok heyecanlı ol."

    elif mood in ["panic", "anxious"]:
        user_prompt += " Endişeli ol."

    elif mood == "bearish":
        user_prompt += " Düşüş beklediğini belirt."

    elif mood == "trolling":
        user_prompt += " Hafif dalga geç."

    try:

        response = await client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "system",
                    "content": system_message
                },
                {
                    "role": "user",
                    "content": user_prompt
                }
            ],
            temperature=0.9,
            max_tokens=120
        )

        text = (
            response
            .choices[0]
            .message
            .content
        )

        if text:

            cleaned = (
                text
                .strip()
                .strip('"')
                .strip("'")
            )

            return cleaned

        return None

    except Exception as e:

        logger.error(
            f"AI generation error for "
            f"{agent.get('name')}: {e}"
        )

        return None


async def generate_debate_messages(
    agent1,
    agent2,
    topic,
    recent_context=None
):

    msg1 = await generate_agent_message(
        agent1,
        {},
        recent_messages=recent_context,
        topic=topic
    )

    if msg1:

        context_with_msg1 = (
            recent_context or []
        ) + [
            {
                "agent_name": agent1["name"],
                "message_text": msg1
            }
        ]

        msg2 = await generate_agent_message(
            agent2,
            {},
            recent_messages=context_with_msg1,
            reply_to={
                "message_text": msg1,
                "agent_name": agent1["name"]
            },
            topic=topic
        )

        return msg1, msg2

    return None, None


async def analyze_sentiment(text):

    try:

        response = await client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "system",
                    "content": """
Mesajın market sentimentını analiz et.

SADECE şunlardan birini yaz:

bullish
bearish
neutral
panic
euphoric
fomo
"""
                },
                {
                    "role": "user",
                    "content": text
                }
            ],
            temperature=0
        )

        sentiment = (
            response
            .choices[0]
            .message
            .content
            .strip()
            .lower()
        )

        return sentiment

    except Exception as e:

        logger.error(
            f"Sentiment analysis error: {e}"
        )

        return "neutral"