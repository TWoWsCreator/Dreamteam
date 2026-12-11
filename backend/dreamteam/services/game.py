from random import Random

from ..domain.errors import GameError
from ..domain.rules import DEFAULT_APPROACH, map_tactics, tactic_fields
from ..domain.simulation import MIRAGE, simulate_mirage
from .bo3 import Bo3Service
from .packs import PackService
from .team import TeamService
from .upgrades import UpgradeService


class Game:
    def __init__(self, unit):
        self.unit = unit
        self.players = unit.players
        self.series = unit.series
        self.bo3 = Bo3Service(unit)
        self.team = TeamService(unit)
        self.packs = PackService(unit)
        self.upgrades = UpgradeService(unit)

    def health(self):
        self.players.health()

    def account_exists(self, user_id):
        return self.players.account_exists(user_id)

    def login(self, user):
        with self.unit.transaction():
            self.players.save_account(user)
            self.unit.team.grant_starting_team(user.id)
            self.unit.packs.grant_starting_wallet(user.id)
            return self.profile(user.id)

    def profile(self, user_id):
        player = self.players.account(user_id)
        active = self.players.active_lobby(user_id)
        last_finished = self.series.last_finished_lobby(user_id)
        return {
            "displayName": player["display_name"],
            **self.team.read(user_id),
            "activeLobby": active["id"] if active else None,
            "activeSeries": bool(active and active["status"] == "started"),
            "lastFinishedLobby": last_finished["lobby_id"] if last_finished else None,
        }

    def tactics(self, user_id):
        return self.players.list_tactics(user_id)

    def save_tactic(self, user_id, map_name, side, preset, approach=None):
        with self.unit.transaction():
            return self.players.save_tactic(user_id, map_name, side, preset, approach)

    def create_lobby(self, user_id, match_format="mirage"):
        with self.unit.transaction():
            self.players.release_expired_lobbies()
            self.players.lock_account(user_id)
            existing = self.players.active_lobby(user_id)
            if existing:
                if existing["host_id"] == user_id:
                    if existing["match_format"] != match_format:
                        raise GameError("conflict", "Сначала закрой лобби другого формата")
                    return self.lobby(existing["id"], user_id)
                raise GameError("conflict", "Ты уже в другом лобби")
            lobby_id = self.players.create_lobby(user_id, match_format)
            return self.lobby(lobby_id, user_id)

    def join(self, lobby_id, user_id):
        with self.unit.transaction():
            self.players.release_expired_lobbies()
            self.players.lock_account(user_id)
            lobby = self.lock_lobby(lobby_id)
            is_guest = lobby["host_id"] != user_id and self.players.is_member(lobby_id, user_id)
            if is_guest and lobby["status"] == "started":
                return self.lobby(lobby_id, user_id)
            self.require_open(lobby)
            if lobby["host_id"] == user_id:
                raise GameError("conflict", "Это твоё приглашение")
            if not is_guest:
                if len(self.players.members(lobby_id)) == 2:
                    raise GameError("conflict", "В лобби уже два участника")
                if not self.players.add_member(lobby_id, user_id):
                    raise GameError("conflict", "Ты уже в другом лобби")
                self.players.record_guest_joined(lobby_id)
            return self.lobby(lobby_id, user_id)

    def lock_lobby(self, lobby_id):
        lobby = self.players.lock_lobby(lobby_id)
        if lobby is None:
            raise GameError("not_found", "Приглашение или лобби не найдено")
        return lobby

    def require_open(self, lobby):
        if lobby["status"] == "cancelled":
            raise GameError("gone", "Лобби закрыто")
        if lobby["status"] == "finished":
            raise GameError("gone", "Карта уже сыграна")
        if lobby["status"] == "expired" or (not lobby["valid"] and not lobby["guest_joined"]):
            raise GameError("gone", "Срок приглашения истёк")

    def require_member(self, lobby_id, user_id):
        if not self.players.is_member(lobby_id, user_id):
            raise GameError("not_found", "Лобби не найдено")

    def lobby(self, lobby_id, user_id):
        with self.unit.transaction():
            self.require_member(lobby_id, user_id)
            lobby = self.lock_lobby(lobby_id)
            series = self.series.find_by_lobby(lobby_id)
            status = "ready" if lobby["status"] == "started" else lobby["status"]
            if status == "waiting" and not lobby["valid"] and not lobby["guest_joined"]:
                status = "expired"
            response = {
                "id": lobby_id,
                "status": status,
                "series": series,
                "canInvite": lobby["host_id"] == user_id and status == "waiting" and lobby["valid"],
                "canCancel": status in ("waiting", "ready"),
                "participants": [
                    {
                        "name": m["display_name"],
                        "ready": m["ready"],
                        "you": m["telegram_id"] == user_id,
                        "seat": "host" if m["telegram_id"] == lobby["host_id"] else "guest",
                    }
                    for m in self.players.members(lobby_id)
                ],
            }
            if lobby["match_format"] == "bo3":
                self.fill_bo3_lobby(response, series, user_id, lobby["host_id"])
            else:
                side = "T" if lobby["host_id"] == user_id else "CT"
                tactic = tactic_fields(self.mirage_tactics(user_id)[side])
                response["preparation"] = {"map": MIRAGE, "side": side, "preset": tactic["preset"]}
                if tactic["approach"] != DEFAULT_APPROACH:
                    response["preparation"]["approach"] = tactic["approach"]
            return response

    def fill_bo3_lobby(self, response, series, user_id, host_id):
        response.update(format="bo3", preparation=None)
        if series is None:
            return
        seat = self.bo3.seat(host_id, user_id)
        state = self.bo3.state(series["id"], seat)
        response["series"] = state
        response["preparation"] = state["preparation"]
        if any(entry["result"] is not None for entry in state["maps"]):
            response["canCancel"] = False

    def read_series(self, series_id, user_id):
        result = self.series.find_for_player(series_id, user_id)
        if result is None:
            raise GameError("not_found", "Серия не найдена")
        if self.unit.bo3.find(series_id) is not None:
            return self.bo3.read(series_id, user_id)
        return result

    def mirage_tactics(self, user_id):
        return map_tactics(self.players.list_tactics(user_id), MIRAGE)

    def finish_map(self, lobby_id, host_id, members):
        guest_id = next(member["telegram_id"] for member in members if member["telegram_id"] != host_id)
        result = simulate_mirage(self.mirage_tactics(host_id), self.mirage_tactics(guest_id), Random().random)
        self.series.start(lobby_id)
        self.series.finish(lobby_id, result)
        self.players.set_lobby_status(lobby_id, "finished")
        self.players.deactivate_members(lobby_id)

    def ready(self, lobby_id, user_id, value):
        with self.unit.transaction():
            self.require_member(lobby_id, user_id)
            lobby = self.lock_lobby(lobby_id)
            if lobby["status"] == "finished":
                if not value:
                    raise GameError("conflict", "Карта уже сыграна")
                return self.lobby(lobby_id, user_id)
            self.require_open(lobby)
            if lobby["match_format"] == "bo3" and lobby["status"] == "started":
                if not value:
                    raise GameError("conflict", "Серия уже началась")
                return self.lobby(lobby_id, user_id)
            self.players.set_member_ready(lobby_id, user_id, value)
            members = self.players.members(lobby_id)
            if len(members) == 2 and all(member["ready"] for member in members):
                if lobby["match_format"] == "bo3":
                    self.series.start(lobby_id)
                    series = self.series.find_by_lobby(lobby_id)
                    self.bo3.start(series["id"], lobby["host_id"], members)
                    self.players.set_lobby_status(lobby_id, "started")
                else:
                    self.finish_map(lobby_id, lobby["host_id"], members)
            return self.lobby(lobby_id, user_id)

    def cancel(self, lobby_id, user_id):
        with self.unit.transaction():
            self.require_member(lobby_id, user_id)
            lobby = self.lock_lobby(lobby_id)
            if lobby["status"] == "finished":
                raise GameError("conflict", "Карта уже сыграна")
            if lobby["status"] != "cancelled":
                self.require_open(lobby)
                if lobby["match_format"] == "bo3" and lobby["status"] == "started":
                    self.bo3.cancel(self.series.find_by_lobby(lobby_id)["id"])
                else:
                    self.series.cancel_pending(lobby_id)
                self.players.set_lobby_status(lobby_id, "cancelled")
                self.players.deactivate_members(lobby_id)
            return self.lobby(lobby_id, user_id)
