"""The AMN v0.2 catalogue: element kinds, text keywords, connector kinds, enums.

Everything here comes from ``docs/model.md`` (the normative model reference)
and mirrors ``packages/js/src/catalogue.js``. Other modules import these
tables rather than repeating kind names.
"""

from __future__ import annotations

from typing import Any, Dict, FrozenSet, List, Optional, Tuple

AMN_VERSION = "0.2"

#: Full name and public home of the notation. Exported pages link here.
AMN_NAME = "AMN (Agent Modelling Notation)"
SITE_URL = "https://amn-spec.org"

# --------------------------------------------------------------------------
# Element kinds
# --------------------------------------------------------------------------

#: kind -> family
ELEMENT_FAMILIES: Dict[str, str] = {
    "agent": "actor",
    "human": "actor",
    "external-system": "actor",
    "tool": "capability",
    "mcp-server": "capability",
    "model-call": "capability",
    "prompt": "context",
    "skill": "context",
    "store": "context",
    "artifact": "context",
    "decision": "control",
    "gate": "control",
    "hook": "control",
    "start": "event",
    "end": "event",
    "environment": "environment",
    "gateway": "model",
    "model": "model",
}

ELEMENT_KINDS: FrozenSet[str] = frozenset(ELEMENT_FAMILIES)

#: text keyword -> kind
KEYWORD_TO_KIND: Dict[str, str] = {
    "agent": "agent",
    "human": "human",
    "system": "external-system",
    "tool": "tool",
    "mcp": "mcp-server",
    "modelcall": "model-call",
    "prompt": "prompt",
    "skill": "skill",
    "store": "store",
    "artifact": "artifact",
    "decision": "decision",
    "gate": "gate",
    "hook": "hook",
    "start": "start",
    "end": "end",
    "env": "environment",
    "gateway": "gateway",
    "model": "model",
}

#: kind -> text keyword
KIND_TO_KEYWORD: Dict[str, str] = {v: k for k, v in KEYWORD_TO_KIND.items()}

#: Keywords that declare a plain element with ``<keyword> <id> ["Label"] clauses``.
PLAIN_DECLARATION_KEYWORDS: FrozenSet[str] = frozenset(
    {"agent", "human", "system", "tool", "mcp", "modelcall", "prompt", "skill", "store", "artifact",
     "decision", "gate", "hook", "gateway"}
)

#: Keywords that open a container block.
CONTAINER_KEYWORDS: FrozenSet[str] = frozenset({"env"})

#: Keywords only valid inside ``models { }``.
MODEL_KEYWORDS: FrozenSet[str] = frozenset({"model"})

#: Event keywords with their own statement forms.
EVENT_KEYWORDS: FrozenSet[str] = frozenset({"start", "end"})

#: Clause keywords. A line starting with one of these continues the
#: declaration on the line before it.
CONTINUATION_KEYWORDS: FrozenSet[str] = frozenset({"on", "reads", "writes", "readwrites", "tools", "loop", "via"})
CLAUSE_KEYWORDS: FrozenSet[str] = CONTINUATION_KEYWORDS | {"at"}

#: v0.1 keywords that v0.2 removed, with what to write instead.
REMOVED_KEYWORDS: Dict[str, str] = {
    "orchestrator": "write 'agent'; the delegate arrows show that it routes work",
    "subagent": "write 'agent'; an agent that something delegates to is drawn dashed",
    "exec": "write 'tool \u2026 side=write provider=builtin'",
    "retrieval": "write 'tool \u2026 side=read'",
    "fewshot": "write 'prompt'",
    "memory": "write 'store'",
    "knowledge": "write 'store'",
    "guardrail": "write 'gate \u2026 by=code' or 'gate \u2026 by=model'",
    "approval": "write 'gate' (a person approves by default)",
    "evaluator": "write a 'modelcall' followed by a 'decision'",
    "parallel": "delegate to several agents ('a => b, c') or use a fan-out count ('a =>[3] b')",
    "boundary": "write 'env third-party { \u2026 }' or add trust=third-party to an env",
    "group": "groups were removed; use an env, or leave the elements ungrouped",
    "window": "context windows were removed; list what an agent reads with reads",
    "wait": "wait events were removed; use a gate or a decision",
    "error": "error events were removed; draw a labelled branch to 'end failed'",
    "profile": "profiles were removed in v0.2",
    "router": "write a 'model' and list fallbacks with 'on a, b'",
}

