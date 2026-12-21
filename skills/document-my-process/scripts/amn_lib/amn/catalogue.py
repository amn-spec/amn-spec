"""The AMN v0.1 catalogue: element kinds, text keywords, connector kinds, enums.

Everything here comes from ``docs/model.md`` (the normative model reference).
Other modules import these tables rather than repeating kind names.
"""

from __future__ import annotations

from typing import Dict, FrozenSet, Optional, Tuple

AMN_VERSION = "0.1"

VIEWS: Tuple[str, ...] = ("structure", "flow", "run", "context", "deployment")

# --------------------------------------------------------------------------
# Element kinds
# --------------------------------------------------------------------------

#: kind -> family
ELEMENT_FAMILIES: Dict[str, str] = {
    "agent": "actor",
    "orchestrator": "actor",
    "subagent": "actor",
    "human": "actor",
    "external-system": "actor",
    "tool": "capability",
    "mcp-server": "capability",
    "skill": "capability",
    "code-execution": "capability",
    "retrieval": "capability",
    "model-call": "capability",
    "system-prompt": "context",
    "few-shot": "context",
    "memory": "context",
    "knowledge-source": "context",
    "artifact": "context",
    "context-window": "context",
    "decision": "control",
    "parallel": "control",
    "guardrail": "control",
    "approval": "control",
    "evaluator": "control",
    "hook": "control",
    "trust-boundary": "boundary",
    "group": "boundary",
    "start": "event",
    "intermediate": "event",
    "end": "event",
    "error": "event",
    "environment": "environment",
    "model": "model",
    "model-router": "model",
}

ELEMENT_KINDS: FrozenSet[str] = frozenset(ELEMENT_FAMILIES)

#: text keyword -> kind
KEYWORD_TO_KIND: Dict[str, str] = {
    "agent": "agent",
    "orchestrator": "orchestrator",
    "subagent": "subagent",
    "human": "human",
    "system": "external-system",
    "tool": "tool",
    "mcp": "mcp-server",
    "skill": "skill",
    "exec": "code-execution",
    "retrieval": "retrieval",
    "modelcall": "model-call",
    "prompt": "system-prompt",
    "fewshot": "few-shot",
    "memory": "memory",
    "knowledge": "knowledge-source",
    "artifact": "artifact",
    "window": "context-window",
    "decision": "decision",
    "parallel": "parallel",
    "guardrail": "guardrail",
    "approval": "approval",
    "evaluator": "evaluator",
    "hook": "hook",
    "boundary": "trust-boundary",
    "group": "group",
    "start": "start",
    "wait": "intermediate",
    "end": "end",
    "error": "error",
    "env": "environment",
    "model": "model",
    "router": "model-router",
}

#: kind -> text keyword
KIND_TO_KEYWORD: Dict[str, str] = {v: k for k, v in KEYWORD_TO_KIND.items()}

#: Keywords that declare a plain element with ``<keyword> <id> ["Label"] clauses``.
PLAIN_DECLARATION_KEYWORDS: FrozenSet[str] = frozenset(
    {
        "agent", "orchestrator", "subagent", "human", "system",
        "tool", "mcp", "skill", "exec", "retrieval", "modelcall",
        "prompt", "fewshot", "memory", "knowledge", "artifact",
        "decision", "parallel", "guardrail", "approval", "evaluator", "hook",
    }
)

#: Keywords that open a container block.
CONTAINER_KEYWORDS: FrozenSet[str] = frozenset({"env", "boundary", "group", "window"})

#: Keywords only valid inside ``models { }``.
MODEL_KEYWORDS: FrozenSet[str] = frozenset({"model", "router"})

#: Event keywords with their own statement forms.
EVENT_KEYWORDS: FrozenSet[str] = frozenset({"start", "wait", "end", "error"})

#: Clause keywords. A line starting with one of the first eight continues
#: the declaration on the line before it.
CONTINUATION_KEYWORDS: FrozenSet[str] = frozenset(
    {"on", "reads", "writes", "readwrites", "produces", "tools", "loop", "via"}
)
CLAUSE_KEYWORDS: FrozenSet[str] = CONTINUATION_KEYWORDS | {"at"}


def resolve_kind_name(word: str) -> Optional[str]:
    """Map a text keyword *or* a kind name to a core kind, else ``None``."""
    if word in KEYWORD_TO_KIND:
        return KEYWORD_TO_KIND[word]
    if word in ELEMENT_KINDS:
        return word
    return None


# --------------------------------------------------------------------------
# Enumerations
# --------------------------------------------------------------------------

START_TRIGGERS: Tuple[str, ...] = ("human", "a2a", "mcp", "parent", "schedule", "event", "api")
START_TRIGGER_ALIASES: Dict[str, str] = {"webhook": "event", "spawn": "parent"}

WAIT_TRIGGERS: Tuple[str, ...] = ("human", "a2a", "timer", "event", "mcp")

