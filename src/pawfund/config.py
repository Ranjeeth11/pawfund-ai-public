"""Strict JSON configuration loading for reproducible runs."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class RunConfig:
    """Configuration fields that affect dataset validation and splitting."""

    seed: int
    validation_fraction: float
    id_column: str
    group_column: str
    target_column: str


def load_config(path: str | Path) -> RunConfig:
    """Load a JSON run config and reject unknown, missing, or invalid values."""
    config_path = Path(path)
    with config_path.open(encoding="utf-8") as file:
        raw: Any = json.load(file)
    if not isinstance(raw, dict):
        raise ValueError("Configuration root must be a JSON object")

    expected = {"seed", "validation_fraction", "id_column", "group_column", "target_column"}
    missing = expected - raw.keys()
    unknown = raw.keys() - expected
    if missing or unknown:
        raise ValueError(
            f"Configuration keys invalid; missing={sorted(missing)}, unknown={sorted(unknown)}"
        )

    seed = raw["seed"]
    fraction = raw["validation_fraction"]
    if isinstance(seed, bool) or not isinstance(seed, int) or seed < 0:
        raise ValueError("seed must be a non-negative integer")
    if isinstance(fraction, bool) or not isinstance(fraction, int | float):
        raise ValueError("validation_fraction must be numeric")
    if not 0.0 < fraction < 1.0:
        raise ValueError("validation_fraction must be between 0 and 1 exclusive")
    columns: list[str] = []
    for key in ("id_column", "group_column", "target_column"):
        value = raw[key]
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{key} must be a non-empty string")
        columns.append(value.strip())
    if len(set(columns)) != len(columns):
        raise ValueError("id_column, group_column, and target_column must be distinct")
    return RunConfig(seed, float(fraction), *columns)
