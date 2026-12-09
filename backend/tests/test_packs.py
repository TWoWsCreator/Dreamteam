from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import psycopg
import pytest

from dreamteam.repositories.packs import PackRepository
from dreamteam.services import packs


class AlwaysRadar:
    def choices(self, population, weights, k):
        return [next(card for card in population if card["code"] == "pack-radar")]


def open_pack(client, operation_id=None, price=100):
    return client.post("/api/packs/open", json={
        "offerId": "players", "operationId": str(operation_id or uuid4()), "expectedPrice": price,
    })


def test_pack_terms_and_one_time_initial_credit(player, client_factory, database):
    assert client_factory().get("/api/packs").status_code == 401
    account = player(100, "Игрок")
    catalogue = account.get("/api/packs").json()
    assert catalogue["offer"]["price"] == 100
    assert catalogue["offer"]["duplicateTokens"] == 20
    assert {row["name"]: row["percent"] for row in catalogue["offer"]["odds"]} == {"Радар": 80, "Норд": 20}
    assert catalogue["balances"] == {"coins": 200, "tokens": 0}
    assert catalogue["lastResult"] is None
    assert open_pack(account, price=99).status_code == 409
    assert player(100, "Игрок").get("/api/packs").json() == catalogue
    with psycopg.connect(database) as db:
        assert db.execute("SELECT kind, coins_delta, tokens_delta FROM wallet_entries").fetchall() == [
            ("starter", 200, 0),
        ]


def test_opening_card_duplicate_and_insufficient_balance(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    account = player(100, "Игрок")
    operation = uuid4()
    new = open_pack(account, operation).json()
    assert new["kind"] == "card"
    assert new["balances"] == {"coins": 100, "tokens": 0}
    assert open_pack(account, operation).json() == new
    assert open_pack(account, operation, price=98).status_code == 409
    assert new["card"]["cardId"] in {card["cardId"] for card in account.get("/api/team").json()["collection"]}

    duplicate = open_pack(account).json()
    assert duplicate == {"kind": "duplicate", "tokens": 20, "balances": {"coins": 0, "tokens": 20}}
    assert open_pack(account).status_code == 409
    assert player(100, "Игрок").get("/api/packs").json()["lastResult"] == duplicate
    with psycopg.connect(database) as db:
        assert db.execute("SELECT count(*) FROM pack_openings").fetchone()[0] == 2
        assert db.execute("SELECT coins_delta, tokens_delta FROM wallet_entries WHERE kind='pack' ORDER BY id").fetchall() == [
            (-100, 0), (-100, 20),
        ]


def test_parallel_retry_uses_same_opening(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    first, second = player(100, "Игрок"), player(100, "Игрок")
    operation = uuid4()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda client: open_pack(client, operation), (first, second)))
    assert [result.status_code for result in results] == [200, 200]
    assert results[0].json() == results[1].json()
    with psycopg.connect(database) as db:
        assert db.execute("SELECT coins, tokens FROM wallets").fetchone() == (100, 0)
        assert db.execute("SELECT count(*) FROM owned_cards").fetchone()[0] == 6
        assert db.execute("SELECT count(*) FROM wallet_entries WHERE kind='pack'").fetchone()[0] == 1


def test_failure_rolls_back_charge_and_card(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    account = player(100, "Игрок")
    operation = uuid4()

    def fail(*args):
        raise RuntimeError("Проверка отката")

    with monkeypatch.context() as patch:
        patch.setattr(PackRepository, "save_opening", fail)
        with pytest.raises(RuntimeError, match="Проверка отката"):
            open_pack(account, operation)

    assert account.get("/api/packs").json()["balances"] == {"coins": 200, "tokens": 0}
    assert len(account.get("/api/team").json()["collection"]) == 5
    assert open_pack(account, operation).status_code == 200
