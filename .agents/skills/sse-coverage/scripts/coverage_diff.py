"""Report changed lines covered by Go blocks or Jest line counters."""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def output(root, *args):
    return subprocess.check_output(args, cwd=root, text=True)


def changes(root, base):
    root = root.resolve()
    commit = output(root, 'git', 'merge-base', base, 'HEAD').strip()
    tracked = output(root, 'git', 'diff', '--no-renames', '--relative', '--name-only',
                     '-z', commit, '--', '.').split('\0')
    new = set(output(root, 'git', 'ls-files', '-z', '--others', '--exclude-standard',
                     '--', '.').split('\0'))
    result = {}
    for name in sorted(set(tracked) | new):
        file = root / name
        if not name.endswith(('.go', '.ts', '.tsx', '.js', '.jsx')):
            continue
        if re.search(r'(_test\.go|\.(test|spec)\.[jt]sx?|\.d\.ts)$', name):
            continue
        if file.is_symlink() or not file.is_file() or root not in file.resolve().parents:
            continue
        if name in new:
            with file.open() as source:
                lines = set(range(1, 1 + sum(1 for _ in source)))
        else:
            diff = output(root, 'git', '--literal-pathspecs', 'diff', '--no-ext-diff',
                          '--no-textconv', '-U0', commit, '--', name)
            lines = set()
            for start, size in re.findall(r'^@@ -[0-9,]+ \+(\d+)(?:,(\d+))? @@', diff, re.M):
                lines.update(range(int(start), int(start) + int(size or 1)))
        if lines:
            result[name] = lines
    return result


def go_lines(profile, prefix):
    files = {}
    for row in profile.splitlines()[1:]:
        name, block = row.rsplit(':', 1)
        if not name.startswith(prefix):
            continue
        span, count, hits = block.split()
        if int(count):
            lines = files.setdefault(name[len(prefix):], {})
            start, end = [int(p.split('.')[0]) for p in span.split(',')]
            for line in range(start, end + 1):
                lines[line] = lines.get(line, True) and int(hits) > 0
    return files


def jest_lines(profile, root):
    files = {}
    for row in profile.splitlines():
        if row.startswith('SF:'):
            lines = files.setdefault(os.path.relpath(root / row[3:], root), {})
        elif row.startswith('DA:'):
            line, hits = row[3:].split(',')[:2]
            lines[int(line)] = int(hits) > 0
    return files


def measure(root, tmp):
    if (root / 'go.mod').exists():
        profile = tmp / 'go.out'
        prefix = json.loads(output(root, 'go', 'mod', 'edit', '-json'))['Module']['Path']
        subprocess.run(['go', 'test', '-coverprofile=' + str(profile), './...'],
                       cwd=root, check=True)
        return go_lines(profile.read_text(), prefix + '/')
    subprocess.run(['npm', 'test', '--', '--watchAll=false', '--coverage',
                    '--coverageReporters=lcovonly', '--coverageDirectory=' + str(tmp),
                    '--collectCoverageFrom=src/**/*.{js,jsx,ts,tsx}'],
                   cwd=root, check=True, env=dict(os.environ, CI='true'))
    return jest_lines((tmp / 'lcov.info').read_text(), root)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', default='origin/main')
    parser.add_argument('--list', action='store_true', help='only list changed sources')
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[4]
    roots = sorted(repo.glob('substreamedu-*-go')) + [repo / 'substreamedu-frontend']
    found = False
    for root in roots:
        changed = changes(root, args.base)
        if not changed:
            continue
        found = True
        print(root.name, flush=True)
        if args.list:
            print(*changed, sep='\n')
            continue
        with tempfile.TemporaryDirectory() as directory:
            profile = measure(root, Path(directory))
        for name, delta in changed.items():
            counters = profile.get(name, {})
            measured = delta.intersection(counters)
            missed = sorted(i for i in measured if not counters[i])
            if not measured:
                print(name, 'no counters on changed lines' if counters else 'no profile data')
            else:
                print(name, f'{len(measured)-len(missed)}/{len(measured)} covered',
                      'missed:', ', '.join(map(str, missed)) or '-')
    if not found:
        print('No changed source lines.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
