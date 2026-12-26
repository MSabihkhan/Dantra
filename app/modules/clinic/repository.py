from app.core.base import BaseRepository


class ClinicRepository(BaseRepository):
    def branches(self) -> list[dict]:
        return self.all("list_branches")

    def add_branch(self, **data) -> int:
        return self.one("create_branch", **data)["id"]

    def update_branch(self, branch_id: int, **data) -> None:
        self.must("update_branch", branch=branch_id, **data)

    def chairs(self, branch_id: int | None) -> list[dict]:
        return self.all("list_chairs", branch=branch_id)

    def chair(self, chair_id: int) -> dict:
        return self.must("get_chair", chair=chair_id)

    def add_chair(self, branch_id: int, name: str) -> int:
        return self.one("create_chair", branch=branch_id, name=name)["id"]

    def update_chair(self, chair_id: int, name: str, active: bool) -> None:
        self.must("update_chair", chair=chair_id, name=name, active=active)

    def all_staff(self) -> list[dict]:
        return self.all("list_staff")

    def add_staff(self, full_name: str, phone: str | None, email: str | None, role: str, takes_patients: bool) -> int:
        return self.one("create_staff", name=full_name, phone=phone, email=email, role=role,
                        takes_patients=takes_patients)["id"]

    def add_login(self, staff_id: int, username: str, password_hash: str, must_change: bool) -> None:
        self.one("create_user", staff=staff_id, username=username, password_hash=password_hash, must_change=must_change)

    def update_staff(self, staff: dict) -> None:
        self.must("update_staff", staff=staff["id"], **{k: staff[k] for k in (
            "full_name", "phone", "email", "role", "takes_patients", "active")})

    def active_owners(self) -> int:
        return self.one("active_owners")["owners"]

    def reset_login(self, staff_id: int, password_hash: str) -> None:
        self.must("reset_login", staff=staff_id, password_hash=password_hash)

    def sign_out(self, staff_id: int) -> None:
        self.all("revoke_tokens", staff=staff_id, keep=None)

    def hours(self, dentist_id: int | None, today: str) -> list[dict]:
        return self.all("list_working_hours", dentist=dentist_id, today=today)

    def replace_hours(self, dentist_id: int, branch_id: int, valid_from: str, last_day: str, shifts: list[dict]) -> None:
        self.all("end_working_hours", dentist=dentist_id, branch=branch_id, last_day=last_day)
        self.all("delete_working_hours", dentist=dentist_id, branch=branch_id, valid_from=valid_from)
        for s in shifts:
            self.one("add_working_hours", dentist=dentist_id, branch=branch_id, valid_from=valid_from,
                     weekday=s["weekday"], from_time=s["start_time"], to_time=s["end_time"])

    def time_off(self, day: str) -> list[dict]:
        return self.all("list_time_off", day=day)

    def add_time_off(self, **data) -> int:
        return self.one("add_time_off", **data)["id"]

    def visits_to_move(self, time_off_id: int) -> list[dict]:
        return self.all("visits_hit_by_time_off", time_off=time_off_id)

    def delete_time_off(self, time_off_id: int) -> None:
        self.must("delete_time_off", time_off=time_off_id)
