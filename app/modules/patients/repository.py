from app.core.base import BaseRepository


def _columns(patient: dict) -> dict:
    return {"name": patient["full_name"], "alerts": patient["medical_alerts"], "consent": patient["contact_consent"],
            **{k: patient[k] for k in ("phone", "email", "gender", "date_of_birth", "address")}}


class PatientRepository(BaseRepository):
    def search(self, text: str, phone: str | None) -> list[dict]:
        return self.all("search_patients", text=text, phone=phone)

    def add(self, patient: dict) -> int:
        return self.one("create_patient", patient_no=self.next_number("patient"), **_columns(patient))["id"]

    def update(self, patient: dict) -> None:
        self.must("update_patient", patient=patient["id"], **_columns(patient))

    def visits(self, patient_id: int) -> list[dict]:
        return self.all("patient_visit_list", patient=patient_id)

    def chart(self, patient_id: int) -> list[dict]:
        return self.all("dental_chart", patient=patient_id)

    def add_finding(self, patient_id: int, staff_id: int, **data) -> int:
        return self.one("add_tooth_finding", patient=patient_id, staff=staff_id, **data)["id"]

    def files(self, patient_id: int) -> list[dict]:
        return self.all("list_patient_files", patient=patient_id)

    def file(self, file_id: int) -> dict:
        return self.must("get_file", file=file_id)

    def add_file(self, patient_id: int, staff_id: int, kind: str, storage_key: str, note: str | None) -> int:
        return self.one("add_patient_file", patient=patient_id, staff=staff_id, kind=kind,
                        storage_key=storage_key, note=note)["id"]
