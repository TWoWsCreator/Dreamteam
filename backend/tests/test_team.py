from concurrent.futures import ThreadPoolExecutor

import psycopg


def grant_test_card(database, user_id, code, role, power=70):
    with psycopg.connect(database) as db:
        db.execute(
            """INSERT INTO card_templates (code, role, name, description, power, rarity)
               VALUES (%s, %s, %s, 'Тестовая карта', %s, 'Редкая') ON CONFLICT (code) DO NOTHING""",
            (code, role, code, power),
        )
        return str(db.execute(
            "INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (%s, %s, %s) RETURNING id",
            (user_id, code, power),
        ).fetchone()[0])


def replace(client, card_id, version=1, slot=2):
    return client.put(f"/api/team/slots/{slot}", json={"cardId": card_id, "expectedVersion": version})


def test_collection_and_saved_team_survive_login(player, client_factory, database):
    assert client_factory().get("/api/team").status_code == 401
    first = player(100, "Player")
    initial = first.get("/api/team").json()
    assert initial["squadVersion"] == 1
    assert len(initial["team"]) == len(initial["collection"]) == 5
    assert {card["cardId"] for card in initial["team"]} == {card["cardId"] for card in initial["collection"]}

    reserve = grant_test_card(database, 100, "horizon", "AWP")
    result = replace(first, reserve)
    assert result.status_code == 200, result.text
    updated = result.json()
    assert updated["squadVersion"] == 2
    assert updated["team"][1]["cardId"] == reserve
    assert updated["team"][1]["power"] == 70
    assert updated["team"][1]["rarity"] == "Редкая"
    assert len(updated["collection"]) == 6
    assert initial["team"][1]["cardId"] in {card["cardId"] for card in updated["collection"]}
    again = player(100, "Player")
    assert again.get("/api/team").json() == updated
    assert again.get("/api/me").json()["team"] == updated["team"]
    assert replace(again, reserve, 2).json()["squadVersion"] == 2


def test_replacement_checks_owner_role_and_version(player, database):
    owner = player(100, "Owner")
    player(200, "Other")
    foreign = grant_test_card(database, 200, "foreign-scout", "AWP")
    own = grant_test_card(database, 100, "own-scout", "AWP")
    before = owner.get("/api/team").json()
    assert foreign not in {card["cardId"] for card in before["collection"]}
    assert replace(owner, foreign).status_code == 404
    assert replace(owner, own, slot=1).status_code == 409
    assert replace(owner, own, version=2).status_code == 409
    assert replace(owner, own, slot=6).status_code == 422
    assert owner.get("/api/team").json() == before


def test_concurrent_replacements_cannot_overwrite_same_version(player, database):
    client_a = player(100, "Owner")
    client_b = player(100, "Owner")
    first = grant_test_card(database, 100, "scout-a", "AWP")
    second = grant_test_card(database, 100, "scout-b", "AWP")
    with ThreadPoolExecutor(max_workers=2) as pool:
        a = pool.submit(replace, client_a, first)
        b = pool.submit(replace, client_b, second)
        responses = [a.result(timeout=10), b.result(timeout=10)]
    assert sorted(result.status_code for result in responses) == [200, 409]
    current = client_a.get("/api/team").json()
    assert current["squadVersion"] == 2
    assert current == next(result.json() for result in responses if result.status_code == 200)
