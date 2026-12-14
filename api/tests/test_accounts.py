"""Self-check for guest accounts + usage accounting (no network, temp DB).

Run from api/:  python -m unittest tests.test_accounts -v
"""

import os
import tempfile
import unittest

_DB = os.path.join(tempfile.mkdtemp(), "test-wegent.db")
os.environ["SQLITE_PATH"] = _DB

from app import accounts  # noqa: E402
from app.db import get_db, init_db  # noqa: E402


class GuestAccountTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_guest_lifecycle_and_accounting(self):
        with get_db() as conn:
            guest, token = accounts.create_guest(conn)
        self.assertEqual(guest["kind"], "guest")
        self.assertIsNone(guest["email"])

        with get_db() as conn:
            resolved = accounts.resolve_token(conn, token)
            self.assertEqual(resolved["id"], guest["id"])
            self.assertIsNone(accounts.resolve_token(conn, "not-a-token"))
            self.assertIsNone(accounts.resolve_token(conn, None))

        # Metering weights: sync > location > city detail > listing.
        self.assertEqual(accounts.cost_for("POST", "/api/sync"), 10)
        self.assertEqual(accounts.cost_for("GET", "/api/location"), 5)
        self.assertEqual(accounts.cost_for("GET", "/api/cities/tehran"), 3)
        self.assertEqual(accounts.cost_for("GET", "/api/cities"), 1)
        self.assertEqual(accounts.endpoint_label("/api/cities/tehran"), "/api/cities/{slug}")

        accounts.record_usage(guest["id"], "GET", "/api/cities/tehran", 200, "127.0.0.1")
        accounts.record_usage(guest["id"], "GET", "/api/cities", 200, "127.0.0.1")

        summary = accounts.usage_summary(guest["id"])
        self.assertEqual(summary["total_requests"], 2)
        self.assertEqual(summary["total_units"], 4)
        self.assertEqual(summary["today_requests"], 2)
        self.assertEqual(summary["by_endpoint"][0]["endpoint"], "/api/cities/{slug}")
        self.assertEqual(len(summary["recent"]), 2)

        # Registering upgrades the same row (history preserved), then login works.
        updated = accounts.register_account(guest["id"], "User@Example.com", "correct-horse-9", "Armin")
        self.assertEqual(updated["kind"], "user")
        self.assertEqual(updated["email"], "user@example.com")
        self.assertEqual(updated["id"], guest["id"])
        self.assertEqual(accounts.usage_summary(guest["id"])["total_requests"], 2)

        with self.assertRaises(ValueError):
            accounts.register_account(guest["id"], "other@example.com", "correct-horse-9", None)

        logged_in = accounts.login_account("user@example.com", "correct-horse-9")
        self.assertIsNotNone(logged_in)
        self.assertEqual(logged_in[0]["id"], guest["id"])
        self.assertIsNone(accounts.login_account("user@example.com", "wrong-password"))
        self.assertTrue(accounts._verify_password("correct-horse-9", updated["password_hash"]))
        self.assertFalse(accounts._verify_password("nope-nope", updated["password_hash"]))


class AdminAccountTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_default_admin_seeded_and_idempotent(self):
        admin = accounts.ensure_admin_account()
        self.assertTrue(admin["is_admin"])
        self.assertEqual(admin["kind"], "user")
        self.assertEqual(admin["email"], "admin@wegent.local")
        self.assertEqual(admin["first_name"], "admin")
        self.assertEqual(admin["last_name"], "admin")
        self.assertEqual(admin["display_name"], "admin admin")

        public = accounts.public_account(admin)
        self.assertTrue(public["is_admin"])
        self.assertEqual(public["first_name"], "admin")
        self.assertEqual(public["last_name"], "admin")

        logged_in = accounts.login_account("admin@wegent.local", "admin@wegent.local")
        self.assertIsNotNone(logged_in)
        self.assertEqual(logged_in[0]["id"], admin["id"])
        self.assertTrue(logged_in[0]["is_admin"])
        self.assertIsNone(accounts.login_account("admin@wegent.local", "wrong-password"))

        # Seeding again must not duplicate or reset the password.
        again = accounts.ensure_admin_account()
        self.assertEqual(again["id"], admin["id"])


class ApiKeyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_key_lifecycle(self):
        with get_db() as conn:
            guest, _token = accounts.create_guest(conn)
        user = accounts.register_account(guest["id"], "keys@example.com", "correct-horse-9", "Keys")

        with get_db() as conn:
            row, full_key = accounts.create_api_key(conn, user["id"], "  my script  ")

        self.assertTrue(full_key.startswith(accounts.API_KEY_PREFIX))
        self.assertEqual(row["name"], "my script")
        self.assertEqual(row["key_prefix"], full_key[:11])
        self.assertNotEqual(row["key_hash"], full_key)
        self.assertIsNone(row["last_used_at"])
        self.assertIsNone(row["revoked_at"])

        public = accounts.public_api_key(row)
        self.assertNotIn("key_hash", public)
        self.assertNotIn("api_key", public)

        # Resolving stamps last_used_at and returns the owning user.
        with get_db() as conn:
            resolved = accounts.resolve_presented_token(conn, full_key)
        self.assertEqual(resolved["id"], user["id"])
        self.assertIsNotNone(accounts.list_api_keys(user["id"])[0]["last_used_at"])

        with get_db() as conn:
            self.assertIsNone(accounts.resolve_presented_token(conn, accounts.API_KEY_PREFIX + "bogus"))

        # Legacy wa_ keys (pre-rename) still resolve by hash.
        legacy_key = "wa_" + full_key[len(accounts.API_KEY_PREFIX):] if len(full_key) > len(accounts.API_KEY_PREFIX) else "wa_legacy"
        with get_db() as conn:
            conn.execute(
                "INSERT INTO api_keys (user_id, name, key_hash, key_prefix, created_at) VALUES (?, ?, ?, ?, ?)",
                (user["id"], "legacy", accounts._hash_token(legacy_key), legacy_key[:11], accounts._iso(accounts._now())),
            )
        with get_db() as conn:
            self.assertEqual(accounts.resolve_presented_token(conn, legacy_key)["id"], user["id"])

        # Another user cannot revoke it; the owner can, and it stops resolving.
        with get_db() as conn:
            other_guest, _other_token = accounts.create_guest(conn)
        other = accounts.register_account(other_guest["id"], "other-keys@example.com", "correct-horse-9", "Other")
        self.assertIsNone(accounts.revoke_api_key(other["id"], row["id"]))

        revoked = accounts.revoke_api_key(user["id"], row["id"])
        self.assertIsNotNone(revoked["revoked_at"])
        with get_db() as conn:
            self.assertIsNone(accounts.resolve_presented_token(conn, full_key))
        # Revoking again is idempotent for the owner.
        self.assertIsNotNone(accounts.revoke_api_key(user["id"], row["id"])["revoked_at"])


if __name__ == "__main__":
    unittest.main()