#: Old view names, for a helpful header error.
OLD_VIEWS: Tuple[str, ...] = ("structure", "flow", "context", "deployment")


def resolve_kind_name(word: str) -> Optional[str]:
    """Map a text keyword *or* a kind name to a core kind, else ``None``."""
    if word in ELEMENT_KINDS:
        return word
    if word in KEYWORD_TO_KIND:
        return KEYWORD_TO_KIND[word]
    return None


# --------------------------------------------------------------------------
# Enumerations
# --------------------------------------------------------------------------

START_TRIGGERS: Tuple[str, ...] = ("human", "a2a", "mcp", "parent", "schedule", "event", "api")
START_TRIGGER_ALIASES: Dict[str, str] = {"webhook": "event", "spawn": "parent"}

END_OUTCOMES: Tuple[str, ...] = ("returned", "artifact", "handoff", "escalated", "failed", "silent")
END_OUTCOME_ALIASES: Dict[str, str] = {"result": "returned"}

ENV_KINDS: Tuple[str, ...] = ("developer-machine", "sandbox", "vendor-hosted", "self-hosted", "client-device")
ENV_KIND_ALIASES: Dict[str, str] = {"client": "client-device"}

TRUST_LEVELS: Tuple[str, ...] = ("internal", "third-party", "untrusted")
SIDES: Tuple[str, ...] = ("read", "write", "irreversible")
SIDE_RANK: Dict[str, int] = {"read": 1, "write": 2, "irreversible": 3}
TOOL_PROVIDERS: Tuple[str, ...] = ("builtin", "mcp", "api", "custom")
GATE_BY: Tuple[str, ...] = ("human", "code", "model")
HOOK_EVENTS: Tuple[str, ...] = ("session-start", "user-prompt", "pre-tool", "post-tool", "pre-response", "stop",
                                "subagent-stop", "pre-compact", "notification")
HOOK_EFFECTS: Tuple[str, ...] = ("block", "modify", "inject", "allow", "log")
EGRESS: Tuple[str, ...] = ("open", "allowlist", "none")
STORE_SCOPES: Tuple[str, ...] = ("turn", "session", "user", "project", "shared")
# What a store holds; memory and knowledge get their own glyph, the rest a plain cylinder.
STORE_TYPES: Tuple[str, ...] = ("memory", "knowledge", "database", "files")
# What a tool does, where it matters for review; absent means an ordinary tool.
TOOL_TYPES: Tuple[str, ...] = ("code", "computer")
# Kinds that can carry ``untrusted: true``: the places text written by outsiders gets in.
UNTRUSTED_KINDS: FrozenSet[str] = frozenset({"start", "tool", "mcp-server", "store", "external-system"})

#: Kinds that can carry a cap on turns (``maxTurns``) and on spend (``budget``).
CAP_KINDS: FrozenSet[str] = frozenset({"agent", "environment"})

# What an agent or an end says about itself (``gets``, ``does``, ``gives``), by the kinds that can carry it.
BRIEF_KINDS: Dict[str, Tuple[str, ...]] = {"agent": ("gets", "does", "gives"), "end": ("gives",)}
# How much of its own context a caller passes to the agent it delegates to.
CONTEXT_MODES: Tuple[str, ...] = ("full", "brief")
#: Connector kinds that can carry ``order``, the caller's intended order (a sequence only beside numbered calls).
ORDER_KINDS: FrozenSet[str] = frozenset({"sequence", "delegate", "invoke"})
MODEL_HOSTING: Tuple[str, ...] = ("vendor-api", "cloud-marketplace", "local")
STEP_STATUSES: Tuple[str, ...] = ("ok", "error", "retried", "skipped")

