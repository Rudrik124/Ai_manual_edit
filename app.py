"""
app.py  –  Veytrix AI Video Engine  –  Python / Flask server
Replaces the Node.js backend.  Requires: flask, flask-cors, python-dotenv
Run:  python app.py
"""

import os
import json
import math
import subprocess
import tempfile
import shutil
from pathlib import Path
from dotenv import load_dotenv
from flask import Flask, request, jsonify, send_file, abort
from flask_cors import CORS
from command_agent import parse_command
from agent_registry import get_registry, reload_registry

load_dotenv()

app = Flask(__name__)
CORS(app)   # Allow requests from the Vite dev-server

PORT = int(os.getenv("PORT", 4000))
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads"))
OUTPUT_DIR = Path(os.getenv("OUTPUT_DIR", "./outputs"))

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


# ─────────────────────────────────────────────────────────────
#  ASPECT-RATIO UTILITIES  (ported from Aspectratio.js)
# ─────────────────────────────────────────────────────────────

PRESETS = {
    "16:9":  (16, 9),
    "9:16":  (9, 16),
    "4:3":   (4, 3),
    "3:4":   (3, 4),
    "1:1":   (1, 1),
    "4:5":   (4, 5),
    "21:9":  (21, 9),
}


def parse_ratio(ratio_str: str) -> float:
    """Parse a ratio string like '16:9' into a decimal."""
    if not isinstance(ratio_str, str):
        raise TypeError(f"Expected a ratio string, got {type(ratio_str)}")
    parts = ratio_str.split(":")
    if len(parts) != 2:
        raise ValueError(f'Invalid ratio format: "{ratio_str}". Expected "W:H".')
    w, h = float(parts[0]), float(parts[1])
    if not w or not h:
        raise ValueError(f'Invalid ratio values: "{ratio_str}".')
    return w / h


def build_crop_filter(src_width: int, src_height: int, target_ratio) -> dict:
    """Build an FFmpeg crop filter that crops to the target aspect ratio."""
    ratio = parse_ratio(target_ratio) if isinstance(target_ratio, str) else float(target_ratio)
    src_ratio = src_width / src_height

    if src_ratio > ratio:
        out_height = src_height
        out_width = math.floor(src_height * ratio)
        out_width -= out_width % 2          # ensure even
    else:
        out_width = src_width
        out_height = math.floor(src_width / ratio)
        out_height -= out_height % 2

    x = math.floor((src_width  - out_width)  / 2)
    y = math.floor((src_height - out_height) / 2)

    return {
        "filter": f"crop={out_width}:{out_height}:{x}:{y}",
        "outWidth":  out_width,
        "outHeight": out_height,
    }


def build_pad_filter(src_width: int, src_height: int, target_ratio, pad_color: str = "black") -> dict:
    """Build an FFmpeg scale+pad (letterbox/pillarbox) filter."""
    ratio = parse_ratio(target_ratio) if isinstance(target_ratio, str) else float(target_ratio)
    src_ratio = src_width / src_height

    if src_ratio > ratio:
        scale_w = src_width
        scale_h = math.floor(src_width / ratio)
        scale_h = scale_h if scale_h % 2 == 0 else scale_h + 1
    else:
        scale_h = src_height
        scale_w = math.floor(src_height * ratio)
        scale_w = scale_w if scale_w % 2 == 0 else scale_w + 1

    pad_x = math.floor((scale_w - src_width)  / 2)
    pad_y = math.floor((scale_h - src_height) / 2)

    flt = f"scale={src_width}:{src_height},pad={scale_w}:{scale_h}:{pad_x}:{pad_y}:{pad_color}"
    return {"filter": flt, "outWidth": scale_w, "outHeight": scale_h}


def get_supported_presets() -> list:
    return list(PRESETS.keys())


def is_preset(ratio_str: str) -> bool:
    return ratio_str in PRESETS


# ─────────────────────────────────────────────────────────────
#  CAPTION / ASS UTILITIES  (ported from Caption/test_build.cjs)
# ─────────────────────────────────────────────────────────────

