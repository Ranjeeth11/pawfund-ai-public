"""Schema validation for generic tabular model inputs."""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class DatasetSchema:
    id_column: str
    group_column: str
    target_column: str
    required_columns: tuple[str, ...]
    allow_missing_target: bool = True
    target_min: float | None = None
    target_max: float | None = None


@dataclass(frozen=True)
class ValidationIssue:
    row_number: int
    column: str
    message: str


@dataclass(frozen=True)
class ValidationReport:
    row_count: int
    valid: bool
    issues: tuple[ValidationIssue, ...]
    missing_target_count: int


def validate_records(
    records: Iterable[Mapping[str, Any]], schema: DatasetSchema
) -> ValidationReport:
    """Validate required fields, unique IDs, groups, and finite target values.

    Missing target values can be explicitly permitted for audit fixtures. They are
    counted and never coerced to zero. All issues are returned for review.
    """
    rows = list(records)
    issues: list[ValidationIssue] = []
    seen_ids: set[str] = set()
    missing_targets = 0
    columns = set(schema.required_columns) | {
        schema.id_column,
        schema.group_column,
        schema.target_column,
    }
    for row_number, row in enumerate(rows, start=1):
        for column in sorted(columns):
            if column not in row:
                issues.append(ValidationIssue(row_number, column, "required column is absent"))
        raw_id = row.get(schema.id_column)
        if raw_id is not None and str(raw_id).strip():
            normalized_id = str(raw_id).strip()
            if normalized_id in seen_ids:
                issues.append(ValidationIssue(row_number, schema.id_column, "duplicate record ID"))
            seen_ids.add(normalized_id)
        else:
            issues.append(ValidationIssue(row_number, schema.id_column, "record ID is missing"))

        group = row.get(schema.group_column)
        if group is None or not str(group).strip():
            issues.append(ValidationIssue(row_number, schema.group_column, "group ID is missing"))

        target = row.get(schema.target_column)
        if target is None or (isinstance(target, str) and not target.strip()):
            missing_targets += 1
            if not schema.allow_missing_target:
                issues.append(
                    ValidationIssue(row_number, schema.target_column, "target is missing")
                )
            continue
        try:
            numeric_target = float(target)
        except (TypeError, ValueError, OverflowError):
            issues.append(
                ValidationIssue(row_number, schema.target_column, "target is not numeric")
            )
            continue
        if not math.isfinite(numeric_target):
            issues.append(ValidationIssue(row_number, schema.target_column, "target is not finite"))
        if schema.target_min is not None and numeric_target < schema.target_min:
            issues.append(
                ValidationIssue(row_number, schema.target_column, "target is below allowed minimum")
            )
        if schema.target_max is not None and numeric_target > schema.target_max:
            issues.append(
                ValidationIssue(row_number, schema.target_column, "target is above allowed maximum")
            )

    return ValidationReport(len(rows), not issues, tuple(issues), missing_targets)