END_OUTCOMES: Tuple[str, ...] = ("returned", "artifact", "handoff", "escalated", "failed", "silent")
END_OUTCOME_ALIASES: Dict[str, str] = {"result": "returned"}

ENV_KINDS: Tuple[str, ...] = ("developer-machine", "sandbox", "vendor-hosted", "self-hosted", "client-device")
ENV_KIND_ALIASES: Dict[str, str] = {"client": "client-device"}

TRUST_LEVELS: Tuple[str, ...] = ("internal", "third-party", "untrusted")
SIDES: Tuple[str, ...] = ("read", "write", "irreversible")
SIDE_RANK: Dict[str, int] = {"read": 1, "write": 2, "irreversible": 3}
EGRESS: Tuple[str, ...] = ("open", "allowlist", "none")
MEMORY_SCOPES: Tuple[str, ...] = ("turn", "session", "user", "project")
PARALLEL_JOINS: Tuple[str, ...] = ("all", "first", "quorum")
ORCHESTRATOR_STRATEGIES: Tuple[str, ...] = ("planner", "router", "supervisor")
GUARDRAIL_TYPES: Tuple[str, ...] = ("policy", "schema", "pii", "injection")
MODEL_HOSTING: Tuple[str, ...] = ("vendor-api", "cloud-marketplace", "local")
ROUTER_STRATEGIES: Tuple[str, ...] = ("route", "cascade", "fallback")
STEP_STATUSES: Tuple[str, ...] = ("ok", "error", "retried", "skipped")
CONNECTOR_MODES: Tuple[str, ...] = ("parallel", "async")

# --------------------------------------------------------------------------
# Connectors
# --------------------------------------------------------------------------

CONNECTOR_KINDS: Tuple[str, ...] = (
    "sequence", "delegate", "handoff", "return", "invoke", "read", "write",
    "read-write", "message", "produces", "runs-on",
)

#: text arrow -> connector kind. ``..>`` is resolved to read or write later.
ARROWS: Dict[str, str] = {
    "->": "sequence",
    "=>": "delegate",
    "=>>": "handoff",
    "<=": "return",
    "~>": "invoke",
    "..>": "read/write",
    "-->": "message",
}

#: connector kind -> text arrow (read and write both print as ``..>``)
KIND_TO_ARROW: Dict[str, str] = {
    "sequence": "->",
    "delegate": "=>",
    "handoff": "=>>",
    "return": "<=",
    "invoke": "~>",
    "read": "..>",
    "write": "..>",
    "message": "-->",
}

#: Connector kinds that only exist as declaration clauses.
CLAUSE_CONNECTORS: Dict[str, str] = {
    "runs-on": "on",
    "read": "reads",
    "write": "writes",
    "read-write": "readwrites",
    "produces": "produces",
}

# --------------------------------------------------------------------------
# Linter families (docs/model.md section 6)
# --------------------------------------------------------------------------

ACTOR_KINDS: FrozenSet[str] = frozenset({"agent", "orchestrator", "subagent", "human", "external-system"})
REASONING_KINDS: FrozenSet[str] = frozenset({"agent", "orchestrator", "subagent", "evaluator", "model-call"})
CAPABILITY_KINDS: FrozenSet[str] = frozenset(
    {"tool", "mcp-server", "skill", "code-execution", "retrieval", "model-call"}
)
CONTEXT_KINDS: FrozenSet[str] = frozenset({"system-prompt", "few-shot", "memory", "knowledge-source", "artifact"})
CONTAINER_KINDS: FrozenSet[str] = frozenset({"environment", "trust-boundary", "group", "context-window"})
EVENT_KINDS: FrozenSet[str] = frozenset({"start", "intermediate", "end", "error"})
CONTROL_KINDS: FrozenSet[str] = frozenset({"decision", "parallel", "guardrail", "approval", "evaluator"})
FLOW_KINDS: FrozenSet[str] = EVENT_KINDS | ACTOR_KINDS | CONTROL_KINDS
FLOW_CONNECTORS: FrozenSet[str] = frozenset({"sequence", "delegate", "handoff", "message", "return"})
MODEL_KINDS: FrozenSet[str] = frozenset({"model", "model-router"})

#: Kinds whose ``..>`` arrows read *from* them.
READ_SOURCE_KINDS: FrozenSet[str] = CONTEXT_KINDS | {"skill"}

TOOL_PROVIDERS: Tuple[str, ...] = ("builtin", "mcp", "api", "custom")
HOOK_EVENTS: Tuple[str, ...] = ("session-start", "user-prompt", "pre-tool", "post-tool", "pre-response", "stop",
                                "subagent-stop", "pre-compact", "notification")
HOOK_EFFECTS: Tuple[str, ...] = ("block", "modify", "inject", "allow", "log")

ERROR_RULES: FrozenSet[str] = frozenset({"W1", "W2", "W3", "W4", "W5", "W6", "W7"})


def rule_severity(rule: str) -> str:
    return "error" if rule in ERROR_RULES else "warning"
