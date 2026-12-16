from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb
from fastapi.testclient import TestClient

from conftest import TEST_TOKEN, signed_data
from dreamteam.api import create_app
from dreamteam.migrate import MIGRATIONS, migrate


def test_migration_keeps_a_finished_mirage_series_readable(empty_database, tmp_path, monkeypatch):
    legacy = tmp_path / "legacy"
    legacy.mkdir()
    for path in sorted(MIGRATIONS.glob("*.sql"))[:4]:
        (legacy / path.name).write_bytes(path.read_bytes())
    lobby_id, series_id = uuid4(), uuid4()
    result = {"map": "mirage", "score": {"host": 13, "guest": 0}, "winner": "host", "rounds": []}

    with psycopg.connect(empty_database) as connection:
        with monkeypatch.context() as legacy_config:
            legacy_config.setattr("dreamteam.migrate.MIGRATIONS", legacy)
            migrate(connection)
        connection.execute("INSERT INTO accounts VALUES (1, 'Host'), (2, 'Guest')")
        connection.execute(
            """INSERT INTO lobbies (id, host_id, expires_at, status, guest_joined)
               VALUES (%s, 1, clock_timestamp(), 'finished', true)""",
            (lobby_id,),
        )
        connection.execute(
            "INSERT INTO lobby_members (lobby_id, telegram_id, active) VALUES (%s, 1, false), (%s, 2, false)",
            (lobby_id, lobby_id),
        )
        connection.execute(
            """INSERT INTO series (id, lobby_id, phase, result, finished_at)
               VALUES (%s, %s, 'finished', %s, clock_timestamp())""",
            (series_id, lobby_id, Jsonb(result)),
        )
        migrate(connection)

    with TestClient(create_app(empty_database, TEST_TOKEN, "dreamteam_test_bot", False)) as client:
        assert client.post("/api/session", json={"initData": signed_data(1, "Host")}).status_code == 200
        response = client.get(f"/api/series/{series_id}")
        assert response.status_code == 200, response.text
        assert response.json()["result"] == result
        assert client.get(f"/api/lobbies/{lobby_id}").json()["series"]["result"] == result
