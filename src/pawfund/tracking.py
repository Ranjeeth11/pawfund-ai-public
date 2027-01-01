"""Reproducible experiment metadata and local JSON result records."""

from __future__ import annotations

import json
import math
import platform
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


def build_run_record(
    *,
    experiment_id: str,
    config: Mapping[str, Any],
    split_sha256: str,
    method: str = "not-run",
    decision: str = "pending",
    license_status: str = "not-applicable-synthetic",
    commit: str | None = None,
    data_version: str = "synthetic-m0",
    metrics: Mapping[str, float | None] | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    """Build metadata without implying that unmeasured values were observed."""
    for field_name, field_value in (
        ("experiment_id", experiment_id),
        ("method", method),
        ("decision", decision),
        ("license_status", license_status),
    ):
        if not field_value.strip():
            raise ValueError(f"{field_name} must not be empty")
    if len(split_sha256) != 64 or any(char not in "0123456789abcdef" for char in split_sha256):
        raise ValueError("split_sha256 must be a lowercase SHA256 hex digest")
    metric_values = dict(metrics or {})
    for name, value in metric_values.items():
        if value is not None:
            if not isinstance(value, int | float) or isinstance(value, bool):
                raise ValueError(f"metric {name!r} must be numeric or null")
            if not math.isfinite(value):
                raise ValueError(f"metric {name!r} must be finite or null")
    return {
        "experiment_id": experiment_id,
        "method": method,
        "decision": decision,
        "license_status": license_status,
        "commit": commit,
        "split_sha256": split_sha256,
        "seed": seed,
        "data_version": data_version,
        "config": dict(config),
        "metrics": metric_values,
        "cost": {"gpu_hours": None, "additional_spend_inr": 0},
        "timing_seconds": None,
        "outputs": [],
        "python_version": platform.python_version(),
        "created_at_utc": datetime.now(UTC).isoformat(),
    }


def write_run_record(record: Mapping[str, Any], path: str | Path) -> None:
    """Write a JSON record atomically to a local path."""
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    temporary.write_text(
        json.dumps(record, indent=2, sort_keys=True, allow_nan=False) + "\n", encoding="utf-8"
    )
    temporary.replace(destination)
