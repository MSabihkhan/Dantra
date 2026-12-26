import re
import secrets
import shutil
from pathlib import Path
from typing import BinaryIO

from app.core.base import BaseService
from app.core.errors import AppError, invalid
from app.core.permissions import PermissionPolicy
from app.modules.patients.repository import PatientRepository

MAX_FILE = 10 * 1024 * 1024
KEEP_FREE = 2 * 1024 ** 3  # the database is on the same disk, and must always be able to save
FILE_TYPES = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf"}


def detect_type(content: bytes) -> str | None:
    """The extension that matches the content. The name the browser sent is ignored."""
    if content.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return ".webp"
    if content.startswith(b"%PDF-"):
        return ".pdf"
    return None


def phone_digits(text: str) -> str | None:
    """'0300 123' -> '92300123', to look inside +92300123... ; None if the text is not part of a phone number."""
    if not re.fullmatch(r"[0-9+\-\s()]+", text):
        return None
    digits = re.sub(r"[^0-9]", "", text)
    if len(digits) < 3:
        return None
    if digits.startswith("00"):
        return digits[2:]
    return "92" + digits[1:] if digits.startswith("0") else digits


class PatientService(BaseService[PatientRepository]):
    repository = PatientRepository

    def search(self, text: str) -> list[dict]:
        text = text.strip()
        name = re.sub(r"([\\%_])", r"\\\1", text)  # typed % and _ are ordinary characters
        with self.read() as repo:
            return repo.search(name, phone_digits(text))

    def register(self, data: dict) -> dict:
        with self.write() as repo:
            return repo.patient(repo.add(data))

    def get(self, patient_id: int) -> dict:
        with self.read() as repo:
            return repo.patient(patient_id)

    def update(self, patient_id: int, changes: dict) -> dict:
        with self.write() as repo:
            repo.update(repo.patient(patient_id) | changes)
            return repo.patient(patient_id)

    def visits(self, patient_id: int) -> list[dict]:
        with self.read() as repo:
            repo.patient(patient_id)
            visits = repo.visits(patient_id)
        if not PermissionPolicy.allows(self.principal, "visit_notes"):
            visits = [v | {"notes": None} for v in visits]
        return visits

    def chart(self, patient_id: int) -> list[dict]:
        with self.read() as repo:
            repo.patient(patient_id)
            return repo.chart(patient_id)

    def add_finding(self, patient_id: int, data: dict) -> dict:
        with self.write() as repo:
            repo.patient(patient_id)
            return {"id": repo.add_finding(patient_id, self.principal.staff_id, **data)}

    def files(self, patient_id: int) -> list[dict]:
        with self.read() as repo:
            repo.patient(patient_id)
            return repo.files(patient_id)

    def attach_file(self, patient_id: int, upload: BinaryIO, kind: str, note: str | None) -> dict:
        content = upload.read(MAX_FILE + 1)
        if len(content) > MAX_FILE:
            raise invalid("file", "The file is larger than 10 MB.")
        extension = detect_type(content)
        if extension is None:
            raise invalid("file", "Only JPG, PNG, WebP and PDF files can be added.")
        self.settings.files_dir.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(self.settings.files_dir).free < KEEP_FREE:
            raise invalid("file", "There is no room for more files right now. Please tell us.")
        path = self.settings.files_dir / (secrets.token_hex(16) + extension)
        try:
            with self.write() as repo:
                repo.patient(patient_id)
                path.write_bytes(content)
                return {"id": repo.add_file(patient_id, self.principal.staff_id, kind, path.name, note)}
        except BaseException:
            path.unlink(missing_ok=True)  # no file without its row
            raise

    def file(self, file_id: int) -> tuple[Path, str]:
        with self.read() as repo:
            path = self.settings.files_dir / repo.file(file_id)["storage_key"]
        if not path.is_file():
            raise AppError("not_found")
        return path, FILE_TYPES[path.suffix]
