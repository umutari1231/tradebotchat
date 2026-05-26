"""
Realism Engine - Typo generator, human-like behavior simulation
"""
import random
import re

TURKISH_TYPOS = {
    "ş": ["s", "ş"],
    "ç": ["c", "ç"],
    "ğ": ["g", "ğ"],
    "ı": ["i", "ı"],
    "ö": ["o", "ö"],
    "ü": ["u", "ü"],
}

FILLER_WORDS = ["ya", "yani", "hani", "şey", "aslında", "mesela", "bence", "vallaha", "valla", "bi"]
HESITATION_MARKERS = ["hmm", "şey", "eee", "yani", "bi dk", "dur"]

def add_typos(text, probability=0.1):
    """Add random typos to text"""
    if random.random() > probability:
        return text
    
    chars = list(text)
    if len(chars) < 3:
        return text
    
    typo_type = random.choice(["swap", "skip", "double", "turkish"])
    
    if typo_type == "swap" and len(chars) > 2:
        idx = random.randint(1, len(chars) - 2)
        chars[idx], chars[idx + 1] = chars[idx + 1], chars[idx]
    elif typo_type == "skip" and len(chars) > 4:
        idx = random.randint(1, len(chars) - 2)
        chars.pop(idx)
    elif typo_type == "double" and len(chars) > 2:
        idx = random.randint(0, len(chars) - 1)
        chars.insert(idx, chars[idx])
    elif typo_type == "turkish":
        for i, c in enumerate(chars):
            if c in TURKISH_TYPOS and random.random() < 0.3:
                chars[i] = TURKISH_TYPOS[c][0]
                break
    
    return "".join(chars)


def add_hesitation(text, probability=0.15):
    """Add hesitation markers"""
    if random.random() > probability:
        return text
    marker = random.choice(HESITATION_MARKERS)
    return f"{marker} {text}"


def random_caps(text, probability=0.08):
    """Randomly capitalize parts of text"""
    if random.random() > probability:
        return text
    words = text.split()
    if len(words) < 2:
        return text.upper()
    start = random.randint(0, len(words) - 1)
    end = min(start + random.randint(1, 3), len(words))
    words[start:end] = [w.upper() for w in words[start:end]]
    return " ".join(words)


def unfinished_sentence(text, probability=0.05):
    """Create unfinished sentences"""
    if random.random() > probability:
        return text
    words = text.split()
    if len(words) < 4:
        return text
    cut = random.randint(len(words) // 2, len(words) - 1)
    return " ".join(words[:cut]) + random.choice(["...", "..", "..."])


def add_filler(text, probability=0.1):
    """Add filler words"""
    if random.random() > probability:
        return text
    filler = random.choice(FILLER_WORDS)
    words = text.split()
    if len(words) < 2:
        return f"{filler} {text}"
    pos = random.randint(0, min(2, len(words) - 1))
    words.insert(pos, filler)
    return " ".join(words)


def humanize_message(text, agent_personality=None):
    """Apply all realism transformations to a message"""
    aggressiveness = 0.5
    if agent_personality:
        aggressiveness = agent_personality.get("aggressiveness", 0.5)
    
    text = add_typos(text, probability=0.12)
    text = add_hesitation(text, probability=0.1)
    text = add_filler(text, probability=0.08)
    text = random_caps(text, probability=aggressiveness * 0.15)
    text = unfinished_sentence(text, probability=0.05)
    
    return text


def get_typing_delay(text):
    """Calculate realistic typing delay in seconds"""
    base_speed = random.uniform(0.03, 0.08)
    delay = len(text) * base_speed
    delay += random.uniform(0.5, 3.0)
    return min(delay, 15.0)


def get_response_delay():
    """Get a realistic delay before responding"""
    delays = [
        (0.4, (2, 5)),
        (0.3, (5, 15)),
        (0.2, (15, 60)),
        (0.1, (60, 300)),
    ]
    r = random.random()
    cumulative = 0
    for prob, (lo, hi) in delays:
        cumulative += prob
        if r < cumulative:
            return random.uniform(lo, hi)
    return random.uniform(5, 30)


def should_agent_respond(agent, context):
    """Determine if an agent should respond based on activity rate and context"""
    activity_rate = agent.get("activity_rate", 0.5)
    return random.random() < activity_rate


def get_random_reaction():
    """Get a random emoji reaction"""
    reactions = ["👍", "❤️", "🔥", "😂", "😮", "😢", "🤔", "👀", "💯", "🚀", "📉", "📈"]
    return random.choice(reactions)
