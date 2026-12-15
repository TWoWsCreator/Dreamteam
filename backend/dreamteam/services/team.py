from ..domain.errors import GameError


class TeamService:
    def __init__(self, unit):
        self.unit = unit
        self.accounts = unit.players
        self.cards = unit.team
        self.upgrades = unit.upgrades

    def read(self, user_id):
        with self.unit.transaction():
            self.accounts.lock_account(user_id)
            return self._snapshot(user_id)

    def replace(self, user_id, slot, card_id, expected_version):
        with self.unit.transaction():
            self.accounts.lock_account(user_id)
            version = self.cards.version(user_id)
            if version != expected_version:
                raise GameError("conflict", "Состав изменился. Проверь сравнение и подтверди замену заново.")

            lineup = self.cards.lineup(user_id)
            current = next((player for player in lineup if player["slot"] == slot), None)
            slot_role = self.cards.slot_role(slot)
            if current is None or slot_role is None:
                raise GameError("not_found", "Слот не найден")

            card_key = str(card_id)
            collection = self.cards.collection(user_id)
            candidate = next((card for card in collection if card["cardId"] == card_key), None)
            if candidate is None:
                raise GameError("not_found", "Карточка не найдена в коллекции")
            if candidate["role"] != slot_role["role"]:
                raise GameError("conflict", "Роль карточки не подходит для слота")
            if current["cardId"] == card_key:
                return self._snapshot(user_id)
            if any(player["cardId"] == card_key for player in lineup):
                raise GameError("conflict", "Карточка уже в пятёрке")

            self.cards.replace(user_id, slot, card_id)
            return self._snapshot(user_id)

    def _snapshot(self, user_id):
        return {
            "team": self.cards.lineup(user_id),
            "collection": self.cards.collection(user_id),
            "squadVersion": self.cards.version(user_id),
            "upgradeHistory": self.upgrades.history(user_id),
        }
