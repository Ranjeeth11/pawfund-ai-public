"""Safe local image inspection for synthetic M0 fixtures."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, UnidentifiedImageError


def validate_image(path: str | Path, *, max_pixels: int = 20_000_000) -> tuple[bool, str | None]:
    """Verify a local image and reject unsupported, corrupt, or oversized input."""
    image_path = Path(path)
    if max_pixels < 1:
        raise ValueError("max_pixels must be positive")
    try:
        with Image.open(image_path) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                return False, f"unsupported image format: {image.format}"
            width, height = image.size
            if width < 1 or height < 1 or width * height > max_pixels:
                return False, "image dimensions are empty or exceed the pixel limit"
            image.verify()
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError, ValueError) as error:
        return False, f"invalid image: {error}"
    return True, None
