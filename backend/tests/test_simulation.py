from itertools import chain, repeat

import pytest

from dreamteam.domain.simulation import host_chance, simulate_mirage


@pytest.mark.parametrize(("host", "guest", "chance"), [
    ("balanced", "balanced", 0.50),
    ("balanced", "fast", 0.55),
    ("fast", "hold", 0.55),
    ("hold", "balanced", 0.55),
    ("fast", "balanced", 0.45),
    ("hold", "fast", 0.45),
    ("balanced", "hold", 0.45),
])
def test_chances_for_approved_tactics(host, guest, chance):
    assert host_chance(host, guest) == chance


def test_deciding_round_uses_new_sides_and_ends_at_thirteen():
    host = {"T": "fast", "CT": "hold"}
    guest = {"T": "balanced", "CT": "hold"}
    values = iter([0.52, 0.95] * 12 + [0.52])
    result = simulate_mirage(host, guest, lambda: next(values))
    assert result["score"] == {"host": 13, "guest": 12}
    assert result["winner"] == "host"
    assert [entry["number"] for entry in result["rounds"]] == list(range(1, 26))
    assert result["rounds"][11]["hostSide"] == "T"
    assert result["rounds"][12]["hostSide"] == "CT"
    assert result["rounds"][12]["hostPreset"] == "hold"
    assert result["rounds"][12]["guestPreset"] == "balanced"


def test_probability_boundary_and_no_extra_rounds():
    samples = chain([0.549, 0.55], repeat(0.9))
    result = simulate_mirage(
        {"T": "balanced", "CT": "balanced"},
        {"T": "fast", "CT": "fast"},
        lambda: next(samples),
    )
    assert [entry["winner"] for entry in result["rounds"][:2]] == ["host", "guest"]
    assert result["score"] == {"host": 1, "guest": 13}
    assert len(result["rounds"]) == 14


def test_advanced_plans_depend_on_map_and_can_reverse_base_advantage():
    from dreamteam.domain.simulation import map_chance

    host = {"preset": "fast", "approach": "stack"}
    guest = {"preset": "hold", "approach": "flank"}
    assert map_chance("train", host, guest) == 0.5
    guest["preset"] = "fast"
    assert map_chance("train", host, guest) == 0.43
    assert map_chance("nuke", host, guest) == 0.47
    assert map_chance("train", guest, host) == 0.57
    host["approach"] = "control"
    guest = {"preset": "hold", "approach": "stack"}
    assert map_chance("nuke", host, guest) == 0.48


def test_advanced_plans_change_with_sides():
    from dreamteam.domain.simulation import simulate_map

    host = {
        "T": {"preset": "balanced", "approach": "control"},
        "CT": {"preset": "fast", "approach": "flank"},
    }
    guest = {"T": "hold", "CT": "fast"}
    result = simulate_map("mirage", "T", host, guest, lambda: 0)
    assert result["rounds"][0]["hostApproach"] == "control"
    assert result["rounds"][0]["hostChance"] == 59
    assert result["rounds"][12]["hostApproach"] == "flank"
    assert result["rounds"][12]["hostChance"] == 57


@pytest.mark.parametrize(("host", "guest", "bonus", "expected"), [
    ("fast", "balanced", 2, 47),
    ("balanced", "balanced", -1.8, 48.2),
    ({"preset": "balanced", "approach": "control"}, "fast", 5, 60),
    ("fast", {"preset": "balanced", "approach": "control"}, -5, 40),
])
def test_strength_adjusts_tactical_probability_within_limits(host, guest, bonus, expected):
    from dreamteam.domain.simulation import simulate_map

    result = simulate_map("mirage", "T", {"T": host, "CT": host}, {"CT": guest, "T": guest}, lambda: 0, bonus)
    assert {round_state["hostChance"] for round_state in result["rounds"]} == {expected}