def hex_to_ass_color(hex_str: str) -> str:
    if not hex_str or not hex_str.startswith("#"):
        return "&HFFFFFF&"
    clean = hex_str.lstrip("#")
    if len(clean) == 6:
        rr, gg, bb = clean[0:2], clean[2:4], clean[4:6]
        return f"&H00{bb}{gg}{rr}&"
    return "&HFFFFFF&"


def hex_to_ass_color_alpha(hex_str: str, alpha_hex: str = "00") -> str:
    if not hex_str or not hex_str.startswith("#"):
        return f"&H{alpha_hex}FFFFFF&"
    clean = hex_str.lstrip("#")
    if len(clean) == 6:
        rr, gg, bb = clean[0:2], clean[2:4], clean[4:6]
        return f"&H{alpha_hex}{bb}{gg}{rr}&"
    return f"&H{alpha_hex}FFFFFF&"


def format_ass_time(time_secs: float) -> str:
    hrs  = int(time_secs // 3600)
    mins = int((time_secs % 3600) // 60)
    secs = int(time_secs % 60)
    cs   = int((time_secs % 1) * 100)
    return f"{hrs}:{mins:02d}:{secs:02d}.{cs:02d}"


def build_ass(captions: list, style: dict, video_width: int = 1280, video_height: int = 720) -> str:
    """Generate an ASS subtitle file from caption list and style config."""
    font_name  = str(style.get("fontFamily", "Arial")).split(",")[0].strip().strip("'\"")
    font_size  = style.get("fontSize", 26)
    primary    = hex_to_ass_color(style.get("color", "#FFFFFF"))
    bg_enabled = style.get("bgEnabled", False)
    back_color = (hex_to_ass_color_alpha(style.get("bgColorHex", "#000000"), "00")
                  if bg_enabled else "&HFF000000&")
    border_style = 3 if bg_enabled else 1
    bold         = -1 if style.get("bold", False) else 0
    italic       = -1 if style.get("italic", False) else 0
    outline      = 2 if (style.get("outline", False) or bg_enabled) else 0
    shadow       = 0 if bg_enabled else 1
    align_map    = {"left": 4, "right": 6}
    alignment    = align_map.get(style.get("alignment", "center"), 5)

    play_res_x = video_width
    play_res_y = video_height
    pos_x_pct  = style.get("posX", 50)
    pos_y_pct  = style.get("posY", 80)
    x = round((pos_x_pct / 100) * play_res_x)
    y = round((pos_y_pct / 100) * play_res_y)

    header = (
        f"[Script Info]\n"
        f"ScriptType: v4.00+\n"
        f"PlayResX: {play_res_x}\n"
        f"PlayResY: {play_res_y}\n\n"
        f"[V4+ Styles]\n"
        f"Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
        f"OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
        f"ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        f"Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: CaptionStyle,{font_name},{font_size},{primary},"
        f"&H00FFFF00&,&H00000000&,{back_color},{bold},{italic},"
        f"0,0,100,100,0,0,{border_style},{outline},{shadow},{alignment},10,10,10,1\n\n"
        f"[Events]\n"
        f"Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
    )

    dialogues = []
    for cap in captions:
        start = format_ass_time(cap["startTime"])
        end   = format_ass_time(cap["endTime"])
        text  = cap["text"].replace("\r\n", "\\N").replace("\n", "\\N")
        dialogues.append(
            f"Dialogue: 0,{start},{end},CaptionStyle,,0,0,0,,{{\\pos({x},{y})}}{text}"
        )

    return "\n".join([header] + dialogues)


# ─────────────────────────────────────────────────────────────
#  TRANSITION UTILITIES  (ported from transistion/test_full_transistion_flow.cjs)
# ─────────────────────────────────────────────────────────────

TRANSITION_MAP = {
    "cross-dissolve":         "dissolve",
    "fade-transition":        "dissolve",
    "slide-left":             "slideleft",
    "slide-right":            "slideright",
    "swipe-transition":       "slideleft",
    "dip-black":              "fadeblack",
    "dip-white":              "fadewhite",
    "zoom-transition":        "zoomin",
    "blur-transition":        "hblur",
    "spin-transition":        "radial",
    "glitch-transition":      "pixelize",
    "flash-transition":       "fadewhite",
    "whip-pan-transition":    "slideright",
    "mask-transition":        "circleclose",
    "camera-shake-transition":"dissolve",
    "match-cut-transition":   "fadeblack",
    "speed-ramp-transition":  "zoomout",
}


def map_transition_to_xfade(transition: str) -> str:
    return TRANSITION_MAP.get(str(transition or "none"), "dissolve")


def build_transition_filter_chain(durations: list, transitions_by_index: list) -> str:
    """Build the semicolon-separated FFmpeg xfade filter chain."""
    current_label = "[0:v]"
    chains = []

    for i in range(1, len(durations)):
        t_name   = transitions_by_index[i - 1] if i - 1 < len(transitions_by_index) else "none"
        xfade    = map_transition_to_xfade(t_name)
        is_none  = t_name == "none"
        t_dur    = 0.001 if is_none else 0.8
        offset   = max(0, durations[i - 1] - t_dur)
        out_lbl  = f"[v{i}]"

        chains.append(
            f"{current_label}[{i}:v]xfade=transition={xfade}:duration={t_dur}:offset={offset}{out_lbl}"
        )
        current_label = out_lbl

    return ";".join(chains)


# ─────────────────────────────────────────────────────────────
#  API ROUTES
# ─────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "service": "Veytrix Python Backend",
        "hasApiKey": True
    })


