"""Replay one case with python3 .harness/scripts/test_verify_scope.py Scope.test_staged_move."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

VERIFY = Path(__file__).resolve().parents[2] / "verify.sh"
IAM = "substreamedu-iam-service-go"
DICT = "substreamedu-dictionary-service-go"
FE = "substreamedu-frontend"
ALL = [IAM, DICT, "substreamedu-media-service-go",
       "substreamedu-notification-service-go", "substreamedu-gateway-go"]


class Scope(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        # A pre-commit hook can export paths pointing at the caller's index.
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.email", "test@example.com")
        self.git("config", "user.name", "Harness")
        self.git("config", "commit.gpgsign", "false")
        self.git("config", "core.hooksPath", "/dev/null")
        self.git("config", "diff.renames", "true")
        for folder in [IAM, DICT, FE, "docs"]:
            (self.root / folder).mkdir()
        (self.root / IAM / "old.go").write_text("package old\n")
        self.git("add", ".")
        self.git("commit", "-qm", "baseline")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, env=self.env, check=True)

    def check_scope(self, services, frontend, base="HEAD", full=False):
        env = dict(self.env, HARNESS_ROOT=str(self.root), VERIFY_DRY_RUN="true",
                   BASE_REF=base, FULL_VERIFY=str(full).lower())
        output = subprocess.check_output([str(VERIFY)], env=env, text=True)
        actual = [line for line in output.splitlines() if line.startswith("DRY_RUN_")]
        self.assertEqual(actual, [
            f"DRY_RUN_GO_TOUCHED={str(bool(services)).lower()}",
            f"DRY_RUN_GO_SERVICES={' '.join(services)}",
            f"DRY_RUN_FE_TOUCHED={str(frontend).lower()}",
        ])

    def test_staged_move(self):
        self.git("mv", f"{IAM}/old.go", f"{DICT}/new.go")
        self.check_scope([IAM, DICT], False)

    def test_branch_move_and_untracked_frontend(self):
        self.git("mv", f"{IAM}/old.go", "docs/example.go")
        self.git("commit", "-qm", "move")
        (self.root / FE / "draft.ts").touch()
        self.check_scope([IAM], True, base="HEAD~1")

    def test_literal_arrow_in_filename(self):
        (self.root / FE / "input -> output.ts").touch()
        self.check_scope([], True)

    def test_quoted_path(self):
        (self.root / FE / "line\nbreak.ts").touch()
        self.check_scope(ALL, True)

    def test_large_diff(self):
        # An early grep -q match must not turn SIGPIPE into a missed service.
        (self.root / IAM / "old.go").unlink()
        for i in range(500):
            (self.root / f"z{i}-{'x' * 180}").touch()
        self.check_scope([IAM], False)

    def test_clean_tree(self):
        self.check_scope(ALL, True)

    def test_missing_base(self):
        (self.root / "docs" / "notes.md").touch()
        self.check_scope(ALL, True, base="absent")

    def test_docs_and_full_override(self):
        (self.root / "docs" / "notes.md").touch()
        self.check_scope([], False)
        self.check_scope(ALL, True, full=True)

    def test_mixed_states(self):
        (self.root / IAM / "old.go").unlink()
        (self.root / DICT / "new.go").touch()
        self.git("add", DICT)
        (self.root / FE / "draft.ts").touch()
        self.check_scope([IAM, DICT], True)


if __name__ == "__main__":
    unittest.main(verbosity=2)
