import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl


LAUNCH_MAX_AGE_SECONDS = 900
LAUNCH_FUTURE_TOLERANCE_SECONDS = 30
SESSION_TTL_SECONDS = 86400


class InvalidCredentials(ValueError):
    pass


@dataclass(frozen=True)
class TelegramUser:
    id: int
    name: str


class ExpiredLaunch(InvalidCredentials):
    def __init__(self, player: TelegramUser):
        super().__init__("Telegram launch data expired")
        self.player = player


class TelegramAuth:
    def __init__(self, bot_token: str, clock=time.time):
        self.clock = clock
        self.init_key = hmac.digest(b"WebAppData", bot_token.encode(), "sha256")
        self.session_key = hmac.digest(bot_token.encode(), b"dreamteam-session", "sha256")
        self.invite_key = hmac.digest(bot_token.encode(), b"dreamteam-invite", "sha256")

    def verify_init_data(self, raw: str) -> TelegramUser:
        try:
            pairs = parse_qsl(raw, strict_parsing=True, keep_blank_values=True, max_num_fields=32)
            fields = dict(pairs)
            if len(fields) != len(pairs):
                raise ValueError
            supplied = fields.pop("hash")
            check_string = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
            expected = hmac.new(self.init_key, check_string.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(supplied, expected):
                raise ValueError
            age = int(self.clock()) - int(fields["auth_date"])
            if age < -LAUNCH_FUTURE_TOLERANCE_SECONDS:
                raise ValueError

            user = json.loads(fields["user"])
            user_id = user["id"]
            if type(user_id) is not int or not 0 < user_id < 2**52:
                raise ValueError
            name = " ".join(x for x in (user.get("first_name"), user.get("last_name")) if x)
            player = TelegramUser(user_id, name.strip()[:128] or "Игрок")
        except (TypeError, ValueError, KeyError) as exc:
            raise InvalidCredentials from exc

        if age > LAUNCH_MAX_AGE_SECONDS:
            raise ExpiredLaunch(player)
        return player

    def issue_session(self, user_id: int) -> str:
        body = f"{user_id}.{int(self.clock()) + SESSION_TTL_SECONDS}"
        signature = hmac.digest(self.session_key, body.encode(), "sha256").hex()
        return f"{body}.{signature}"

    def verify_session(self, token: str) -> int:
        try:
            user, expiry, signature = token.split(".")
            expected = hmac.digest(self.session_key, f"{user}.{expiry}".encode(), "sha256").hex()
            if not hmac.compare_digest(signature, expected) or int(expiry) <= self.clock():
                raise ValueError
            return int(user)
        except (TypeError, ValueError) as exc:
            raise InvalidCredentials from exc

    def invite_code(self, lobby_id: str) -> str:
        checksum = hmac.digest(self.invite_key, lobby_id.encode(), "sha256").hex()[:24]
        return f"{lobby_id}_{checksum}"
