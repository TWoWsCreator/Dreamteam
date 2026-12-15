import hmac
import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Cookie, Depends, HTTPException, Path, Response
from pydantic import BaseModel, Field, StrictBool

from ..auth import ExpiredLaunch, InvalidCredentials
from ..domain.errors import GameError
from ..domain.rules import Approach, Map, Preset, Side
from ..domain.simulation import map_chance, tactical_guide
from ..services.game import Game
from .dependencies import create_dependencies

SESSION = "dreamteam_session"
INVITE = re.compile(r"[0-9a-f-]{36}_[0-9a-f]{24}")


class Login(BaseModel):
    initData: str = Field(min_length=1, max_length=16384)


class Invitation(BaseModel):
    code: str = Field(max_length=64)


class Tactic(BaseModel):
    map: Map
    side: Side
    preset: Preset
    approach: Approach | None = None


class TeamReplacement(BaseModel):
    cardId: UUID
    expectedVersion: int = Field(strict=True, ge=1)


class PackOpening(BaseModel):
    offerId: str = Field(min_length=1, max_length=64)
    operationId: UUID
    expectedPrice: int = Field(strict=True, gt=0)


class CardUpgrade(BaseModel):
    operationId: UUID
    expectedPower: int = Field(strict=True, ge=0)
    expectedCost: int = Field(strict=True, gt=0)


class Readiness(BaseModel):
    ready: StrictBool


class LobbyOptions(BaseModel):
    format: Literal["mirage", "bo3"] = "mirage"


class VetoMove(BaseModel):
    turn: int = Field(strict=True, ge=1, le=6)
    map: Map


class MapReadiness(BaseModel):
    number: int = Field(strict=True, ge=1, le=3)


def create_router(database_url, auth, bot_username, secure_cookie):
    router = APIRouter(prefix="/api")
    game, user = create_dependencies(database_url, auth)

    def lobby_response(result):
        if result["canInvite"]:
            code = auth.invite_code(str(result["id"]))
            result["inviteUrl"] = f"https://t.me/{bot_username}?startapp={code}"
        return result

    @router.get("/health")
    def health(service: Game = Depends(game)):
        service.health()
        return {"status": "ok"}

    @router.post("/session")
    def login(body: Login, response: Response, session: str | None = Cookie(default=None, alias=SESSION),
              service: Game = Depends(game)):
        try:
            try:
                player = auth.verify_init_data(body.initData)
            except ExpiredLaunch as failure:
                user_id = auth.verify_session(session or "")
                if user_id != failure.player.id or not service.account_exists(user_id):
                    raise InvalidCredentials
                return service.profile(user_id)
        except InvalidCredentials:
            raise HTTPException(401, "Не удалось подтвердить вход через Telegram") from None
        profile = service.login(player)
        response.set_cookie(
            SESSION, auth.issue_session(player.id), httponly=True, secure=secure_cookie,
            samesite="lax", max_age=86400, path="/api",
        )
        return profile

    @router.get("/me")
    def profile(user_id: int = Depends(user), service: Game = Depends(game)):
        return service.profile(user_id)

    @router.get("/team")
    def team(user_id: int = Depends(user), service: Game = Depends(game)):
        return service.team.read(user_id)

    @router.put("/team/slots/{slot}")
    def replace_team_player(slot: Annotated[int, Path(ge=1, le=5)], body: TeamReplacement,
                            user_id: int = Depends(user), service: Game = Depends(game)):
        return service.team.replace(user_id, slot, body.cardId, body.expectedVersion)

    @router.get("/team/cards/{card_id}/upgrade")
    def upgrade_quote(card_id: UUID, user_id: int = Depends(user), service: Game = Depends(game)):
        return service.upgrades.quote(user_id, card_id)

    @router.post("/team/cards/{card_id}/upgrade")
    def upgrade_card(card_id: UUID, body: CardUpgrade, user_id: int = Depends(user), service: Game = Depends(game)):
        return service.upgrades.upgrade(user_id, card_id, body.operationId, body.expectedPower, body.expectedCost)

    @router.get("/packs")
    def packs(user_id: int = Depends(user), service: Game = Depends(game)):
        return service.packs.catalogue(user_id)

    @router.post("/packs/open")
    def open_pack(body: PackOpening, user_id: int = Depends(user), service: Game = Depends(game)):
        return service.packs.open(user_id, body.offerId, body.operationId, body.expectedPrice)

    @router.get("/tactics")
    def tactics(user_id: int = Depends(user), service: Game = Depends(game)):
        return service.tactics(user_id)

    @router.get("/tactics/guide")
    def tactics_guide():
        return tactical_guide()

    @router.get("/tactics/preview")
    def tactics_preview(map: Map, preset: Preset, approach: Approach,
                        opponentPreset: Preset, opponentApproach: Approach):
        selected = {"preset": preset, "approach": approach}
        opponent = {"preset": opponentPreset, "approach": opponentApproach}
        return {"chance": round(map_chance(map, selected, opponent) * 100)}

    @router.put("/tactics")
    def save_tactic(body: Tactic, user_id: int = Depends(user), service: Game = Depends(game)):
        return service.save_tactic(user_id, body.map, body.side, body.preset, body.approach)

    @router.post("/lobbies")
    def create_lobby(body: LobbyOptions | None = None, user_id: int = Depends(user), service: Game = Depends(game)):
        return lobby_response(service.create_lobby(user_id, body.format if body else "mirage"))

    @router.post("/lobbies/join")
    def join(body: Invitation, user_id: int = Depends(user), service: Game = Depends(game)):
        if not INVITE.fullmatch(body.code):
            raise GameError("not_found", "Приглашение не найдено")
        try:
            lobby_id = UUID(body.code.split("_")[0])
        except ValueError:
            raise GameError("not_found", "Приглашение не найдено") from None
        if not hmac.compare_digest(body.code, auth.invite_code(str(lobby_id))):
            raise GameError("not_found", "Приглашение не найдено")
        return lobby_response(service.join(lobby_id, user_id))

    @router.get("/lobbies/{lobby_id}")
    def lobby(lobby_id: UUID, user_id: int = Depends(user), service: Game = Depends(game)):
        return lobby_response(service.lobby(lobby_id, user_id))

    @router.put("/lobbies/{lobby_id}/ready")
    def ready(lobby_id: UUID, body: Readiness, user_id: int = Depends(user), service: Game = Depends(game)):
        return lobby_response(service.ready(lobby_id, user_id, body.ready))

    @router.delete("/lobbies/{lobby_id}")
    def cancel(lobby_id: UUID, user_id: int = Depends(user), service: Game = Depends(game)):
        return lobby_response(service.cancel(lobby_id, user_id))

    @router.get("/series/{series_id}")
    def series(series_id: UUID, user_id: int = Depends(user), service: Game = Depends(game)):
        return service.read_series(series_id, user_id)

    @router.post("/series/{series_id}/veto")
    def series_veto(series_id: UUID, body: VetoMove, user_id: int = Depends(user),
                    service: Game = Depends(game)):
        return service.bo3.veto(series_id, user_id, body.turn, body.map)

    @router.put("/series/{series_id}/ready")
    def series_ready(series_id: UUID, body: MapReadiness, user_id: int = Depends(user),
                     service: Game = Depends(game)):
        return service.bo3.ready(series_id, user_id, body.number)

    return router
