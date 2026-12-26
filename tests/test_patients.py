from types import SimpleNamespace

import pytest

from app.modules.patients import service
from tests.conftest import MONDAY, refused

JPG, PNG, WEBP, PDF = b"\xff\xd8\xff\xe0rest", b"\x89PNG\r\n\x1a\nrest", b"RIFF\0\0\0\0WEBPrest", b"%PDF-1.7 rest"


def test_register_and_edit(clinic):
    patient = clinic.post("/patients", clinic.desk, full_name="  Ali Raza ", phone="0300 1234567", contact_consent=False,
                          email="ali@example.com", date_of_birth="1990-02-28", gender="male")
    assert set(patient) == {"id", "patient_no", "full_name", "phone", "email", "gender", "date_of_birth", "address",
                            "medical_alerts", "contact_consent", "created_at"}
    assert (patient["full_name"], patient["phone"], patient["patient_no"]) == ("Ali Raza", "+923001234567", 1)
    assert patient["contact_consent"] is False and len(patient["created_at"]) == 16
    changed = clinic.call("PATCH", f"/patients/{patient['id']}", {"medical_alerts": "Diabetes", "email": None}).json()
    assert changed == patient | {"medical_alerts": "Diabetes", "email": None}
    history = clinic.get("/audit", table="patient_patients", row_id=patient["id"])
    assert set(history[0]) == {"at", "action", "by", "actor", "old_row", "new_row"}
    assert history[0]["by"] == "Olivia Owner" and history[0]["new_row"]["medical_alerts"] == "Diabetes"


@pytest.mark.parametrize("typed, saved", [
    ("0300-1234567", "+923001234567"), ("+92 300 1234567", "+923001234567"), ("00923001234567", "+923001234567"),
    ("3001234567", "+923001234567"), ("923001234567", "+923001234567"), ("(042) 35761234", "+924235761234"),
    ("+44 20 7946 0958", "+442079460958")])
def test_phone_forms(clinic, typed, saved):
    assert clinic.get(f"/patients/{clinic.patient(phone=typed)}")["phone"] == saved


@pytest.mark.parametrize("field, value", [
    ("phone", "12345"), ("phone", "0300 12345678901"), ("phone", "call me"), ("email", "no-at-sign"), ("email", "a@b"),
    ("email", "a@b.com\nBcc: c@d.com"), ("email", "a@b.com, c@d.com"), ("full_name", "   "), ("full_name", None),
    ("full_name", "x\ud800"), ("date_of_birth", "2027-02-01"), ("date_of_birth", "1990-02-30"), ("date_of_birth", "1990-2-3"),
    ("gender", "x"), ("contact_consent", "yes"), ("clinic_id", 2), ("patient_no", 7)])
def test_bad_input_names_the_field(clinic, field, value):
    import json
    body = {"full_name": "Ali", "phone": "03001234567", "contact_consent": True} | {field: value}
    answer = clinic.owner.post("/api/v1/patients", content=json.dumps(body), headers={"Content-Type": "application/json"})
    assert field in refused(answer, "invalid")["fields"]
    assert answer.status_code == 422


def test_search(clinic):
    for n in range(12):
        clinic.patient(f"Patient {n:02}", f"0321 55512{n:02}")
    ali = clinic.patient("Ali Raza", "0300 1234567")
    found = lambda q: [p["id"] for p in clinic.get("/patients", q=q)]
    for q in ("ali", "RAZA", "0300 123", "0300-1234567", "+92300", "1234567", "00923001"):
        assert found(q) == [ali], q
    assert clinic.get("/patients", q="1")[0]["patient_no"] == 1
    assert found("%") == found("_") == [] and len(found("")) == 13 and len(found("0321")) == 12
    assert set(clinic.get("/patients")[0]) == {"id", "patient_no", "full_name", "phone", "medical_alerts"}


