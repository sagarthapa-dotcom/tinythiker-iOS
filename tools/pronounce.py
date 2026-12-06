"""
Tiny Thinkers — pronunciation fixes for the neural narrator.

The voice model reads ordinary sentences well, but a phonics game is full of things it gets wrong:
letters ("A is for apple" read as "uh is for apple"), letter sounds ("ih" read as "eye", "fff" spelled
out as "F F F"), letter teams ("s h together say shhh") and words in capitals ("the END").

`plan()` splits a phrase into plain-text chunks (left to the model's phonemizer) and fixed pronunciations
(IPA, given directly). `phonemes()` joins them into the phoneme string the model speaks.

Pattern: a pure function over a phrase plus an injected phonemizer, so the rules are unit-tested without
the model (tools/test_pronounce.py).
"""
import re
from typing import Callable, List, Tuple

# Letter names, as the model itself says them in isolation.
LETTER = {
    "A": "ˈeɪ", "B": "bˈiː", "C": "sˈiː", "D": "dˈiː", "E": "ˈiː", "F": "ˈɛf", "G": "dʒˈiː", "H": "ˈeɪtʃ",
    "I": "ˈaɪ", "J": "dʒˈeɪ", "K": "kˈeɪ", "L": "ˈɛl", "M": "ˈɛm", "N": "ˈɛn", "O": "ˈoʊ", "P": "pˈiː",
    "Q": "kjˈuː", "R": "ˈɑːɹ", "S": "ˈɛs", "T": "tˈiː", "U": "jˈuː", "V": "vˈiː", "W": "dˈʌbəljˌuː",
    "X": "ˈɛks", "Y": "wˈaɪ", "Z": "zˈiː",
}

# Single-letter sounds (Learn "A says ah", Early skills) the model misreads.
SOUND = {
    "ah": "ˈɑː", "eh": "ˈɛ", "ih": "ˈɪ", "o": "ˈɑ", "uh": "ˈʌ",
    "fff": "fff", "hhh": "hhh", "lll": "lll", "mmm": "mmm", "nnn": "nnn", "rrr": "ɹɹɹ",
    "sss": "sss", "vvv": "vvv", "zzz": "zzz", "ks": "ks",
}

# Sounds of letter teams ("s h together say shhh").
TEAM_SOUND = {
    "ay": "ˈeɪ", "ch-ch-ch": "tʃ, tʃ, tʃ", "k": "k", "eee": "ˈiː", "ng": "ŋ", "oh": "ˈoʊ",
    "oo": "ˈuː", "shhh": "ʃʃʃ", "th": "θ", "wh": "w",
}

# Words after a capital "A" that show it is the letter, not the article ("A is for apple", "A says ah").
LETTER_A_NEXT = {"is", "says", "to"}

# Capitalised words that are read as letters, not lower-cased (everything else in capitals is a word).
SPELLED = {"ABC"}

TEAM = re.compile(r"^((?:[a-z] )+)together say ([a-z-]+)")
TOKEN = re.compile(r"[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+")

Part = Tuple[str, str]  # ("text", chunk) or ("ipa", phonemes)


def normalize(phrase: str) -> str:
    """Spoken form of the text: 'A–Z' → 'A to Z'; words in capitals → lower case (except SPELLED)."""
    text = re.sub(r"\b([A-Z])[–-]([A-Z])\b", r"\1 to \2", phrase)
    return re.sub(r"\b[A-Z]{2,}\b", lambda m: m.group(0) if m.group(0) in SPELLED else m.group(0).lower(), text)


def is_letter_a(tokens: List[str], i: int) -> bool:
    """True when the capital 'A' at tokens[i] is the letter: not followed by an ordinary lower-case word."""
    j = i + 1
    if j >= len(tokens):
        return True  # "A" at the very end
    if tokens[j] != " ":
        return True  # followed by punctuation: "A.", "A!", "A, like apple!", "A?"
    nxt = tokens[j + 1] if j + 1 < len(tokens) else ""
    return nxt in LETTER_A_NEXT or (len(nxt) == 1 and nxt.isupper())


def plan(phrase: str) -> List[Part]:
    """Splits a phrase into text chunks and fixed pronunciations, merging neighbouring chunks."""
    text = normalize(phrase)
    parts: List[Part] = []

    def add(kind: str, value: str) -> None:
        if parts and parts[-1][0] == kind == "text":
            parts[-1] = ("text", parts[-1][1] + value)
        else:
            parts.append((kind, value))

    team = TEAM.match(text)
    if team:
        for letter in team.group(1).split():
            add("ipa", LETTER[letter.upper()])
        add("text", " together say ")
        add("ipa", TEAM_SOUND.get(team.group(2), team.group(2)))
        text = text[team.end():]

    tokens = TOKEN.findall(text)
    for i, tok in enumerate(tokens):
        if len(tok) == 1 and tok.isupper() and (tok != "A" or is_letter_a(tokens, i)):
            add("ipa", LETTER[tok])
        elif tok in SOUND:
            add("ipa", SOUND[tok])
        else:
            add("text", tok)
    return parts


def phonemes(phrase: str, phonemize: Callable[[str], str]) -> str:
    """The full phoneme string for a phrase; plain-text chunks go through `phonemize`."""
    out = []
    for kind, value in plan(phrase):
        if kind == "ipa":
            out.append(value)
            continue
        # Punctuation at the edges is kept as-is (the model reads it as pauses); only words are phonemized.
        lead, core, trail = re.match(r"^([^A-Za-z]*)(.*?)([^A-Za-z]*)$", value, re.S).groups()
        lead = lead.strip()
        out.append(lead + (" " if lead and core else "") + (phonemize(core) if core else "") + trail.strip())
    joined = " ".join(p for p in out if p)
    joined = re.sub(r"\s+([,.!?;:])", r"\1", joined)  # no space before punctuation
    return re.sub(r"\s{2,}", " ", joined).strip()


def needs_fix(phrase: str) -> bool:
    """True when the phrase contains anything plan() pronounces itself (otherwise the model reads the text)."""
    return any(kind == "ipa" for kind, _ in plan(phrase)) or normalize(phrase) != phrase
