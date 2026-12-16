from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import psycopg
import pytest

from dreamteam.repositories.upgrades import UpgradeRepository
from dreamteam.services import bo3, packs
from scenario_helpers import AlwaysRadar, command, complete_veto, confirm, create_bo3, open_pack, upgrade_path


def get_duplicate(client, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    assert open_pack(client).json()["kind"] == "card"
    assert open_pack(client).json()["tokens"] == 20


def test_upgrade_checks_permissions_conditions_and_replays(player, client_factory, database, monkeypatch):
    host, guest = player(100, "Host"), player(200, "Guest")
    card, other, *_ = host.get("/api/team").json()["team"]
    endpoint = upgrade_path(card)
    request = command()
    assert client_factory().get(endpoint).status_code == 401
    assert guest.get(endpoint).status_code == guest.post(endpoint, json=request).status_code == 404

    quote = host.get(endpoint).json()
    assert quote["terms"] == {"cost": 20, "powerBefore": 50, "powerAfter": 60, "cap": 60}
    assert quote["unavailableReason"] == "Недостаточно токенов"
    assert host.post(endpoint, json=request).status_code == 409

    get_duplicate(host, monkeypatch)
    assert host.get(endpoint).json()["unavailableReason"] is None
    assert host.post(endpoint, json={**request, "expectedCost": 19}).status_code == 409
    version = host.get("/api/team").json()["squadVersion"]
    response = host.post(endpoint, json=request)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["powerBefore"] == 50
    assert result["card"] == {key: value for key, value in {**card, "power": 60}.items() if key != "slot"}
    assert result["balances"] == {"coins": 0, "tokens": 0}
    assert host.post(upgrade_path(other), json=request).status_code == 409
    assert host.post(endpoint, json=command(power=60)).status_code == 409
    reunited = player(100, "Host")
    assert reunited.get(endpoint).json()["unavailableReason"] == "У этой карточки максимальная сила"
    assert reunited.post(endpoint, json=request).json() == result
    team = reunited.get("/api/team").json()
    assert team["squadVersion"] == version + 1
    assert team["team"][0]["power"] == team["collection"][0]["power"] == 60
    assert team["upgradeHistory"] == [{
        "operationId": request["operationId"], "name": card["name"],
        "powerBefore": 50, "powerAfter": 60, "cost": 20,
    }]
    assert guest.get("/api/team").json()["upgradeHistory"] == []
    with psycopg.connect(database) as db:
        assert db.execute("SELECT coins_delta, tokens_delta FROM wallet_entries WHERE kind = 'upgrade'").fetchall() == [
            (0, -20),
        ]


def test_upgrade_quote_recovers_receipt_but_reads_live_balance(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    host, guest = player(100, "Host"), player(200, "Guest")
    card, other, *_ = host.get("/api/team").json()["team"]
    endpoint = upgrade_path(card)
    with psycopg.connect(database) as db:
        db.execute(
            "INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (%s, 'pack-radar', 50)",
            (100,),
        )

    assert host.get(endpoint).json()["lastUpgrade"] is None
    assert open_pack(host).json()["tokens"] == 20
    request = command()
    receipt = host.post(endpoint, json=request).json()
    assert receipt["balances"]["tokens"] == 0
    assert open_pack(host).json()["balances"]["tokens"] == 20

    reconnected = player(100, "Host")
    quote = reconnected.get(endpoint).json()
    assert quote["lastUpgrade"] == receipt
    assert quote["card"]["power"] == 60
    assert quote["balances"]["tokens"] == 20
    assert reconnected.post(endpoint, json=request).json() == receipt
    assert reconnected.get(endpoint).json()["balances"]["tokens"] == 20
    assert reconnected.get(upgrade_path(other)).json()["lastUpgrade"] is None
    assert guest.get(endpoint).status_code == 404


def test_concurrent_upgrades_compete_for_one_balance(player, monkeypatch):
    first, second = player(100, "Host"), player(100, "Host")
    card, other, *_ = first.get("/api/team").json()["team"]
    get_duplicate(first, monkeypatch)
    with ThreadPoolExecutor(max_workers=2) as pool:
        a = pool.submit(first.post, upgrade_path(card), json=command())
        b = pool.submit(second.post, upgrade_path(other), json=command())
        assert sorted([a.result().status_code, b.result().status_code]) == [200, 409]
    assert first.get("/api/packs").json()["balances"] == {"coins": 0, "tokens": 0}
    assert sorted(row["power"] for row in first.get("/api/team").json()["team"]) == [50, 50, 50, 50, 60]


def test_upgrade_rolls_back_power_and_tokens_when_saving_fails(player, monkeypatch):
    host = player(100, "Host")
    get_duplicate(host, monkeypatch)
    card = host.get("/api/team").json()["team"][0]
    endpoint = upgrade_path(card)
    before = host.get(endpoint).json()
    request = command()

    def fail(*args):
        raise RuntimeError("Проверка отката")

    with monkeypatch.context() as patch:
        patch.setattr(UpgradeRepository, "save", fail)
        with pytest.raises(RuntimeError, match="Проверка отката"):
            host.post(endpoint, json=request)

    assert host.get(endpoint).json() == before
    assert host.post(endpoint, json=request).status_code == 200


@pytest.mark.parametrize("old_version", [None, "bo3-v2"])
def test_bo3_uses_the_captured_strength_and_keeps_old_rules(player, database, monkeypatch, old_version):
    host, guest = player(100, "Host"), player(200, "Guest")
    get_duplicate(host, monkeypatch)
    monkeypatch.setattr(bo3, "Random", lambda: SimpleNamespace(random=lambda: 0))
    _, series = create_bo3(host, guest)
    if old_version:
        with psycopg.connect(database) as db:
            db.execute("UPDATE series SET rules_version = %s WHERE id = %s", (old_version, series.rsplit("/", 1)[-1]))
    card = host.get("/api/team").json()["team"][0]
    assert host.post(upgrade_path(card), json=command()).status_code == 200
    complete_veto(host, guest, series)
    for number in (1, 2):
        assert confirm(host, series, number).status_code == 200
        played = confirm(guest, series, number).json()["maps"][number - 1]["result"]
        for round_state in played["rounds"]:
            if old_version:
                assert "hostChance" not in round_state
            else:
                assert round_state["hostChance"] == 50

    _, next_series = create_bo3(host, guest)
    complete_veto(host, guest, next_series)
    assert confirm(host, next_series, 1).status_code == 200
    monkeypatch.setattr(bo3, "RULES_VERSION", "bo3-v4")
    rounds = confirm(guest, next_series, 1).json()["maps"][0]["result"]["rounds"]
    assert {round_state["hostSide"] for round_state in rounds} == {"T", "CT"}
    assert {round_state["hostChance"] for round_state in rounds} == {52}
    assert {round_state["hostTacticsChance"] for round_state in rounds} == {50}


def test_latest_receipt_returns_the_second_improvement(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    host = player(100, "Host")
    card = host.get("/api/team").json()["team"][0]
    endpoint = upgrade_path(card)
    with psycopg.connect(database) as db:
        db.execute("UPDATE owned_cards SET power = 40 WHERE id = %s", (card["cardId"],))
        db.execute(
            "INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (100, 'pack-radar', 50)"
        )
    for before in (40, 50):
        assert open_pack(host).json()["tokens"] == 20
        response = host.post(endpoint, json=command(power=before))
        assert response.status_code == 200, response.text
        assert response.json()["card"]["power"] == before + 10
    quote = host.get(endpoint).json()
    assert quote["lastUpgrade"] == response.json()
    assert quote["card"]["power"] == 60
    assert quote["terms"]["powerBefore"] == quote["terms"]["powerAfter"] == 60
    assert quote["balances"]["tokens"] == 0
