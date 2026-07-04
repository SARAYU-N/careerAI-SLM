"""
Central tool registry. Each tool is registered with its OpenAI function schema,
allowed roles, confirmation requirement, and async handler.
"""
from dataclasses import dataclass, field
from typing import Any, Callable, Coroutine, Dict, List, Optional, Set


@dataclass
class ToolDefinition:
    name: str
    description: str
    parameters: Dict[str, Any]
    handler: Callable[..., Coroutine[Any, Any, Dict[str, Any]]]
    allowed_roles: Set[str] = field(default_factory=lambda: {"admin", "manager", "candidate"})
    requires_confirmation: bool = False
    risk_level: str = "low"  # "low" | "medium" | "high"

    def to_openai_schema(self) -> Dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.parameters,
            },
        }


class ToolRegistry:
    def __init__(self):
        self._tools: Dict[str, ToolDefinition] = {}

    def register(self, tool: ToolDefinition) -> None:
        self._tools[tool.name] = tool

    def get(self, name: str) -> Optional[ToolDefinition]:
        return self._tools.get(name)

    def list_for_role(self, role: str) -> List[ToolDefinition]:
        return [t for t in self._tools.values() if role in t.allowed_roles]

    def all(self) -> List[ToolDefinition]:
        return list(self._tools.values())


def build_openai_tools(tools: List[ToolDefinition]) -> List[Dict[str, Any]]:
    """Convert ToolDefinition list to the OpenAI tools parameter format."""
    return [t.to_openai_schema() for t in tools]
