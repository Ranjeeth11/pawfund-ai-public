"""Small dependency-light regression metric helpers."""

from __future__ import annotations

import math
from collections.abc import Sequence


def _paired_values(y_true: Sequence[float], y_pred: Sequence[float]) -> list[tuple[float, float]]:
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have equal lengths")
    if not y_true:
        raise ValueError("metric inputs must not be empty")
    pairs = [
        (float(actual), float(predicted)) for actual, predicted in zip(y_true, y_pred, strict=False)
    ]
    if any(not math.isfinite(a) or not math.isfinite(p) for a, p in pairs):
        raise ValueError("metric inputs must contain only finite values")
    return pairs


def rmse(y_true: Sequence[float], y_pred: Sequence[float]) -> float:
    """Root mean squared error."""
    pairs = _paired_values(y_true, y_pred)
    return math.sqrt(sum((a - p) ** 2 for a, p in pairs) / len(pairs))


def mae(y_true: Sequence[float], y_pred: Sequence[float]) -> float:
    """Mean absolute error."""
    pairs = _paired_values(y_true, y_pred)
    return sum(abs(a - p) for a, p in pairs) / len(pairs)


def _average_ranks(values: Sequence[float]) -> list[float]:
    ordered = sorted(enumerate(values), key=lambda pair: pair[1])
    ranks = [0.0] * len(values)
    cursor = 0
    while cursor < len(ordered):
        end = cursor + 1
        while end < len(ordered) and ordered[end][1] == ordered[cursor][1]:
            end += 1
        rank = ((cursor + 1) + end) / 2
        for position in range(cursor, end):
            ranks[ordered[position][0]] = rank
        cursor = end
    return ranks


def spearman(y_true: Sequence[float], y_pred: Sequence[float]) -> float | None:
    """Spearman rank correlation with average ranks for ties.

    Returns ``None`` when either rank vector is constant, where correlation is
    undefined. This is a validation utility, not a model-performance claim.
    """
    pairs = _paired_values(y_true, y_pred)
    actual_ranks = _average_ranks([a for a, _ in pairs])
    predicted_ranks = _average_ranks([p for _, p in pairs])
    n = len(pairs)
    mean_a = sum(actual_ranks) / n
    mean_p = sum(predicted_ranks) / n
    covariance = sum(
        (a - mean_a) * (p - mean_p) for a, p in zip(actual_ranks, predicted_ranks, strict=False)
    )
    variance_a = sum((a - mean_a) ** 2 for a in actual_ranks)
    variance_p = sum((p - mean_p) ** 2 for p in predicted_ranks)
    if variance_a == 0.0 or variance_p == 0.0:
        return None
    return covariance / math.sqrt(variance_a * variance_p)
