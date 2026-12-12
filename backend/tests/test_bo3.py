from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlparse

import psycopg
import pytest
from fastapi.testclient import TestClient

from conftest import TEST_TOKEN, signed_data
from dreamteam.api import create_app
from dreamteam.domain.simulation import simulate_map
from dreamteam.services import bo3


VETO = ("mirage", "ancient", "nuke", "anubis", "train", "dust2")


def create_bo3(host, guest):
    created = host.post("/api/lobbies", json={"format": "bo3"})
    assert created.status_code == 200
    lobby = created.json()
    endpoint = f"/api/lobbies/{lobby['id']}"
    code = parse_qs(urlparse(lobby["inviteUrl"]).query)["startapp"][0]
    assert guest.post("/api/lobbies/join", json={"code": code}).status_code == 200
    assert host.put(f"{endpoint}/ready", json={"ready": True}).json()["series"] is None
    reply = guest.put(f"{endpoint}/ready", json={"ready": True})
    assert reply.status_code == 200, reply.text
    series = reply.json()["series"]
    assert series["phase"] == "awaiting_veto"
    return endpoint, f"/api/series/{series['id']}"


def move(client, endpoint, number, map_name):
    return client.post(f"{endpoint}/veto", json={"turn": number, "map": map_name})


def confirm(client, endpoint, number):
    return client.put(f"{endpoint}/ready", json={"number": number})


def complete_veto(host, guest, endpoint):
    for number, map_name in enumerate(VETO, 1):
        response = move(host if number % 2 else guest, endpoint, number, map_name)
        assert response.status_code == 200, response.text


def test_veto_access_validation_and_retries(player, database):
    host, guest, stranger = player(1, "Host"), player(2, "Guest"), player(3, "Stranger")
    lobby, series = create_bo3(host, guest)
    state = host.get(series).json()
    assert state["veto"]["turn"] == {
        "number": 1, "seat": "host", "action": "ban", "mapIds": state["veto"]["mapPool"],
    }
    assert len(state["veto"]["mapPool"]) == 7
    assert state["rulesVersion"] == "bo3-v3"
    assert "snapshot" not in state
    assert stranger.get(series).status_code == 404
    assert move(stranger, series, 1, "mirage").status_code == 404
    assert confirm(stranger, series, 1).status_code == 404
    assert confirm(host, series, 1).status_code == 409
    assert move(guest, series, 1, "mirage").status_code == 403
    assert move(host, series, 2, "mirage").status_code == 409
    assert move(host, series, 1, "unknown").status_code == 422

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: move(host, series, 1, "mirage"), range(2)))
    assert [reply.status_code for reply in results] == [200, 200]
    assert results[0].json()["veto"] == results[1].json()["veto"]
    assert len(results[0].json()["veto"]["history"]) == 1
    assert move(host, series, 1, "ancient").status_code == 409
    assert move(guest, series, 2, "mirage").status_code == 409

    with psycopg.connect(database) as db:
        db.execute("UPDATE lobbies SET expires_at = clock_timestamp() WHERE id = %s", (lobby.split("/")[-1],))
    complete_veto(host, guest, series)
    state = host.get(series).json()
    assert state["phase"] == "preparing"
    assert state["veto"]["turn"] is None
    assert [entry["map"] for entry in state["maps"]] == ["nuke", "anubis", "inferno"]
    assert [entry["hostSide"] for entry in state["maps"]] == ["T", "CT", "T"]
    assert host.get(lobby).json()["preparation"] == state["preparation"]
    assert guest.delete(lobby).json()["series"]["phase"] == "cancelled"
    assert confirm(host, series, 1).status_code == 409
    assert guest.get("/api/me").json()["activeLobby"] is None


@pytest.mark.parametrize("split", [False, True])
def test_bo3_freezes_tactics_finishes_once_and_recovers(player, database, monkeypatch, split):
    host, guest = player(1, "Host"), player(2, "Guest")
    tactics = {"map": "nuke", "side": "T", "preset": "fast", "approach": "flank"}
    assert host.put("/api/tactics", json=tactics).status_code == 200
    lobby, series = create_bo3(host, guest)
    assert host.put("/api/tactics", json={**tactics, "preset": "hold", "approach": "stack"}).status_code == 200
    complete_veto(host, guest, series)
    assert host.get(series).json()["preparation"]["preset"] == "fast"
    assert host.get(series).json()["preparation"]["approach"] == "flank"
    assert guest.get(series).json()["preparation"]["side"] == "CT"
    assert confirm(host, series, 2).status_code == 409
    assert confirm(host, series, 1).json()["score"] == {"host": 0, "guest": 0}

    def fixed_result(map_name, side, host_tactics, guest_tactics, _sample, strength_bonus=None):
        value = 0.99 if split and map_name == "anubis" else 0
        return simulate_map(map_name, side, host_tactics, guest_tactics, lambda: value, strength_bonus)

    monkeypatch.setattr(bo3, "simulate_map", fixed_result)
    new_app = create_app(database, TEST_TOKEN, "dreamteam_test_bot", False)
    with TestClient(new_app) as reconnected:
        login = reconnected.post("/api/session", json={"initData": signed_data(2, "Guest")})
        assert login.json()["activeSeries"] is True
        saved = reconnected.get(series).json()
        assert len(saved["veto"]["history"]) == 6
        assert saved["preparation"]["readiness"][0] == {"seat": "host", "ready": True}
        assert confirm(reconnected, series, 1).json()["score"] == {"host": 1, "guest": 0}

    after_first = confirm(host, series, 1).json()
    first_map = after_first["maps"][0]["result"]
    assert first_map["rounds"][0]["hostPreset"] == "fast"
    assert first_map["rounds"][0]["hostApproach"] == "flank"
    assert first_map["rounds"][12]["hostSide"] == "CT"
    assert guest.delete(lobby).status_code == 409
    assert after_first["preparation"]["number"] == 2
    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(lambda client: confirm(client, series, 2), [host, guest]))
    assert all(reply.status_code == 200 for reply in replies)

    if split:
        tied = guest.get(series).json()
        assert tied["score"] == {"host": 1, "guest": 1}
        assert tied["preparation"]["number"] == 3
        assert confirm(host, series, 3).status_code == 200
        assert confirm(guest, series, 3).status_code == 200
    final = host.get(series).json()
    assert final["phase"] == "finished"
    assert final["result"] == {"winner": "host", "score": {"host": 2, "guest": int(split)}}
    assert final["preparation"] is None
    assert (final["maps"][2]["result"] is not None) is split
    assert guest.get(series).json()["maps"] == final["maps"]
    assert confirm(guest, series, 2).json()["result"] == final["result"]
    assert confirm(guest, series, 3).status_code == (200 if split else 409)
    assert host.get("/api/me").json()["lastFinishedLobby"] == lobby.split("/")[-1]


def test_failed_map_rolls_back_second_ready(player, monkeypatch):
    host, guest = player(1, "Host"), player(2, "Guest")
    _, series = create_bo3(host, guest)
    complete_veto(host, guest, series)
    assert confirm(host, series, 1).status_code == 200

    def fail(*args):
        raise RuntimeError("interrupted")

    with monkeypatch.context() as patch:
        patch.setattr(bo3, "simulate_map", fail)
        with pytest.raises(RuntimeError, match="interrupted"):
            confirm(guest, series, 1)

    after_error = host.get(series).json()
    assert after_error["preparation"]["readiness"] == [
        {"seat": "host", "ready": True}, {"seat": "guest", "ready": False},
    ]
    assert after_error["maps"][0]["result"] is None
    assert confirm(guest, series, 1).status_code == 200
