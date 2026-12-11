from .rules import DEFAULT_APPROACH, tactic_fields

MIRAGE = "mirage"
WINNING_SCORE = 13
SWITCH_AFTER = 12
BEATS = {"balanced": "fast", "fast": "hold", "hold": "balanced"}


MAP_FOCUS = {
    "ancient": "control", "anubis": "flank", "dust2": "control",
    "inferno": "stack", "mirage": "control", "nuke": "stack", "train": "flank",
}
COUNTERS = {"control": "flank", "flank": "stack", "stack": "control"}
PAIRS = {"balanced": "control", "fast": "flank", "hold": "stack"}


def host_chance(host_preset, guest_preset):
    if host_preset == guest_preset:
        return 0.5
    return 0.55 if BEATS[host_preset] == guest_preset else 0.45


def plan_points(map_name, tactic, opponent):
    approach = tactic["approach"]
    if approach == DEFAULT_APPROACH:
        return 0
    return (
        2 * (MAP_FOCUS[map_name] == approach)
        + 2 * (PAIRS[tactic["preset"]] == approach)
        + 3 * (COUNTERS.get(approach) == opponent["approach"])
    )


def map_chance(map_name, host, guest):
    base = round(host_chance(host["preset"], guest["preset"]) * 100)
    adjustment = plan_points(map_name, host, guest) - plan_points(map_name, guest, host)
    return min(60, max(40, base + adjustment)) / 100


def simulate_mirage(host_tactics, guest_tactics, sample):
    return simulate_map(MIRAGE, "T", host_tactics, guest_tactics, sample)


def simulate_map(map_name, starting_side, host_tactics, guest_tactics, sample, strength_bonus=None):
    rounds = []
    score = {"host": 0, "guest": 0}
    opposite_side = {"T": "CT", "CT": "T"}
    host_side = starting_side
    while max(score.values()) < WINNING_SCORE:
        if len(rounds) == SWITCH_AFTER:
            host_side = opposite_side[host_side]
        guest_side = opposite_side[host_side]
        host = tactic_fields(host_tactics[host_side])
        guest = tactic_fields(guest_tactics[guest_side])
        chance = map_chance(map_name, host, guest)
        if strength_bonus is not None:
            chance = min(60, max(40, round(chance * 100) + strength_bonus)) / 100
        winner = "host" if sample() < chance else "guest"
        score[winner] += 1
        round_state = {
            "number": len(rounds) + 1,
            "hostSide": host_side,
            "guestSide": guest_side,
            "hostPreset": host["preset"],
            "guestPreset": guest["preset"],
            "winner": winner,
        }
        if strength_bonus is not None:
            round_state["hostStrengthBonus"] = strength_bonus
        if strength_bonus is not None or host["approach"] != DEFAULT_APPROACH or guest["approach"] != DEFAULT_APPROACH:
            round_state.update(hostApproach=host["approach"], guestApproach=guest["approach"],
                               hostChance=round(chance * 100, 1))
        rounds.append(round_state)
    return {"map": map_name, "score": score, "winner": rounds[-1]["winner"], "rounds": rounds}
