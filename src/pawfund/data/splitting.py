"""Deterministic group-aware splitting with explicit leakage assertions."""

from __future__ import annotations

import hashlib
import json
import random
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class GroupSplit:
    train_indices: tuple[int, ...]
    validation_indices: tuple[int, ...]
    train_groups: frozenset[str]
    validation_groups: frozenset[str]
    split_sha256: str


def assert_group_disjoint(
    train_groups: Sequence[str] | set[str] | frozenset[str],
    validation_groups: Sequence[str] | set[str] | frozenset[str],
) -> None:
    """Raise when any leakage group appears in both partitions."""
    overlap = set(train_groups).intersection(validation_groups)
    if overlap:
        raise ValueError(f"Group leakage detected across partitions: {sorted(overlap)}")


def group_train_validation_split(
    records: Sequence[Mapping[str, Any]],
    *,
    group_column: str,
    validation_fraction: float = 0.2,
    seed: int = 42,
) -> GroupSplit:
    """Assign entire groups to deterministic train/validation partitions.

    A seeded shuffle determines group order. The split targets a row fraction while
    ensuring both partitions contain at least one group. It is not target-stratified.
    """
    if not records:
        raise ValueError("records must not be empty")
    if not 0.0 < validation_fraction < 1.0:
        raise ValueError("validation_fraction must be between 0 and 1 exclusive")
    if isinstance(seed, bool) or not isinstance(seed, int) or seed < 0:
        raise ValueError("seed must be a non-negative integer")

    group_rows: dict[str, list[int]] = {}
    for index, record in enumerate(records):
        raw_group = record.get(group_column)
        if raw_group is None or not str(raw_group).strip():
            raise ValueError(f"record at index {index} has an empty group")
        group_rows.setdefault(str(raw_group).strip(), []).append(index)
    if len(group_rows) < 2:
        raise ValueError("at least two distinct groups are required for a split")

    groups = list(group_rows)
    random.Random(seed).shuffle(groups)
    target_rows = len(records) * validation_fraction
    validation: list[str] = []
    validation_size = 0
    for group in groups:
        if len(validation) == len(groups) - 1:
            break
        if not validation or abs(validation_size + len(group_rows[group]) - target_rows) <= abs(
            validation_size - target_rows
        ):
            validation.append(group)
            validation_size += len(group_rows[group])

    validation_set = set(validation)
    train_groups = frozenset(set(group_rows) - validation_set)
    validation_groups = frozenset(validation_set)
    assert_group_disjoint(train_groups, validation_groups)
    train_indices = tuple(
        i for i, row in enumerate(records) if str(row[group_column]).strip() in train_groups
    )
    validation_indices = tuple(
        i for i, row in enumerate(records) if str(row[group_column]).strip() in validation_groups
    )
    if not train_indices or not validation_indices:
        raise AssertionError("split must produce non-empty partitions")
    payload = {
        "seed": seed,
        "group_column": group_column,
        "train_indices": train_indices,
        "validation_indices": validation_indices,
    }
    split_hash = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return GroupSplit(
        train_indices, validation_indices, train_groups, validation_groups, split_hash
    )
