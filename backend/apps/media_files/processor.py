"""Image EXIF/GPS stripping, optimization, thumbnailing, and safe video inspection."""
from __future__ import annotations

import io
import json
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class ProcessedImageResult:
    width: int | None
    height: int | None
    stripped_original_bytes: bytes | None
    optimized_bytes: bytes | None
    optimized_extension: str
    thumbnail_bytes: bytes | None
    thumbnail_extension: str
    exif_stripped: bool


@dataclass(frozen=True)
class VideoProbeResult:
    processor_available: bool
    width: int | None = None
    height: int | None = None
    duration_sec: int | None = None


def process_image_bytes(raw_bytes: bytes) -> ProcessedImageResult:
    """
    Verify image payload using Pillow, strip EXIF/GPS metadata completely
    from original + optimized + thumbnail variants, and produce WebP sizes.
    """
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return ProcessedImageResult(
            width=None,
            height=None,
            stripped_original_bytes=None,
            optimized_bytes=None,
            optimized_extension="webp",
            thumbnail_bytes=None,
            thumbnail_extension="webp",
            exif_stripped=False,
        )

    with Image.open(io.BytesIO(raw_bytes)) as check_img:
        orig_format = (check_img.format or "JPEG").upper()
        check_img.verify()

    with Image.open(io.BytesIO(raw_bytes)) as src_img:
        transposed = ImageOps.exif_transpose(src_img)
        if orig_format == "JPEG" and transposed.mode not in ("RGB", "L"):
            transposed = transposed.convert("RGB")
        elif transposed.mode not in ("RGB", "RGBA"):
            transposed = transposed.convert("RGB")
        width, height = transposed.size

        # Build clean copy without EXIF / GPS metadata
        clean_img = Image.new(transposed.mode, transposed.size)
        clean_img.paste(transposed)

        orig_buf = io.BytesIO()
        save_fmt = orig_format if orig_format in {"JPEG", "PNG", "WEBP"} else "JPEG"
        clean_img.save(orig_buf, format=save_fmt, quality=90 if save_fmt != "PNG" else None)

        opt_img = clean_img.copy()
        opt_img.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
        opt_buf = io.BytesIO()
        opt_img.save(opt_buf, format="WEBP", quality=82, method=4)

        thumb_img = clean_img.copy()
        thumb_img.thumbnail((480, 480), Image.Resampling.LANCZOS)
        thumb_buf = io.BytesIO()
        thumb_img.save(thumb_buf, format="WEBP", quality=78, method=4)

    return ProcessedImageResult(
        width=width,
        height=height,
        stripped_original_bytes=orig_buf.getvalue(),
        optimized_bytes=opt_buf.getvalue(),
        optimized_extension="webp",
        thumbnail_bytes=thumb_buf.getvalue(),
        thumbnail_extension="webp",
        exif_stripped=True,
    )


def probe_video_metadata(video_path: Path) -> VideoProbeResult:
    """Inspect video dimensions and duration using ffprobe if installed in container."""
    ffprobe_bin = shutil.which("ffprobe")
    if not ffprobe_bin:
        return VideoProbeResult(processor_available=False)

    try:
        proc = subprocess.run(
            [
                ffprobe_bin,
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(video_path),
            ],
            capture_output=True,
            text=True,
            timeout=15,
            shell=False,
            check=False,
        )
        if proc.returncode != 0:
            return VideoProbeResult(processor_available=True)

        info = json.loads(proc.stdout or "{}")
        streams = info.get("streams") or []
        v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
        raw_dur = (info.get("format") or {}).get("duration")
        duration = int(float(raw_dur)) if raw_dur is not None else None
        return VideoProbeResult(
            processor_available=True,
            width=v_stream.get("width"),
            height=v_stream.get("height"),
            duration_sec=duration,
        )
    except Exception:
        return VideoProbeResult(processor_available=True)
