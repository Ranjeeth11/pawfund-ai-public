import pytest

from pawfund.data.splitting import assert_group_disjoint, group_train_validation_split


def test_group_split_is_reproducible_and_has_no_duplicate_leakage():
    rows = [
        {"id": "1", "group": "duplicate", "target": 1},
        {"id": "2", "group": "duplicate", "target": 1},
        *[{"id": str(i), "group": f"group-{i}", "target": i} for i in range(3, 13)],
    ]
    first = group_train_validation_split(rows, group_column="group", seed=42)
    second = group_train_validation_split(rows, group_column="group", seed=42)
    assert first == second
    assert first.train_indices and first.validation_indices
    assert first.split_sha256 == second.split_sha256
    assert first.train_groups.isdisjoint(first.validation_groups)
    assert {rows[i]["group"] for i in first.train_indices} == first.train_groups
    assert {rows[i]["group"] for i in first.validation_indices} == first.validation_groups


def test_seed_changes_split_for_nontrivial_dataset():
    rows = [{"group": f"g{i}"} for i in range(20)]
    first = group_train_validation_split(rows, group_column="group", seed=1)
    second = group_train_validation_split(rows, group_column="group", seed=2)
    assert first.split_sha256 != second.split_sha256


def test_disjoint_assertion_identifies_leakage():
    with pytest.raises(ValueError, match="leakage"):
        assert_group_disjoint({"a", "shared"}, {"shared", "b"})


@pytest.mark.parametrize(
    "kwargs", [{"validation_fraction": 0}, {"validation_fraction": 1}, {"seed": -1}]
)
def test_split_rejects_invalid_settings(kwargs):
    with pytest.raises(ValueError):
        group_train_validation_split(
            [{"group": "a"}, {"group": "b"}], group_column="group", **kwargs
        )


def test_split_rejects_missing_or_single_groups():
    with pytest.raises(ValueError, match="empty group"):
        group_train_validation_split([{"group": "a"}, {"group": ""}], group_column="group")
    with pytest.raises(ValueError, match="at least two"):
        group_train_validation_split([{"group": "a"}], group_column="group")


def test_split_normalizes_group_whitespace_and_requires_integer_seed():
    rows = [{"group": " shared "}, {"group": "shared"}, {"group": "other"}]
    split = group_train_validation_split(rows, group_column="group", seed=42)
    assert split.train_groups.isdisjoint(split.validation_groups)
    assert sum(index in split.train_indices for index in (0, 1)) in (0, 2)
    with pytest.raises(ValueError, match="non-negative integer"):
        group_train_validation_split(rows, group_column="group", seed=2.5)
