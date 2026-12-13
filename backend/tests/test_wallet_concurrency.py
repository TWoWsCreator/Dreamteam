from concurrent.futures import ThreadPoolExecutor

import psycopg

from dreamteam.services import packs
from test_packs import AlwaysRadar, open_pack
from test_upgrades import command, upgrade_path


def test_pack_duplicate_and_upgrade_share_one_wallet(player, database, monkeypatch):
    monkeypatch.setattr(packs, "SystemRandom", AlwaysRadar)
    host, second = player(100, "Host"), player(100, "Host")
    card = host.get("/api/team").json()["team"][0]
    endpoint = upgrade_path(card)
    with psycopg.connect(database) as db:
        db.execute(
            "INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (%s, 'pack-radar', 50)",
            (100,),
        )
    assert open_pack(host).json()["balances"] == {"coins": 100, "tokens": 20}

    upgrade = command()
    with ThreadPoolExecutor(max_workers=2) as pool:
        opening = pool.submit(open_pack, host)
        improving = pool.submit(second.post, endpoint, json=upgrade)
        opened, improved = opening.result(), improving.result()
    assert opened.status_code == improved.status_code == 200
    assert opened.json()["tokens"] == 20
    assert improved.json()["card"]["power"] == 60
    assert host.post(endpoint, json=upgrade).json() == improved.json()
    assert host.get(endpoint).json()["balances"] == {"coins": 0, "tokens": 20}
    with psycopg.connect(database) as db:
        entries = db.execute("SELECT kind, coins_delta, tokens_delta FROM wallet_entries ORDER BY id").fetchall()
        assert entries[:2] == [
            ("starter", 200, 0), ("pack", -100, 20),
        ]
        assert sorted(entries[2:]) == [
            ("pack", -100, 20), ("upgrade", 0, -20),
        ]
