"""
aspect_ratio.py  –  Veytrix backend utility
Port of backend/AspectRatio/Aspectratio.js

FFmpeg filter generation for crop / pad to a target aspect ratio.
"""

import math
from typing import Union


PRESETS: dict[str, tuple[int, int]] = {
    "16:9":  (16, 9),
    "9:16":  (9, 16),
    "4:3":   (4, 3),
    "3:4":   (3, 4),
    "1:1":   (1, 1),
    "4:5":   (4, 5),
    "21:9":  (21, 9),
}


def parse_ratio(ratio_str: str) -> float:
    """Parse a ratio string like '16:9' into a decimal float."""
    if not isinstance(ratio_str, str):
        raise TypeError(f"Expected a ratio string, got {type(ratio_str).__name__}")
    parts = ratio_str.split(":")
    if len(parts) != 2:
        raise ValueError(f'Invalid ratio format: "{ratio_str}". Expected "W:H".')
    try:
        w, h = float(parts[0]), float(parts[1])
    except ValueError:
        raise ValueError(f'Invalid ratio values: "{ratio_str}".')
    if not w or not h:
        raise ValueError(f'Invalid ratio values: "{ratio_str}".')
    return w / h


def build_crop_filter(
    src_width: int,
    src_height: int,
    target_ratio: Union[str, float],
) -> dict:
    """
    Build an FFmpeg `crop` filter that crops the video to the target aspect
    ratio without scaling (preserves original resolution).

    Returns: {"filter": str, "outWidth": int, "outHeight": int}
    """
    ratio = parse_ratio(target_ratio) if isinstance(target_ratio, str) else float(target_ratio)
    src_ratio = src_width / src_height

    if src_ratio > ratio:
        # Source is wider — crop sides
        out_height = src_height
        out_width  = math.floor(src_height * ratio)
        out_width  -= out_width % 2          # ensure even for codec
    else:
        # Source is taller — crop top/bottom
        out_width  = src_width
        out_height = math.floor(src_width / ratio)
        out_height -= out_height % 2

    x = math.floor((src_width  - out_width)  / 2)
    y = math.floor((src_height - out_height) / 2)

    return {
        "filter":    f"crop={out_width}:{out_height}:{x}:{y}",
        "outWidth":  out_width,
        "outHeight": out_height,
    }


def build_pad_filter(
    src_width: int,
    src_height: int,
    target_ratio: Union[str, float],
    pad_color: str = "black",
) -> dict:
    """
    Build an FFmpeg `scale` + `pad` filter that fits the video inside the target
    ratio by adding letterbox / pillarbox bars.

    Returns: {"filter": str, "outWidth": int, "outHeight": int}
    """
    ratio = parse_ratio(target_ratio) if isinstance(target_ratio, str) else float(target_ratio)
    src_ratio = src_width / src_height

    if src_ratio > ratio:
        # Source wider than target — fit by width, pad top/bottom
        scale_w = src_width
        scale_h = math.floor(src_width / ratio)
        scale_h = scale_h if scale_h % 2 == 0 else scale_h + 1
    else:
        # Source taller — fit by height, pad sides
        scale_h = src_height
        scale_w = math.floor(src_height * ratio)
        scale_w = scale_w if scale_w % 2 == 0 else scale_w + 1

    pad_x = math.floor((scale_w - src_width)  / 2)
    pad_y = math.floor((scale_h - src_height) / 2)

    flt = (
        f"scale={src_width}:{src_height},"
        f"pad={scale_w}:{scale_h}:{pad_x}:{pad_y}:{pad_color}"
    )

    return {"filter": flt, "outWidth": scale_w, "outHeight": scale_h}


def get_supported_presets() -> list[str]:
    """Return list of all supported preset ratio strings."""
    return list(PRESETS.keys())


def is_preset(ratio_str: str) -> bool:
    """Validate whether a ratio string is a known preset."""
    return ratio_str in PRESETS
