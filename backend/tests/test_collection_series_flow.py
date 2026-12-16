from types import SimpleNamespace
from uuid import uuid4

from dreamteam.services import bo3, packs
from scenario_helpers import AlwaysRadar, complete_veto, confirm, create_bo3, open_pack


def test_pack_card_and_duplicate_survive_bo3_without_match_rewards(player, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    monkeypatch.setattr(bo3, "Random", lambda: SimpleNamespace(random=lambda: 0))
    host, guest = player(300, "Host"), player(400, "Guest")

    opened = open_pack(host)
    assert opened.status_code == 200, opened.text
    card = opened.json()["card"]
    team = host.get("/api/team").json()
    support = next(player for player in team["team"] if player["role"] == card["role"])
    replaced = host.put(f"/api/team/slots/{support['slot']}", json={
        "cardId": card["cardId"], "expectedVersion": team["squadVersion"],
    })
    assert replaced.status_code == 200, replaced.text
    selected_team = replaced.json()

    duplicate_id = uuid4()
    duplicate = open_pack(host, duplicate_id)
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json() == {"kind": "duplicate", "tokens": 20, "balances": {"coins": 0, "tokens": 20}}
    guest_balance = guest.get("/api/packs").json()["balances"]

    host = player(300, "Host")
    assert host.get("/api/team").json() == selected_team
    _, series = create_bo3(host, guest)
    complete_veto(host, guest, series)
    for number in (1, 2):
        assert confirm(host, series, number).status_code == 200
        assert confirm(guest, series, number).status_code == 200

    result = host.get(series).json()["result"]
    assert result == {"winner": "host", "score": {"host": 2, "guest": 0}}
    assert guest.get(series).json()["result"] == result
    assert open_pack(host, duplicate_id).json() == duplicate.json()
    assert host.get("/api/team").json() == selected_team
    assert host.get("/api/packs").json()["balances"] == duplicate.json()["balances"]
    assert guest.get("/api/packs").json()["balances"] == guest_balance