# --------------------------------------------------------------------------
# Connectors
# --------------------------------------------------------------------------

CONNECTOR_KINDS: Tuple[str, ...] = ("sequence", "delegate", "invoke", "read", "write", "read-write")

#: text arrow -> connector kind. ``..>`` is resolved to read or write later;
#: ``=>>`` is a delegate that does not return (``returns: false``).
ARROWS: Dict[str, str] = {
    "->": "sequence",
    "=>": "delegate",
    "=>>": "delegate",
    "~>": "invoke",
    "..>": "read/write",
}

#: connector kind -> text arrow (read and write both print as ``..>``)
KIND_TO_ARROW: Dict[str, str] = {
    "sequence": "->",
    "delegate": "=>",
    "invoke": "~>",
    "read": "..>",
    "write": "..>",
}

#: Connector kinds that are written as declaration clauses.
CLAUSE_CONNECTORS: Dict[str, str] = {
    "read": "reads",
    "write": "writes",
    "read-write": "readwrites",
}

# --------------------------------------------------------------------------
# Linter families (docs/model.md)
# --------------------------------------------------------------------------

ACTOR_KINDS: FrozenSet[str] = frozenset({"agent", "human", "external-system"})
#: Kinds that call a model and so must name one. Gates with ``by=model`` count too.
REASONING_KINDS: FrozenSet[str] = frozenset({"agent", "model-call"})
CAPABILITY_KINDS: FrozenSet[str] = frozenset({"tool", "mcp-server", "model-call"})
CONTEXT_KINDS: FrozenSet[str] = frozenset({"prompt", "skill", "store", "artifact"})
CONTAINER_KINDS: FrozenSet[str] = frozenset({"environment"})
EVENT_KINDS: FrozenSet[str] = frozenset({"start", "end"})
CONTROL_KINDS: FrozenSet[str] = frozenset({"decision", "gate", "hook"})
FLOW_KINDS: FrozenSet[str] = EVENT_KINDS | ACTOR_KINDS | {"decision", "gate"}
FLOW_CONNECTORS: FrozenSet[str] = frozenset({"sequence", "delegate"})
MODEL_KINDS: FrozenSet[str] = frozenset({"gateway", "model"})

#: Kinds whose ``..>`` arrows read *from* them.
READ_SOURCE_KINDS: FrozenSet[str] = CONTEXT_KINDS

#: The lint rules, in report order. ``invalid`` is the only error.
RULES: Tuple[str, ...] = (
    "invalid", "flow-complete", "return-stated", "gate-reject-path", "unguarded-write", "direct-store-write",
    "tool-side-effect", "tool-provider", "model-stated", "environment-stated", "no-internet",
    "deterministic-no-model", "loop-limit",
)


def rule_severity(rule: str) -> str:
    return "error" if rule == "invalid" else "warning"


def models_of(element: Any) -> List[str]:
    """The models an element names in ``model`` (a string or a list), as a list."""
    if not isinstance(element, dict):
        return []
    m = element.get("model")
    if isinstance(m, str):
        return [m]
    if isinstance(m, list):
        return [x for x in m if isinstance(x, str)]
    return []


def gate_by(element: Dict[str, Any]) -> str:
    """Gate decider, defaulting to a person."""
    by = element.get("by")
    return by if isinstance(by, str) and by in GATE_BY else "human"


def is_deterministic(element: Any) -> bool:
    """Hooks, gates decided by code, and anything marked ``deterministic: true``."""
    if not isinstance(element, dict):
        return False
    k = element.get("kind")
    return k == "hook" or (k == "gate" and element.get("by") == "code") or element.get("deterministic") is True
