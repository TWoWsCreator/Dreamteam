from random import SystemRandom

from ..domain.errors import GameError


class PackService:
    def __init__(self, unit):
        self.unit = unit
        self.repo = unit.packs
        self.players = unit.players
        self.cards = unit.team
        self.random = SystemRandom()

    def catalogue(self, user_id):
        with self.unit.transaction():
            self.players.lock_account(user_id)
            offer = self.repo.active_offer()
            pool = self.repo.pool(offer["id"]) if offer else []
            visible = None
            if pool:
                total = sum(card["weight"] for card in pool)
                visible = {
                    "id": offer["id"],
                    "name": offer["name"],
                    "price": offer["price"],
                    "duplicateTokens": offer["duplicate_tokens"],
                    "odds": [{"name": card["name"], "percent": 100 * card["weight"] / total} for card in pool],
                }
            return {
                "offer": visible,
                "balances": self.repo.balances(user_id),
                "lastResult": self.repo.latest(user_id),
            }

    def open(self, user_id, offer_id, operation_id, expected_price):
        with self.unit.transaction():
            self.players.lock_account(user_id)
            saved = self.repo.opening(user_id, operation_id)
            if saved:
                if saved["offer_id"] != offer_id or saved["price"] != expected_price:
                    raise GameError("conflict", "Эта операция уже использована с другими условиями")
                return saved["result"]

            offer = self.repo.active_offer()
            if not offer or offer["id"] != offer_id:
                raise GameError("not_found", "Пак сейчас недоступен")
            price = offer["price"]
            if price != expected_price:
                raise GameError("conflict", "Цена изменилась. Проверь условия пака и подтверди заново")
            pool = self.repo.pool(offer_id)
            if not pool:
                raise GameError("not_found", "Пак сейчас недоступен")
            if self.repo.balances(user_id)["coins"] < price:
                raise GameError("conflict", "Недостаточно монет")

            selected = self.random.choices(pool, weights=[card["weight"] for card in pool], k=1)[0]
            card_id = self.cards.grant_card(user_id, selected["code"], selected["power"])
            tokens = 0 if card_id else offer["duplicate_tokens"]
            balances = self.repo.debit_and_reward(user_id, price, tokens)
            if balances is None:
                raise GameError("conflict", "Недостаточно монет")

            result = {"kind": "card" if card_id else "duplicate", "balances": balances}
            if card_id:
                result["card"] = {
                    "cardId": card_id, "name": selected["name"], "role": selected["role"],
                    "rarity": selected["rarity"], "description": selected["description"], "power": selected["power"],
                }
            else:
                result["tokens"] = tokens
            self.repo.save_opening(user_id, operation_id, offer_id, price, tokens, result)
            return result
