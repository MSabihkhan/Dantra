from tests.conftest import MONDAY, refused


def test_branches_and_chairs(clinic):
    branch = clinic.post("/branches", name="Gulberg", address="Main Blvd")
    assert branch == {"id": branch["id"], "name": "Gulberg", "address": "Main Blvd", "phone": None}
    changed = clinic.call("PATCH", f"/branches/{branch['id']}", {"phone": "111-222-333"}).json()
    assert changed == branch | {"phone": "111-222-333"}, "a field that is left out keeps its value"
    refused(clinic.call("PATCH", f"/branches/{branch['id']}", {"name": None}), "invalid")
    chair = clinic.post("/chairs", branch_id=branch["id"], name="A")
    assert chair == {"id": chair["id"], "branch_id": branch["id"], "name": "A", "active": True}
    assert clinic.call("PATCH", f"/chairs/{chair['id']}", {"name": "B", "active": False}).json()["active"] is False
    assert [c["name"] for c in clinic.get("/chairs", branch_id=branch["id"])] == ["B"]
    assert len(clinic.get("/chairs")) == 3


def test_staff(clinic):
    row = clinic.get("/staff")[0]
    assert set(row) == {"id", "full_name", "phone", "email", "role", "takes_patients", "active", "username"}
    answer = clinic.call("PATCH", f"/staff/{clinic.desk_id}", {"phone": "0321-4567890"}).json()
    assert answer["phone"] == "+923214567890" and answer["username"] == "desk"
    change = lambda **data: clinic.call("PATCH", f"/staff/{clinic.dentist_id}", data)
    assert change(email="dr@example.com").json()["email"] == "dr@example.com"
    assert change(phone="0321-4567890").json()["email"] == "dr@example.com"  # what is left out stays
    assert change(email="no address").status_code == 422
    assert change(email=None).json()["email"] is None


def test_the_last_active_owner_stays(clinic):
    for change in ({"active": False}, {"role": "dentist"}):
        refused(clinic.call("PATCH", f"/staff/{clinic.owner_id}", change), "invalid")
    clinic.call("PATCH", f"/staff/{clinic.dentist_id}", {"role": "owner"})
    assert clinic.call("PATCH", f"/staff/{clinic.owner_id}", {"active": False}).status_code == 200


def test_new_timetable_replaces_the_old_one_from_its_date(clinic):
    clinic.hours(clinic.dentist_id, "09:00", "12:00", "2027-02-01")
    rows = clinic.hours(clinic.dentist_id, "16:00", "01:00", "2027-01-18")
    assert {(r["start_time"], r["valid_from"], r["valid_to"]) for r in rows} == {
        ("10:00", "2026-01-01", "2027-01-17"), ("16:00", "2027-01-18", None)}
    assert len(clinic.get("/working-hours")) == 7 + 14
    night = clinic.visit_body(clinic.patient(), "00:15", "00:45", "2027-01-19")
    assert clinic.call("POST", "/visits", night).status_code == 201, "a shift past midnight"


def test_timetables_are_kept_per_branch(clinic):
    other = clinic.post("/branches", name="Second")["id"]
    clinic.call("PUT", f"/working-hours/{clinic.dentist_id}", {"branch_id": other, "valid_from": "2026-01-01", "hours": [
        {"weekday": 1, "start_time": "08:00", "end_time": "09:00"}]})
    assert len(clinic.get("/working-hours", dentist_id=clinic.dentist_id)) == 8
    refused(clinic.call("PUT", f"/working-hours/{clinic.desk_id}", {"branch_id": other, "valid_from": MONDAY, "hours": []}),
            "not_a_dentist")


def test_time_off(clinic):
    visit = clinic.book(clinic.patient())
    off = clinic.post("/time-off", dentist_id=clinic.dentist_id, starts_at=f"{MONDAY} 10:00", ends_at=f"{MONDAY} 13:00",
                      reason="Sick")
    assert [v["id"] for v in off["visits_to_move"]] == [visit]
    assert set(off["visits_to_move"][0]) == {"id", "starts_at", "full_name", "phone", "dentist"}
    listed = clinic.get("/time-off", **{"from": MONDAY})
    assert listed[0]["dentist"] == "Dentist" and listed[0]["chair"] is None
    assert clinic.call("DELETE", f"/time-off/{off['id']}").status_code == 204
    assert clinic.get("/time-off", **{"from": MONDAY}) == []
    refused(clinic.call("POST", "/time-off", {"starts_at": f"{MONDAY} 10:00", "ends_at": f"{MONDAY} 09:00", "reason": "x"}),
            "invalid")


def test_price_list(clinic):
    row = clinic.get("/procedures")[0]
    assert set(row) == {"id", "name", "default_price", "default_sessions", "default_minutes", "follow_up_days", "active"}
    refused(clinic.call("POST", "/procedures", {"name": "Filling", "default_price": 1, "default_sessions": 1,
                                                "default_minutes": 30, "active": True}), "already_exists")
    old = clinic.job(clinic.patient())
    changed = clinic.call("PATCH", f"/procedures/{clinic.filling}", {"default_price": 9000, "active": False}).json()
    assert (changed["default_price"], changed["default_sessions"]) == (9000, 1)
    assert len(clinic.get("/procedures")) == 1 and len(clinic.get("/procedures", include_inactive=True)) == 2
    refused(clinic.call("POST", "/jobs", {"patient_id": clinic.patient(), "procedure_id": clinic.filling,
                                          "checkup_skip_reason": "x"}), "invalid")
    assert clinic.get("/dues")[0]["owed"] == 6000 and old, "an assigned treatment keeps its price"


def test_role_and_price_changes_leave_a_trail(clinic, sql):
    clinic.call("PATCH", f"/staff/{clinic.dentist_id}", {"role": "receptionist"})
    clinic.call("PATCH", f"/procedures/{clinic.filling}", {"default_price": 9000})
    staff = clinic.get("/audit", table="core_staff", row_id=clinic.dentist_id)
    price = clinic.get("/audit", table="catalog_procedures", row_id=clinic.filling)
    assert "receptionist" in str(staff[-1]["new_row"]) and staff[-1]["by"]
    assert "9000" in str(price[-1]["new_row"])
