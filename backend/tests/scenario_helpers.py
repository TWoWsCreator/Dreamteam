from urllib.parse import parse_qs, urlparse
from uuid import uuid4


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


class AlwaysRadar:
    def choices(self, population, weights, k):
        return [next(card for card in population if card["code"] == "pack-radar")]


def open_pack(client, operation_id=None, price=100):
    return client.post("/api/packs/open", json={
        "offerId": "players", "operationId": str(operation_id or uuid4()), "expectedPrice": price,
    })


def upgrade_path(card):
    return f"/api/team/cards/{card['cardId']}/upgrade"


def command(power=50):
    return {"operationId": str(uuid4()), "expectedPower": power, "expectedCost": 20}