def test_visits_hide_notes_from_the_desk(clinic):
    patient = clinic.patient()
    visit = clinic.finished_checkup(patient)
    assert clinic.call("PUT", f"/visits/{visit}/notes", {"notes": "Deep caries"}, clinic.dentist).json()["notes"] == "Deep caries"
    row = clinic.get(f"/patients/{patient}/visits", clinic.dentist)[0]
    assert set(row) == {"id", "kind", "starts_at", "ends_at", "status", "dentist", "treatments", "complaint", "notes"}
    assert row["notes"] == "Deep caries"
    assert clinic.get(f"/patients/{patient}/visits", clinic.desk)[0]["notes"] is None
    assert clinic.get(f"/visits/{visit}", clinic.desk)["notes"] is None
    assert clinic.get("/schedule/day", clinic.desk, branch_id=clinic.branch, day=MONDAY)[0]["notes"] is None
    moved = clinic.call("PATCH", f"/visits/{visit}/status", {"status": "completed"}, clinic.desk).json()
    assert moved["notes"] is None
    assert clinic.get("/checkups/to-assign", clinic.desk, **{"from": MONDAY})[0]["notes"] == "Deep caries"


def test_chart(clinic):
    patient = clinic.patient()
    clinic.post(f"/patients/{patient}/findings", clinic.dentist, tooth="36", surface="MO", condition="caries")
    clinic.job(patient, tooth="36")
    assert clinic.get(f"/patients/{patient}/chart") == [{"tooth": "36", "condition": "caries", "work": "Filling (open)"}]
    refused(clinic.call("POST", f"/patients/{patient}/findings", {"tooth": "99", "condition": "caries"}), "invalid")


def upload(clinic, patient, content, name="x.jpg", kind="xray", **data):
    return clinic.desk.post(f"/api/v1/patients/{patient}/files", files={"file": (name, content)}, data={"kind": kind, **data})


@pytest.mark.parametrize("content, media, ending", [(JPG, "image/jpeg", ".jpg"), (PNG, "image/png", ".png"),
                                                    (WEBP, "image/webp", ".webp"), (PDF, "application/pdf", ".pdf")])
def test_files_round_trip(clinic, settings, content, media, ending):
    patient = clinic.patient()
    new = upload(clinic, patient, content, "../../evil.php", note="OPG")
    assert new.status_code == 201
    row = clinic.get(f"/patients/{patient}/files")[0]
    assert set(row) == {"id", "kind", "note", "uploaded_at"} and row["note"] == "OPG"
    answer = clinic.desk.get(f"/api/v1/files/{new.json()['id']}")
    assert answer.content == content and answer.headers["content-type"] == media
    assert answer.headers["x-content-type-options"] == "nosniff"
    stored = list(settings.files_dir.iterdir())
    assert len(stored) == 1 and stored[0].suffix == ending and "evil" not in stored[0].name


def test_bad_files_leave_nothing_behind(clinic, settings):
    patient = clinic.patient()
    for content in (b"<html><script>alert(1)</script>", b"MZ\x90program", b"", b"<svg onload=x>", b"GIF89a"):
        assert "file" in refused(upload(clinic, patient, content), "invalid")["fields"]
    limit = 10 * 1024 * 1024
    assert upload(clinic, patient, JPG.ljust(limit, b"0")).status_code == 201
    assert "file" in refused(upload(clinic, patient, JPG.ljust(limit + 1, b"0")), "invalid")["fields"]
    assert "file" in refused(upload(clinic, patient, JPG.ljust(limit * 2, b"0")), "invalid")["fields"]
    refused(upload(clinic, patient, JPG, kind="virus"), "invalid")
    refused(upload(clinic, 999, JPG), "not_found")
    assert len(list(settings.files_dir.iterdir())) == 1


def test_no_uploads_when_the_disk_is_almost_full(clinic, settings, monkeypatch):
    patient = clinic.patient()
    monkeypatch.setattr(service.shutil, "disk_usage", lambda _: SimpleNamespace(free=service.KEEP_FREE - 1))
    assert "file" in refused(upload(clinic, patient, JPG), "invalid")["fields"]
    assert list(settings.files_dir.iterdir()) == []


def test_a_stream_without_a_length_is_cut_off_too(clinic):
    sent = []

    def endless():
        yield b'--b\r\nContent-Disposition: form-data; name="file"; filename="x.jpg"\r\n\r\n'
        for _ in range(40):
            sent.append(1)
            yield b"\xff\xd8\xff" + b"0" * 1024 * 1024
    answer = clinic.desk.post("/api/v1/patients/1/files", content=endless(),
                              headers={"Content-Type": "multipart/form-data; boundary=b"})
    refused(answer, "invalid")
