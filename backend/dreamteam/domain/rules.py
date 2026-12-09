from typing import Literal

Map = Literal["ancient", "anubis", "dust2", "inferno", "mirage", "nuke", "train"]
Side = Literal["T", "CT"]
Preset = Literal["balanced", "fast", "hold"]
DEFAULT_PRESET = "balanced"

Approach = Literal["standard", "control", "flank", "stack"]
DEFAULT_APPROACH = "standard"


def tactic_fields(tactic):
    if isinstance(tactic, str):
        return {"preset": tactic, "approach": DEFAULT_APPROACH}
    return {"preset": tactic["preset"], "approach": tactic.get("approach", DEFAULT_APPROACH)}


def map_tactics(selections, map_name):
    tactics = {"T": DEFAULT_PRESET, "CT": DEFAULT_PRESET}
    for selection in selections:
        if selection["map"] == map_name:
            tactics[selection["side"]] = tactic_fields(selection)
    return tactics
