"""Regenerate the slide data with Python and tiktoken 0.14.0."""
import json
from pathlib import Path

import tiktoken

encoding = tiktoken.get_encoding("o200k_base")
examples = {
    "prompt": 'You are an expert senior software engineer. What does this JSON mean:\n{“options”: “./config.json”, …}',
    "sequence": "You are an expert software engineer.",
}


def tokenize(text):
    ids = encoding.encode(text)
    parts = [encoding.decode_single_token_bytes(i).decode("utf-8") for i in ids]
    assert "".join(parts) == text
    return {"ids": ids, "parts": parts}


data = {"encoding": encoding.name, **{k: tokenize(v) for k, v in examples.items()}}
Path(__file__).with_name("tokens.json").write_text(
    json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
