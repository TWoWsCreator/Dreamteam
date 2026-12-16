class TeamRepository:
    def __init__(self, connection):
        self.db = connection

    def grant_starting_team(self, user_id):
        self.db.execute(
            """INSERT INTO owned_cards (telegram_id, template_code, power)
               SELECT %s, code, power FROM card_templates WHERE slot IS NOT NULL
               ON CONFLICT (telegram_id, template_code) DO NOTHING""",
            (user_id,),
        )
        self.db.execute(
            """INSERT INTO team_players (telegram_id, slot, card_id)
               SELECT card.telegram_id, template.slot, card.id
               FROM owned_cards card JOIN card_templates template ON template.code = card.template_code
               WHERE card.telegram_id = %s AND template.slot IS NOT NULL
               ON CONFLICT (telegram_id, slot) DO NOTHING""",
            (user_id,),
        )

    def grant_card(self, user_id, template_code, power):
        row = self.db.execute(
            """INSERT INTO owned_cards (telegram_id, template_code, power) VALUES (%s, %s, %s)
               ON CONFLICT (telegram_id, template_code) DO NOTHING RETURNING id::text""",
            (user_id, template_code, power),
        ).fetchone()
        return row["id"] if row else None

    def lineup(self, user_id):
        return self.db.execute(
            """SELECT slot.slot, card.id::text AS "cardId", template.role, template.name,
                      template.description, template.rarity, card.power
               FROM team_players slot
               JOIN owned_cards card ON card.telegram_id = slot.telegram_id AND card.id = slot.card_id
               JOIN card_templates template ON template.code = card.template_code
               WHERE slot.telegram_id = %s ORDER BY slot.slot""",
            (user_id,),
        ).fetchall()

    def collection(self, user_id):
        return self.db.execute(
            """SELECT card.id::text AS "cardId", template.role, template.name, template.description,
                      template.rarity, card.power
               FROM owned_cards card JOIN card_templates template ON template.code = card.template_code
               WHERE card.telegram_id = %s
               ORDER BY template.slot NULLS LAST, template.name, card.id""",
            (user_id,),
        ).fetchall()

    def card(self, user_id, card_id):
        return self.db.execute(
            """SELECT card.id::text AS "cardId", template.role, template.name,
                      template.description, template.rarity, card.power
               FROM owned_cards card JOIN card_templates template ON template.code = card.template_code
               WHERE card.telegram_id = %s AND card.id = %s""",
            (user_id, card_id),
        ).fetchone()

    def version(self, user_id):
        return self.db.execute(
            "SELECT squad_version FROM accounts WHERE telegram_id = %s", (user_id,),
        ).fetchone()["squad_version"]

    def slot_role(self, slot):
        return self.db.execute(
            "SELECT role FROM card_templates WHERE slot = %s", (slot,),
        ).fetchone()

    def replace(self, user_id, slot, card_id):
        self.db.execute(
            "UPDATE team_players SET card_id = %s WHERE telegram_id = %s AND slot = %s",
            (card_id, user_id, slot),
        )
        self.db.execute(
            "UPDATE accounts SET squad_version = squad_version + 1 WHERE telegram_id = %s",
            (user_id,),
        )
