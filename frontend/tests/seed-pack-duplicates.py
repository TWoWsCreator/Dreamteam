import os
import sys

import psycopg

user_id = int(sys.argv[1])
with psycopg.connect(os.environ["DREAMTEAM_TEST_DATABASE_URL"]) as db:
    db.execute(
        """INSERT INTO owned_cards (telegram_id, template_code, power)
           SELECT %s, pool.template_code, template.power
           FROM pack_pool pool
           JOIN pack_offers offer ON offer.id = pool.offer_id
           JOIN card_templates template ON template.code = pool.template_code
           WHERE offer.active
           ON CONFLICT (telegram_id, template_code) DO NOTHING""",
        (user_id,),
    )
