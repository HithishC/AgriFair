"""Validated, persistent image storage for farmer supplied marketplace photos."""

from io import BytesIO
import os
from pathlib import Path
import re
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError


MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
MAX_IMAGE_EDGE = 1800
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
IMAGE_REF_PATTERN = re.compile(r"^[0-9a-f]{32}\.webp$")
DEFAULT_UPLOAD_DIR = Path(__file__).resolve().parents[2] / "data" / "uploads"


class MediaError(ValueError):
    pass


def image_directory() -> Path:
    return Path(os.environ.get("AGRIFAIR_UPLOAD_DIR", DEFAULT_UPLOAD_DIR)).resolve()


def save_image(content: bytes) -> str:
    if not content:
        raise MediaError("Choose an image file to upload.")
    if len(content) > MAX_IMAGE_BYTES:
        raise MediaError("Images must be 8 MB or smaller.")
    try:
        with Image.open(BytesIO(content)) as source:
            image_format = (source.format or "").upper()
            if image_format not in ALLOWED_FORMATS:
                raise MediaError("Use a JPG, JPEG, PNG or WEBP image.")
            width, height = source.size
            if width < 1 or height < 1 or width * height > MAX_IMAGE_PIXELS:
                raise MediaError("The image dimensions are too large to process safely.")
            source.verify()
        with Image.open(BytesIO(content)) as source:
            image = ImageOps.exif_transpose(source)
            image.thumbnail((MAX_IMAGE_EDGE, MAX_IMAGE_EDGE), Image.Resampling.LANCZOS)
            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            output = BytesIO()
            image.save(output, format="WEBP", quality=84, method=6)
    except MediaError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise MediaError("The uploaded file is not a valid supported image.") from error

    filename = f"{uuid4().hex}.webp"
    directory = image_directory()
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / filename).open("xb") as stored:
        stored.write(output.getvalue())
    return f"/media/{filename}"


def image_path(image_ref: str) -> Path | None:
    filename = image_ref.removeprefix("/media/")
    if not IMAGE_REF_PATTERN.fullmatch(filename):
        return None
    path = image_directory() / filename
    return path if path.is_file() else None


def delete_image(image_ref: str | None) -> None:
    if not image_ref:
        return
    path = image_path(image_ref)
    if path:
        path.unlink(missing_ok=True)
