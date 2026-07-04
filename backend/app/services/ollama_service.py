"""
Ollama LLM service using direct httpx calls to the OpenAI-compatible endpoint.
Avoids openai-sdk version incompatibilities with newer httpx/Python versions.
"""
import json
import logging
import os
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx

logger = logging.getLogger(__name__)

OLLAMA_BASE_URL = os.getenv("AGENT_OLLAMA_BASE_URL", "http://localhost:11434/v1")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:8b")
OLLAMA_FALLBACK_MODEL = os.getenv("OLLAMA_FALLBACK_MODEL", "qwen3:8b")
AGENT_MAX_TOKENS = int(os.getenv("AGENT_MAX_TOKENS", "2048"))
AGENT_TEMPERATURE = float(os.getenv("AGENT_TEMPERATURE", "0.3"))

_HEADERS = {"Content-Type": "application/json", "Authorization": "Bearer ollama"}
_TIMEOUT = httpx.Timeout(180.0, connect=10.0)


def _url(path: str) -> str:
    return f"{OLLAMA_BASE_URL.rstrip('/')}{path}"


async def chat(
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    temperature: float = AGENT_TEMPERATURE,
    max_tokens: int = AGENT_MAX_TOKENS,
) -> str:
    """Simple chat completion — returns full response text."""
    payload = {
        "model": model or OLLAMA_MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        resp = await client.post(_url("/chat/completions"), headers=_HEADERS, json=payload)
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"].get("content") or ""


async def tool_calling(
    messages: List[Dict[str, Any]],
    tools: List[Dict[str, Any]],
    model: Optional[str] = None,
    temperature: float = AGENT_TEMPERATURE,
    max_tokens: int = AGENT_MAX_TOKENS,
) -> Dict[str, Any]:
    """
    Chat completion with tool calling.
    Returns: {"content": str, "tool_calls": list | None, "finish_reason": str, "model": str}
    """
    target_model = model or OLLAMA_MODEL
    payload = {
        "model": target_model,
        "messages": messages,
        "tools": tools,
        "tool_choice": "auto",
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.post(_url("/chat/completions"), headers=_HEADERS, json=payload)
            resp.raise_for_status()
            data = resp.json()

        choice = data["choices"][0]
        msg = choice["message"]
        finish_reason = choice.get("finish_reason", "")
        content = msg.get("content") or ""

        raw_tool_calls = msg.get("tool_calls")
        tool_calls = None
        if raw_tool_calls:
            tool_calls = []
            for tc in raw_tool_calls:
                fn = tc.get("function", {})
                tool_calls.append({
                    "id": tc.get("id", f"call_{len(tool_calls)}"),
                    "name": fn.get("name", ""),
                    "arguments": _safe_parse_args(fn.get("arguments", "{}")),
                })

        return {
            "content": content,
            "tool_calls": tool_calls,
            "finish_reason": finish_reason,
            "model": target_model,
        }

    except httpx.HTTPStatusError as e:
        logger.error(f"Ollama HTTP error ({target_model}): {e.response.status_code} {e.response.text}")
        raise
    except Exception as e:
        logger.error(f"Ollama tool_calling failed ({target_model}): {e}")
        raise


async def stream_chat(
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    temperature: float = AGENT_TEMPERATURE,
    max_tokens: int = AGENT_MAX_TOKENS,
) -> AsyncGenerator[str, None]:
    """Yield text tokens as they stream from the model via SSE."""
    target_model = model or OLLAMA_MODEL
    payload = {
        "model": target_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": True,
    }

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            async with client.stream(
                "POST", _url("/chat/completions"), headers=_HEADERS, json=payload
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    raw = line[5:].strip()
                    if raw == "[DONE]":
                        break
                    try:
                        chunk = json.loads(raw)
                        delta = chunk["choices"][0].get("delta", {})
                        token = delta.get("content")
                        if token:
                            yield token
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue
    except Exception as e:
        logger.error(f"Ollama stream_chat failed ({target_model}): {e}")
        yield f"\n[Stream error: {e}]"


async def agent_reasoning(
    system_prompt: str,
    user_message: str,
    history: Optional[List[Dict[str, Any]]] = None,
    model: Optional[str] = None,
) -> str:
    """Single-turn reasoning without tool calling."""
    messages: List[Dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    if history:
        messages.extend(history[-6:])
    messages.append({"role": "user", "content": user_message})
    return await chat(messages, model=model, temperature=0.2)


async def health_check() -> Dict[str, Any]:
    """Verify Ollama is reachable and the configured model responds."""
    try:
        result = await chat(
            messages=[{"role": "user", "content": "Reply with exactly: OK"}],
            model=OLLAMA_MODEL,
            max_tokens=10,
            temperature=0.0,
        )
        return {"status": "ok", "model": OLLAMA_MODEL, "response": result.strip()}
    except Exception as e:
        return {"status": "error", "model": OLLAMA_MODEL, "error": str(e)}


def _safe_parse_args(args_str: str) -> Dict[str, Any]:
    if not args_str:
        return {}
    try:
        return json.loads(args_str)
    except json.JSONDecodeError:
        logger.warning(f"Failed to parse tool args: {args_str!r}")
        return {"raw": args_str}
