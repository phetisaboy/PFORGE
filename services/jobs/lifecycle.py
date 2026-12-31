"""Pure job lifecycle rules. Persistence and authorization belong to the caller."""
from enum import Enum
from typing import Literal


JOB_TYPES = (
    "document_review",
    "sarif_import",
    "report_generation",
    "domain_review",
)
JobType = Literal.__getitem__(JOB_TYPES)


class State(str, Enum):
    DRAFT = "draft"
    AWAITING_APPROVAL = "awaiting_approval"
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


TRANSITIONS = {
    State.DRAFT: {State.AWAITING_APPROVAL, State.CANCELLED},
    State.AWAITING_APPROVAL: {State.QUEUED, State.CANCELLED},
    State.QUEUED: {State.RUNNING, State.CANCELLED},
    State.RUNNING: {State.QUEUED, State.SUCCEEDED, State.FAILED, State.CANCELLED},
    State.SUCCEEDED: set(),
    State.FAILED: set(),
    State.CANCELLED: set(),
}


def transition(current: State, target: State) -> State:
    """Validate a state change without performing side effects."""
    if target not in TRANSITIONS[current]:
        raise ValueError(f"Invalid transition: {current.value} -> {target.value}")
    return target
