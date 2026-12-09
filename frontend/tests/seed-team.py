import os
import sys

import psycopg

user_id = int(sys.argv[1])
with psycopg.connect(os.environ["DREAMTEAM_TEST_DATABASE_URL"]) as db:
    for suffix, name, power in (("horizon", "Горизонт", 64), ("vector", "Вектор", 68)):
        code = f"e2e-{user_id}-{suffix}"
        db.execute(
            """INSERT INTO card_templates (code, role, name, description, power, rarity)
               VALUES (%s, 'AWP', %s, 'Резервная карта для проверки T10', %s, 'Редкая')""",
            (code, name, power),
        )
        db.execute(
            "INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (%s, %s, %s)",
            (user_id, code, power),
        )
