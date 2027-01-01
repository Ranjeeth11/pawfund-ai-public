import math

import pytest

from pawfund.evaluation.metrics import mae, rmse, spearman


def test_metric_known_values():
    assert rmse([1, 2, 3], [1, 4, 3]) == pytest.approx(math.sqrt(4 / 3))
    assert mae([1, 2, 3], [1, 4, 3]) == pytest.approx(2 / 3)
    assert spearman([1, 2, 3], [10, 20, 30]) == pytest.approx(1.0)
    assert spearman([1, 2, 3], [30, 20, 10]) == pytest.approx(-1.0)


def test_spearman_uses_average_ranks_for_ties():
    assert spearman([1, 1, 2, 3], [2, 2, 1, 3]) == pytest.approx(1 / 3)


def test_spearman_returns_none_for_constant_vector():
    assert spearman([1, 1], [4, 5]) is None


@pytest.mark.parametrize("metric", [rmse, mae, spearman])
def test_metrics_reject_invalid_pairs(metric):
    with pytest.raises(ValueError):
        metric([], [])
    with pytest.raises(ValueError, match="equal lengths"):
        metric([1], [1, 2])
    with pytest.raises(ValueError, match="finite"):
        metric([1, float("nan")], [1, 2])
