from app.core.base import BaseRepository


class AuthRepository(BaseRepository):
    def find_login(self, username: str) -> dict | None:
        return self.one("login_user", username=username)

    def profile(self, user_id: int) -> dict:
        return self.must("user_profile", user=user_id)

    def login_failed(self, user_id: int, lock_until: str) -> None:
        self.one("login_failed", user=user_id, lock_until=lock_until)

    def login_succeeded(self, user_id: int) -> None:
        self.one("login_succeeded", user=user_id)

    def add_token(self, user_id: int, token_hash: str, expires_at: str) -> None:
        self.one("create_token", user=user_id, token_hash=token_hash, expires_at=expires_at)

    def revoke_token(self, token_id: int) -> None:
        self.one("revoke_token", token=token_id)

    def revoke_others(self, staff_id: int, keep: int) -> None:
        self.all("revoke_tokens", staff=staff_id, keep=keep)

    def set_password(self, user_id: int, password_hash: str) -> None:
        self.one("set_password", user=user_id, password_hash=password_hash)

    def set_two_step(self, user_id: int, secret: str | None, enabled: bool) -> None:
        self.one("set_two_step", user=user_id, secret=secret, enabled=enabled)

    def use_code(self, user_id: int, step: int) -> bool:
        return self.one("use_two_step_code", user=user_id, step=step) is not None
