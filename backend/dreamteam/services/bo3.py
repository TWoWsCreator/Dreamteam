from contextlib import contextmanager
from random import Random
from statistics import mean

from ..domain.bo3 import (
    CARD_STRENGTH_RULES_VERSION, MAP_POOL, OTHER_SIDE, RULES_VERSION, available_maps, current_map,
    selected_maps, series_score, veto_turn,
)
from ..domain.errors import GameError
from ..domain.rules import map_tactics, tactic_fields
from ..domain.simulation import simulate_map


class Bo3Service:
    def __init__(self, unit, sample=None):
        self.sample = sample if sample is not None else Random().random
        self.unit = unit
        self.repo = unit.bo3
        self.players = unit.players
        self.team = unit.team

    def start(self, series_id, host_id, members):
        snapshot = {}
        for member in members:
            player_id = member["telegram_id"]
            seat = self.seat(host_id, player_id)
            selections = self.players.list_tactics(player_id)
            tactics = {map_name: map_tactics(selections, map_name) for map_name in MAP_POOL}
            snapshot[seat] = {"team": self.team.lineup(player_id), "tactics": tactics}
        self.repo.save_snapshot(series_id, RULES_VERSION, snapshot)

    @staticmethod
    def seat(host_id, user_id):
        return "host" if host_id == user_id else "guest"

    @contextmanager
    def locked(self, series_id, user_id):
        with self.unit.transaction():
            location = self.repo.lobby_for_player(series_id, user_id)
            if location is None:
                raise GameError("not_found", "Серия BO3 не найдена")
            lobby = self.players.lock_lobby(location["lobby_id"])
            series = self.repo.find(series_id)
            yield lobby, series, self.seat(lobby["host_id"], user_id)

    def view(self, series, seat, history, maps):
        phase = series["phase"]
        active = current_map(maps) if phase == "preparing" else None
        preparation = None
        if active:
            side = active["hostSide"] if seat == "host" else OTHER_SIDE[active["hostSide"]]
            preparation = {
                "number": active["number"],
                "map": active["map"],
                "side": side,
                **tactic_fields(series["snapshot"][seat]["tactics"][active["map"]][side]),
                "readiness": [
                    {"seat": "host", "ready": active["hostReady"]},
                    {"seat": "guest", "ready": active["guestReady"]},
                ],
            }
        return {
            "id": series["id"],
            "format": "bo3",
            "phase": phase,
            "rulesVersion": series["rules_version"],
            "seat": seat,
            "veto": {
                "mapPool": list(MAP_POOL),
                "history": history,
                "turn": veto_turn(history) if phase == "awaiting_veto" else None,
            },
            "maps": maps,
            "preparation": preparation,
            "score": series_score(maps),
            "result": series["result"],
        }

    def state(self, series_id, seat):
        return self.view(self.repo.find(series_id), seat, self.repo.history(series_id), self.repo.maps(series_id))

    def read(self, series_id, user_id):
        with self.locked(series_id, user_id) as (_, series, seat):
            return self.view(series, seat, self.repo.history(series_id), self.repo.maps(series_id))

    def veto(self, series_id, user_id, number, map_name):
        with self.locked(series_id, user_id) as (_, series, seat):
            history = self.repo.history(series_id)
            if number <= len(history):
                recorded = history[number - 1]
                if recorded["seat"] == seat and recorded["map"] == map_name:
                    return self.state(series_id, seat)
                raise GameError("conflict", "Этот ход уже записан")
            turn = veto_turn(history)
            if series["phase"] != "awaiting_veto" or turn is None:
                raise GameError("conflict", "Вето уже завершено или отменено")
            if turn["seat"] != seat:
                raise GameError("forbidden", "Сейчас ход другого игрока")
            if number != turn["number"]:
                raise GameError("conflict", "Ход устарел. Обнови состояние серии")
            if map_name not in turn["mapIds"]:
                raise GameError("conflict", "Карта уже использована в вето")

            action = turn["action"]
            self.repo.add_veto(series_id, number, seat, action, map_name)
            history.append({"number": number, "seat": seat, "action": action, "map": map_name})
            if len(available_maps(history)) == 1:
                self.repo.start_preparation(series_id, selected_maps(history))
            return self.state(series_id, seat)

    def ready(self, series_id, user_id, number):
        with self.locked(series_id, user_id) as (lobby, series, seat):
            maps = self.repo.maps(series_id)
            requested = next((entry for entry in maps if entry["number"] == number), None)
            if requested and requested["result"] is not None:
                return self.state(series_id, seat)
            active = current_map(maps)
            if series["phase"] != "preparing" or active is None or number != active["number"]:
                raise GameError("conflict", "Эта карта сейчас не готовится")
            if self.repo.set_ready(series_id, number, seat):
                self.play_map(lobby["id"], series, active, maps)
            return self.state(series_id, seat)

    def play_map(self, lobby_id, series, active, maps):
        map_name = active["map"]
        snapshot = series["snapshot"]
        args = (
            map_name, active["hostSide"],
            snapshot["host"]["tactics"][map_name], snapshot["guest"]["tactics"][map_name], self.sample,
        )
        if series["rules_version"] == CARD_STRENGTH_RULES_VERSION:
            host_power = mean(card["power"] for card in snapshot["host"]["team"])
            guest_power = mean(card["power"] for card in snapshot["guest"]["team"])
            strength_bonus = min(5, max(-5, round(host_power - guest_power, 1)))
            result = simulate_map(*args, strength_bonus)
        else:
            result = simulate_map(*args)
        self.repo.finish_map(series["id"], active["number"], result)
        active["result"] = result
        score = series_score(maps)
        winner = result["winner"]
        if score[winner] == 2:
            self.repo.finish(series["id"], {"score": score, "winner": winner})
            self.players.set_lobby_status(lobby_id, "finished")
            self.players.deactivate_members(lobby_id)

    def cancel(self, series_id):
        if any(entry["result"] is not None for entry in self.repo.maps(series_id)):
            raise GameError("conflict", "Игра уже началась")
        self.repo.cancel(series_id)
