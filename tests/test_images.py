from PIL import Image

from pawfund.data.images import validate_image


def test_validates_synthetic_rgb_image(fixture_dir):
    assert validate_image(fixture_dir / "synthetic_rgb.png") == (True, None)


def test_rejects_synthetic_invalid_image(fixture_dir):
    valid, reason = validate_image(fixture_dir / "synthetic_invalid_image.bin")
    assert not valid
    assert reason and reason.startswith("invalid image:")


def test_rejects_oversized_and_bad_limit(tmp_path):
    path = tmp_path / "large.png"
    Image.new("RGB", (20, 20), "red").save(path)
    valid, reason = validate_image(path, max_pixels=100)
    assert not valid
    assert "pixel limit" in reason
    try:
        validate_image(path, max_pixels=0)
    except ValueError as error:
        assert "positive" in str(error)
    else:
        raise AssertionError("non-positive pixel limit should fail")
