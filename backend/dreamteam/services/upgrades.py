from ..domain.errors import GameError

UPGRADE_COST = 20
POWER_STEP = 10
POWER_CAP = 60


def unavailable_reason(power, tokens):
    if power >= POWER_CAP:
        return "У этой карточки максимальная сила"
    if tokens < UPGRADE_COST:
        return "Недостаточно токенов"
    return None


class UpgradeService:
    def __init__(self, unit):
        self.unit = unit
        self.repo = unit.upgrades

    def owned_card(self, user_id, card_id):
        card = self.unit.team.card(user_id, card_id)
        if card is None:
            raise GameError("not_found", "Карточка не найдена в коллекции")
        return card

    def quote(self, user_id, card_id):
        with self.unit.transaction():
            self.unit.players.lock_account(user_id)
            card = self.owned_card(user_id, card_id)
            balances = self.unit.packs.balances(user_id)
            power = card["power"]
            return {
                "card": card,
                "balances": balances,
                "terms": {
                    "powerBefore": power,
                    "powerAfter": max(power, min(power + POWER_STEP, POWER_CAP)),
                    "cost": UPGRADE_COST,
                    "cap": POWER_CAP,
                },
                "unavailableReason": unavailable_reason(power, balances["tokens"]),
                # lastUpgrade keeps the balance at receipt time. balances is the current wallet.
                "lastUpgrade": self.repo.latest(user_id, card_id),
            }

    def upgrade(self, user_id, card_id, operation_id, expected_power, expected_cost):
        with self.unit.transaction():
            self.unit.players.lock_account(user_id)
            saved = self.repo.operation(user_id, operation_id)
            if saved:
                if (saved["card_id"], saved["power_before"], saved["cost"]) != (card_id, expected_power, expected_cost):
                    raise GameError("conflict", "Эта операция уже использована с другими условиями")
                return saved["result"]

            card = self.owned_card(user_id, card_id)
            if (card["power"], UPGRADE_COST) != (expected_power, expected_cost):
                raise GameError("conflict", "Условия изменились. Проверь силу и цену перед подтверждением")
            if expected_power >= POWER_CAP:
                raise GameError("conflict", "У этой карточки максимальная сила")
            balances = self.repo.spend_tokens(user_id, UPGRADE_COST)
            if balances is None:
                raise GameError("conflict", "Недостаточно токенов")

            power = min(expected_power + POWER_STEP, POWER_CAP)
            self.repo.set_power(user_id, card_id, power)
            result = {
                "card": {**card, "power": power},
                "powerBefore": expected_power,
                "cost": UPGRADE_COST,
                "balances": balances,
            }
            self.repo.save(user_id, operation_id, card_id, expected_power, UPGRADE_COST, result)
            return result