@app.get("/api/project")
def get_project():
    return jsonify({
        "id": "project-1",
        "name": "Untitled Project",
        "clips": []
    })


# ── Command Agent ─────────────────────────────────────────────

@app.post("/api/command")
def command_agent():
    data = request.get_json(force=True)
    command = data.get("command")
    if not command or not isinstance(command, str) or not command.strip():
        return jsonify({"error": "command (string) is required"}), 400
    
    result = parse_command(command.strip())
    return jsonify(result)


@app.get("/api/registry")
def registry_list():
    """Return the currently loaded capability registry (useful for debugging)."""
    reg = get_registry()
    summary = {
        cat: [{"id": item["id"], "name": item["name"]} for item in items]
        for cat, items in reg.items()
    }
    return jsonify(summary)


@app.post("/api/registry/reload")
def registry_reload():
    """Hot-reload the capability registry from the frontend tsx file.
    Call this after adding new effects/filters/transitions to style-screen.tsx
    so the command engine picks them up immediately without a server restart."""
    reg = reload_registry()
    counts = {cat: len(items) for cat, items in reg.items()}
    return jsonify({"reloaded": True, "counts": counts})


# ── Aspect-ratio ─────────────────────────────────────────────

@app.get("/api/aspect-ratio/presets")
def aspect_ratio_presets():
    return jsonify({"presets": get_supported_presets()})


@app.post("/api/aspect-ratio/crop-filter")
def aspect_ratio_crop():
    data = request.get_json(force=True)
    try:
        result = build_crop_filter(
            int(data["srcWidth"]),
            int(data["srcHeight"]),
            data["targetRatio"],
        )
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": str(e)}), 400


@app.post("/api/aspect-ratio/pad-filter")
def aspect_ratio_pad():
    data = request.get_json(force=True)
    try:
        result = build_pad_filter(
            int(data["srcWidth"]),
            int(data["srcHeight"]),
            data["targetRatio"],
            data.get("padColor", "black"),
        )
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": str(e)}), 400


# ── Captions ─────────────────────────────────────────────────

@app.post("/api/captions/build-ass")
def captions_build_ass():
    data = request.get_json(force=True)
    try:
        ass = build_ass(
            data["captions"],
            data.get("style", {}),
            int(data.get("videoWidth",  1280)),
            int(data.get("videoHeight", 720)),
        )
        return app.response_class(response=ass, mimetype="text/plain")
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": str(e)}), 400


# ── Transitions ──────────────────────────────────────────────

@app.post("/api/transitions/filter-chain")
def transitions_filter_chain():
    data = request.get_json(force=True)
    try:
        chain = build_transition_filter_chain(
            data["durations"],
            data.get("transitionsByIndex", []),
        )
        return jsonify({"filterChain": chain})
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": str(e)}), 400


@app.get("/api/transitions/map")
def transitions_map():
    return jsonify(TRANSITION_MAP)


# ── Video processing (FFmpeg) ─────────────────────────────────

