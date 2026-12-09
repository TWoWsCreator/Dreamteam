from psycopg.types.json import Jsonb


class PackRepository:
    def __init__(self, connection):
        self.db = connection

    def grant_starting_wallet(self, user_id):
        self.db.execute(
            """WITH created AS (
                   INSERT INTO wallets (telegram_id) VALUES (%s)
                   ON CONFLICT (telegram_id) DO NOTHING RETURNING telegram_id, coins
               )
               INSERT INTO wallet_entries (telegram_id, kind, coins_delta, tokens_delta)
               SELECT telegram_id, 'starter', coins, 0 FROM created""",
            (user_id,),
        )

    def active_offer(self):
        return self.db.execute(
            "SELECT id, name, price, duplicate_tokens FROM pack_offers WHERE active",
        ).fetchone()

    def pool(self, offer_id):
        return self.db.execute(
            """SELECT template.code, template.role, template.name, template.description,
                      template.rarity, template.power, pool.weight
               FROM pack_pool pool JOIN card_templates template ON template.code = pool.template_code
               WHERE pool.offer_id = %s ORDER BY template.code""",
            (offer_id,),
        ).fetchall()

    def balances(self, user_id):
        return self.db.execute(
            "SELECT coins, tokens FROM wallets WHERE telegram_id = %s", (user_id,),
        ).fetchone() or {"coins": 0, "tokens": 0}

    def opening(self, user_id, operation_id):
        return self.db.execute(
            """SELECT offer_id, price, result FROM pack_openings
               WHERE telegram_id = %s AND operation_id = %s""",
            (user_id, operation_id),
        ).fetchone()

    def latest(self, user_id):
        row = self.db.execute(
            """SELECT result FROM pack_openings WHERE telegram_id = %s
               ORDER BY opened_at DESC, operation_id DESC LIMIT 1""",
            (user_id,),
        ).fetchone()
        return row["result"] if row else None

    def debit_and_reward(self, user_id, price, tokens):
        return self.db.execute(
            """UPDATE wallets SET coins = coins - %s, tokens = tokens + %s
               WHERE telegram_id = %s AND coins >= %s RETURNING coins, tokens""",
            (price, tokens, user_id, price),
        ).fetchone()

    def save_opening(self, user_id, operation_id, offer_id, price, tokens, result):
        self.db.execute(
            """INSERT INTO pack_openings (telegram_id, operation_id, offer_id, price, result)
               VALUES (%s, %s, %s, %s, %s)""",
            (user_id, operation_id, offer_id, price, Jsonb(result)),
        )
        self.db.execute(
            """INSERT INTO wallet_entries (telegram_id, operation_id, kind, coins_delta, tokens_delta)
               VALUES (%s, %s, 'pack', %s, %s)""",
            (user_id, operation_id, -price, tokens),
        )
