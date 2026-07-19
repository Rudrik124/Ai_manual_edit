"""
captions.py  –  Veytrix backend utility
Port of backend/Caption/test_build.cjs (the buildAss logic)

Generates ASS subtitle files from caption data + style config.
"""

import math


def _hex_to_ass_color(hex_str: str) -> str:
    """Convert #RRGGBB to ASS &H00BBGGRR& format."""
    if not hex_str or not hex_str.startswith("#"):
        return "&HFFFFFF&"
    clean = hex_str.lstrip("#")
    if len(clean) == 6:
        rr, gg, bb = clean[0:2], clean[2:4], clean[4:6]
        return f"&H00{bb}{gg}{rr}&"
    return "&HFFFFFF&"


def _hex_to_ass_color_alpha(hex_str: str, alpha_hex: str = "00") -> str:
    """Convert #RRGGBB + alpha byte to ASS &HaaBBGGRR& format."""
    if not hex_str or not hex_str.startswith("#"):
        return f"&H{alpha_hex}FFFFFF&"
    clean = hex_str.lstrip("#")
    if len(clean) == 6:
        rr, gg, bb = clean[0:2], clean[2:4], clean[4:6]
        return f"&H{alpha_hex}{bb}{gg}{rr}&"
    return f"&H{alpha_hex}FFFFFF&"


def _format_ass_time(time_secs: float) -> str:
    """Convert float seconds to ASS time format H:MM:SS.cs"""
    hrs  = int(time_secs // 3600)
    mins = int((time_secs % 3600) // 60)
    secs = int(time_secs % 60)
    cs   = int((time_secs % 1) * 100)
    return f"{hrs}:{mins:02d}:{secs:02d}.{cs:02d}"


def build_ass(
    captions: list[dict],
    style: dict | None = None,
    video_width: int = 1280,
    video_height: int = 720,
) -> str:
    """
    Generate a complete ASS subtitle file.

    Parameters
    ----------
    captions    : list of {"id", "text", "startTime", "endTime"}
    style       : dict with keys fontFamily, fontSize, color, bgEnabled,
                  bgColorHex, alignment, bold, italic, outline, posX, posY
    video_width : source video width (for PlayResX / position scaling)
    video_height: source video height

    Returns
    -------
    str : complete ASS file content
    """
    if style is None:
        style = {}

    font_name    = str(style.get("fontFamily", "Arial")).split(",")[0].strip().strip("'\"")
    font_size    = style.get("fontSize", 26)
    primary      = _hex_to_ass_color(style.get("color", "#FFFFFF"))
    bg_enabled   = bool(style.get("bgEnabled", False))
    back_color   = (
        _hex_to_ass_color_alpha(style.get("bgColorHex", "#000000"), "00")
        if bg_enabled else "&HFF000000&"
    )
    border_style = 3 if bg_enabled else 1
    bold         = -1 if style.get("bold", False) else 0
    italic_flag  = -1 if style.get("italic", False) else 0
    outline      = 2 if (style.get("outline", False) or bg_enabled) else 0
    shadow       = 0 if bg_enabled else 1

    align_map  = {"left": 4, "right": 6}
    alignment  = align_map.get(str(style.get("alignment", "center")), 5)

    play_res_x = video_width
    play_res_y = video_height
    pos_x      = float(style.get("posX", 50))
    pos_y      = float(style.get("posY", 80))
    x          = round((pos_x / 100) * play_res_x)
    y          = round((pos_y / 100) * play_res_y)

    header = (
        "[Script Info]\n"
        "ScriptType: v4.00+\n"
        f"PlayResX: {play_res_x}\n"
        f"PlayResY: {play_res_y}\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
        "OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
        "ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: CaptionStyle,{font_name},{font_size},{primary},"
        f"&H00FFFF00&,&H00000000&,{back_color},{bold},{italic_flag},"
        f"0,0,100,100,0,0,{border_style},{outline},{shadow},{alignment},10,10,10,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
    )

    dialogues = []
    for cap in captions:
        start = _format_ass_time(float(cap["startTime"]))
        end   = _format_ass_time(float(cap["endTime"]))
        text  = str(cap["text"]).replace("\r\n", "\\N").replace("\n", "\\N")
        dialogues.append(
            f"Dialogue: 0,{start},{end},CaptionStyle,,0,0,0,,{{\\pos({x},{y})}}{text}"
        )

    return "\n".join([header] + dialogues)