@app.post("/api/video/process")
def video_process():
    """
    Accept a multipart upload with video file(s) + a JSON `options` field,
    run FFmpeg, and return the processed output video.

    Expected form fields:
      - file0, file1, …   : video files
      - options (JSON str): { aspectRatio, mode, padColor, captions, style,
                               transitionsByIndex, outputFormat }
    """
    options_raw = request.form.get("options", "{}")
    try:
        opts = json.loads(options_raw)
    except json.JSONDecodeError as e:
        return jsonify({"error": f"Invalid options JSON: {e}"}), 400

    work_dir = Path(tempfile.mkdtemp(dir=UPLOAD_DIR))

    try:
        # Save uploaded files
        input_paths = []
        i = 0
        while True:
            f = request.files.get(f"file{i}")
            if not f:
                break
            dest = work_dir / f"input{i}{Path(f.filename).suffix or '.mp4'}"
            f.save(dest)
            input_paths.append(dest)
            i += 1

        if not input_paths:
            return jsonify({"error": "No input files provided"}), 400

        output_path = work_dir / "output.mp4"
        cmd = ["ffmpeg", "-y"]

        for p in input_paths:
            cmd += ["-i", str(p)]

        filter_parts = []

        # Aspect-ratio filter
        if opts.get("aspectRatio"):
            import cv2  # optional – fallback to ffprobe if not installed
            # Probe dimensions of first file
            probe = subprocess.run(
                ["ffprobe", "-v", "error", "-select_streams", "v:0",
                 "-show_entries", "stream=width,height",
                 "-of", "json", str(input_paths[0])],
                capture_output=True, text=True, check=True
            )
            info = json.loads(probe.stdout)["streams"][0]
            sw, sh = info["width"], info["height"]

            mode = opts.get("mode", "crop")
            if mode == "pad":
                ar_filter = build_pad_filter(sw, sh, opts["aspectRatio"], opts.get("padColor", "black"))
            else:
                ar_filter = build_crop_filter(sw, sh, opts["aspectRatio"])
            filter_parts.append(ar_filter["filter"])

        # Transition filter (multi-clip)
        if len(input_paths) > 1 and opts.get("transitionsByIndex"):
            durations = opts.get("durations", [])
            tc = build_transition_filter_chain(durations, opts["transitionsByIndex"])
            if tc:
                cmd += ["-filter_complex", tc, "-map", f"[v{len(input_paths)-1}]"]
        elif filter_parts:
            cmd += ["-vf", ",".join(filter_parts)]

        cmd += [
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-preset", "medium",
            "-crf", "23",
            "-movflags", "+faststart",
            str(output_path),
        ]

        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            return jsonify({"error": "FFmpeg failed", "details": result.stderr}), 500

        # Optionally add captions as a second pass
        if opts.get("captions"):
            ass_path = work_dir / "captions.ass"
            ass_content = build_ass(
                opts["captions"],
                opts.get("style", {}),
                opts.get("videoWidth", 1280),
                opts.get("videoHeight", 720),
            )
            ass_path.write_text(ass_content, encoding="utf-8")
            captioned_path = work_dir / "output_captioned.mp4"
            cap_cmd = [
                "ffmpeg", "-y",
                "-i", str(output_path),
                "-vf", f"ass={str(ass_path)}",
                "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-preset", "medium", "-crf", "23",
                str(captioned_path),
            ]
            cap_result = subprocess.run(cap_cmd, capture_output=True, text=True)
            if cap_result.returncode == 0:
                output_path = captioned_path

        return send_file(
            str(output_path),
            mimetype="video/mp4",
            as_attachment=True,
            download_name="processed_video.mp4",
        )

    finally:
        # Cleanup temp dir after response is sent (best-effort)
        try:
            shutil.rmtree(work_dir)
        except Exception:
            pass


# ── Static file serving (for local dev without Vite proxy) ───

@app.get("/uploads/<path:filename>")
def serve_upload(filename):
    p = UPLOAD_DIR / filename
    if not p.exists():
        abort(404)
    return send_file(str(p))


# ─────────────────────────────────────────────────────────────
#  ENTRY POINT
# ─────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print(f"[Veytrix] Python server listening on http://localhost:{PORT}")
    app.run(host="0.0.0.0", port=PORT, debug=True)
