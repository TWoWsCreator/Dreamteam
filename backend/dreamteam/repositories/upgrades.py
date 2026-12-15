from psycopg.types.json import Jsonb


class UpgradeRepository:
    def __init__(self, connection):
        self.db = connection

    def card(self, user_id, card_id):
        return self.db.execute(
            """SELECT card.id::text AS "cardId", template.role, template.name,
                      template.description, template.rarity, card.power
               FROM owned_cards card JOIN card_templates template ON template.code = card.template_code
               WHERE card.telegram_id = %s AND card.id = %s""",
            (user_id, card_id),
        ).fetchone()

    def operation(self, user_id, operation_id):
        return self.db.execute(
            """SELECT card_id, power_before, cost, result FROM card_upgrades
               WHERE telegram_id = %s AND operation_id = %s""",
            (user_id, operation_id),
        ).fetchone()

    def latest(self, user_id, card_id):
        row = self.db.execute(
            """SELECT result FROM card_upgrades
               WHERE telegram_id = %s AND card_id = %s
               ORDER BY power_before DESC LIMIT 1""",
            (user_id, card_id),
        ).fetchone()
        return row["result"] if row else None

    def history(self, user_id):
        return self.db.execute(
            """SELECT upgrade.operation_id::text AS "operationId",
                      upgrade.result->'card'->>'name' AS name,
                      upgrade.power_before AS "powerBefore",
                      (upgrade.result->'card'->>'power')::integer AS "powerAfter",
                      upgrade.cost
               FROM card_upgrades upgrade
               JOIN wallet_entries entry ON entry.telegram_id = upgrade.telegram_id
                   AND entry.upgrade_operation_id = upgrade.operation_id
               WHERE upgrade.telegram_id = %s
               ORDER BY entry.id DESC""",
            (user_id,),
        ).fetchall()

    def spend_tokens(self, user_id, cost):
        return self.db.execute(
            """UPDATE wallets SET tokens = tokens - %s
               WHERE telegram_id = %s AND tokens >= %s RETURNING coins, tokens""",
            (cost, user_id, cost),
        ).fetchone()

    def set_power(self, user_id, card_id, power):
        self.db.execute(
            "UPDATE owned_cards SET power = %s WHERE telegram_id = %s AND id = %s",
            (power, user_id, card_id),
        )
        self.db.execute(
            """UPDATE accounts SET squad_version = squad_version + 1
               WHERE telegram_id = %s AND EXISTS (
                   SELECT 1 FROM team_players WHERE telegram_id = accounts.telegram_id AND card_id = %s
               )""",
            (user_id, card_id),
        )

    def save(self, user_id, operation_id, card_id, power_before, cost, result):
        self.db.execute(
            """INSERT INTO card_upgrades (telegram_id, operation_id, card_id, power_before, cost, result)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (user_id, operation_id, card_id, power_before, cost, Jsonb(result)),
        )
        self.db.execute(
            """INSERT INTO wallet_entries (telegram_id, upgrade_operation_id, kind, coins_delta, tokens_delta)
               VALUES (%s, %s, 'upgrade', 0, %s)""",
            (user_id, operation_id, -cost),
        )
