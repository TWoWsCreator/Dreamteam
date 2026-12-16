from typing import get_args

from .rules import Map

MAP_POOL = get_args(Map)
CARD_STRENGTH_RULES_VERSION = "bo3-v3"
RULES_VERSION = CARD_STRENGTH_RULES_VERSION
VETO_ORDER = (
    ("host", "ban"),
    ("guest", "ban"),
    ("host", "pick"),
    ("guest", "pick"),
    ("host", "ban"),
    ("guest", "ban"),
)
OTHER_SIDE = {"T": "CT", "CT": "T"}


def available_maps(history):
    used = {move["map"] for move in history}
    return [map_name for map_name in MAP_POOL if map_name not in used]


def veto_turn(history):
    if len(history) >= len(VETO_ORDER):
        return None
    seat, action = VETO_ORDER[len(history)]
    return {
        "number": len(history) + 1,
        "seat": seat,
        "action": action,
        "mapIds": available_maps(history),
    }


def selected_maps(history):
    maps = [
        (move["map"], "T" if move["seat"] == "host" else "CT")
        for move in history if move["action"] == "pick"
    ]
    return maps + [(available_maps(history)[0], "T")]


def series_score(maps):
    score = {"host": 0, "guest": 0}
    for map_state in maps:
        if map_state["result"] is not None:
            score[map_state["result"]["winner"]] += 1
    return score


def current_map(maps):
    return next((map_state for map_state in maps if map_state["result"] is None), None)
