"""
transitions.py  –  Veytrix backend utility
Port of backend/transistion/ Node.js test scripts

Provides transition type mapping and FFmpeg xfade filter chain builder.
"""

from typing import Optional


# All supported transition names → FFmpeg xfade type
TRANSITION_MAP: dict[str, str] = {
    "cross-dissolve":          "dissolve",
    "fade-transition":         "dissolve",
    "slide-left":              "slideleft",
    "slide-right":             "slideright",
    "swipe-transition":        "slideleft",
    "dip-black":               "fadeblack",
    "dip-white":               "fadewhite",
    "zoom-transition":         "zoomin",
    "blur-transition":         "hblur",
    "spin-transition":         "radial",
    "glitch-transition":       "pixelize",
    "flash-transition":        "fadewhite",
    "whip-pan-transition":     "slideright",
    "mask-transition":         "circleclose",
    "camera-shake-transition": "dissolve",
    "match-cut-transition":    "fadeblack",
    "speed-ramp-transition":   "zoomout",
}


def map_transition_to_xfade(transition: Optional[str]) -> str:
    """Map a Veytrix UI transition name to its FFmpeg xfade type."""
    return TRANSITION_MAP.get(str(transition or "none"), "dissolve")


def build_transition_filter_chain(
    durations: list[float],
    transitions_by_index: list[str],
) -> str:
    """
    Build a semicolon-separated FFmpeg xfade filter complex for N clips.

    Parameters
    ----------
    durations            : list of clip durations in seconds (one per clip)
    transitions_by_index : list of transition names (index i = transition *before* clip i)

    Returns
    -------
    str : FFmpeg -filter_complex value, e.g.
          "[0:v][1:v]xfade=transition=dissolve:duration=0.8:offset=4.2[v1];
           [v1][2:v]xfade=transition=slideleft:duration=0.8:offset=2.2[v2]"
    """
    current_label = "[0:v]"
    chains: list[str] = []

    for i in range(1, len(durations)):
        t_name   = transitions_by_index[i - 1] if i - 1 < len(transitions_by_index) else "none"
        xfade    = map_transition_to_xfade(t_name)
        is_none  = str(t_name or "none") == "none"
        t_dur    = 0.001 if is_none else 0.8
        offset   = max(0.0, float(durations[i - 1]) - t_dur)
        out_lbl  = f"[v{i}]"

        chains.append(
            f"{current_label}[{i}:v]"
            f"xfade=transition={xfade}:duration={t_dur}:offset={offset}"
            f"{out_lbl}"
        )
        current_label = out_lbl

    return ";".join(chains)


def resolve_transition_plan(
    media_items: list[dict],
    transition_plan: list[dict],
) -> list[str]:
    """
    Convert a transitionPlan array (from the React frontend) into a flat
    list of transition strings aligned with media_items indices.

    Parameters
    ----------
    media_items     : list of media dicts (only length matters)
    transition_plan : list of {"index": int, "transition": str}

    Returns
    -------
    list[str] : one transition string per media item
    """
    result = []
    for idx in range(len(media_items)):
        row = next((p for p in transition_plan if int(p.get("index", -1)) == idx), None)
        result.append(row["transition"] if row else "none")
    return result
