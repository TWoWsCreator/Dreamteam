from psycopg.types.json import Jsonb


class Bo3Repository:
    def __init__(self, connection):
        self.db = connection

    def find(self, series_id):
        return self.db.execute(
            """SELECT id, phase, result, rules_version, snapshot FROM series
               WHERE id = %s AND rules_version IS NOT NULL""",
            (series_id,),
        ).fetchone()

    def lobby_for_player(self, series_id, user_id):
        return self.db.execute(
            """SELECT s.lobby_id FROM series s JOIN lobby_members m ON m.lobby_id = s.lobby_id
               WHERE s.id = %s AND m.telegram_id = %s AND s.rules_version IS NOT NULL""",
            (series_id, user_id),
        ).fetchone()

    def save_snapshot(self, series_id, version, snapshot):
        self.db.execute(
            "UPDATE series SET rules_version = %s, snapshot = %s WHERE id = %s",
            (version, Jsonb(snapshot), series_id),
        )

    def history(self, series_id):
        return self.db.execute(
            "SELECT number, seat, action, map FROM veto_actions WHERE series_id = %s ORDER BY number",
            (series_id,),
        ).fetchall()

    def add_veto(self, series_id, number, seat, action, map_name):
        self.db.execute(
            """INSERT INTO veto_actions (series_id, number, seat, action, map)
               VALUES (%s, %s, %s, %s, %s)""",
            (series_id, number, seat, action, map_name),
        )

    def maps(self, series_id):
        return self.db.execute(
            """SELECT number, map, host_side AS "hostSide", host_ready AS "hostReady",
                      guest_ready AS "guestReady", result
               FROM series_maps WHERE series_id = %s ORDER BY number""",
            (series_id,),
        ).fetchall()

    def start_preparation(self, series_id, maps):
        with self.db.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO series_maps (series_id, number, map, host_side) VALUES (%s, %s, %s, %s)",
                [(series_id, number, map_name, host_side)
                 for number, (map_name, host_side) in enumerate(maps, 1)],
            )
        self.db.execute("UPDATE series SET phase = 'preparing' WHERE id = %s", (series_id,))

    def set_ready(self, series_id, number, seat):
        return self.db.execute(
            """UPDATE series_maps SET host_ready = host_ready OR (%s = 'host'),
                      guest_ready = guest_ready OR (%s = 'guest')
               WHERE series_id = %s AND number = %s AND result IS NULL
               RETURNING host_ready AND guest_ready AS ready""",
            (seat, seat, series_id, number),
        ).fetchone()["ready"]

    def finish_map(self, series_id, number, result):
        self.db.execute(
            "UPDATE series_maps SET result = %s WHERE series_id = %s AND number = %s",
            (Jsonb(result), series_id, number),
        )

    def finish(self, series_id, result):
        self.db.execute(
            """UPDATE series SET phase = 'finished', result = %s, finished_at = clock_timestamp()
               WHERE id = %s AND phase = 'preparing'""",
            (Jsonb(result), series_id),
        )

    def cancel(self, series_id):
        self.db.execute(
            "UPDATE series SET phase = 'cancelled' WHERE id = %s AND phase IN ('awaiting_veto', 'preparing')",
            (series_id,),
        )
