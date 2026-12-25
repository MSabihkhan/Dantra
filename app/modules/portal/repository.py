import json

from app.core.base import BaseRepository


class PortalRepository(BaseRepository):
    # ----- Settings and links -----
    def settings(self) -> dict:
        return self.must("get_portal_settings")

    def save_settings(self, settings: dict) -> None:
        self.must("save_portal_settings", **settings)

    def link_version(self, patient_id: int) -> int:
        return self.one("get_link_version", patient=patient_id)["version"]

    def replace_link(self, patient_id: int) -> int:
        return self.one("replace_link", patient=patient_id)["version"]

    def link_owner(self, patient_id: int, version: int) -> dict | None:
        return self.one("link_owner", patient=patient_id, version=version)

    def add_session(self, patient_id: int, version: int, token_hash: str, expires_at: str) -> None:
        self.one("create_portal_session", patient=patient_id, version=version, token_hash=token_hash,
                 expires_at=expires_at)

    # ----- What the patient sees and does -----
    def clinic(self) -> dict:
        return {"name": self.must("clinic_name")["name"], "branches": self.all("list_branches")}

    def visits(self, patient_id: int) -> list[dict]:
        return [row | {"treatments": json.loads(row["treatment_names"])}
                for row in self.all("patient_visits", patient=patient_id)]

    def slots(self, visit: dict, patient_id: int, minutes: int, day: str, days: int, now: str) -> list[dict]:
        return self.all("free_slots", branch=visit["branch_id"], dentist=visit["dentist_id"], day=day, days=days,
                        minutes=minutes, step=30, limit=2000, now=now, patient=patient_id, ignore_session=visit["id"])

    def move(self, visit: dict, slot: dict) -> bool:
        return self.one("reschedule_session", session=visit["id"], start=slot["slot_start"], end=slot["slot_end"],
                        dentist=visit["dentist_id"], chair=slot["chair_id"], override_reason=None) is not None

    def cancel(self, visit_id: int, reason: str) -> None:
        self.must("cancel_session", session=visit_id, reason=reason)

    def close_requests(self, visit_id: int, patient_id: int) -> None:
        self.all("close_visit_requests", session=visit_id, patient=patient_id)

    def add_request(self, visit_id: int, patient_id: int, kind: str, wanted_start: str | None,
                    message: str | None) -> None:
        self.must("request_change", session=visit_id, patient=patient_id, kind=kind, wanted_start=wanted_start,
                  message=message)

    def withdraw_request(self, request_id: int, patient_id: int) -> None:
        self.must("withdraw_request", request=request_id, patient=patient_id)
