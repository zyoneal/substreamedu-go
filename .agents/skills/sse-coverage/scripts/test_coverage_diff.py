import subprocess
import tempfile
import unittest
from pathlib import Path

import coverage_diff as cov


class CoverageTest(unittest.TestCase):
    def test_go(self):
        profile = """mode: set
example.org/a/pkg/x.go:2.1,4.2 2 1
example.org/a/pkg/x.go:4.3,5.2 1 0
example.org/a/pkg/x.go:6.1,6.9 0 0
"""
        self.assertEqual(cov.go_lines(profile, 'example.org/a/')['pkg/x.go'],
                         {2: True, 3: True, 4: False, 5: False})

    def test_jest(self):
        data = 'SF:src/x.ts\nDA:2,0\nDA:5,3\nend_of_record\n'
        self.assertEqual(cov.jest_lines(data, Path.cwd())['src/x.ts'], {2: False, 5: True})

    def test_diff(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def git(*args):
                subprocess.run(['git', *args], cwd=root, check=True, capture_output=True)
            git('init')
            file = root / 'a b.go'
            file.write_text('one\ntwo\nthree\n')
            git('add', '.')
            git('-c', 'user.name=test', '-c', 'user.email=test@example.org', 'commit', '-m', 'base')
            file.write_text('first\ntwo\nthree\n')
            git('add', '.')
            file.write_text('first\ntwo\nlast\n')
            (root / 'new.go').write_text('line')
            (root / 'other_test.go').write_text('test')
            (root / '.env').write_text('ignored')
            self.assertEqual(cov.changes(root, 'HEAD'), {'a b.go': {1, 3}, 'new.go': {1}})
            with self.assertRaises(subprocess.CalledProcessError):
                cov.changes(root, 'missing-ref')


if __name__ == '__main__':
    unittest.main()
