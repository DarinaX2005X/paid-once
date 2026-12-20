"""Compare tracked Android files against the pinned upstream archive, without extracting it."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from subprocess import check_output
from tarfile import open as open_tar

PIN = '90e096fce21d539ee3d87d2e041afb3b9957df81'
SHA = '1ade6251066a41d237841287e1dfd0da235ae2c4d25358c4ec3486927e140a22'
ROOT = Path(__file__).resolve().parents[1]
parser = ArgumentParser(description=__doc__)
parser.add_argument('archive', type=Path, help='https://codeload.github.com/horizontalsystems/unstoppable-wallet-android/tar.gz/' + PIN)
archive = parser.parse_args().archive
if sha256(archive.read_bytes()).hexdigest() != SHA:
    raise SystemExit('Archive hash changed. Verify upstream before comparing.')
upstream = {}
with open_tar(archive, 'r:gz') as tree:
    for member in tree:
        if member.isfile():
            name = member.name.split('/', 1)[1]
            upstream[name] = sha256(tree.extractfile(member).read()).digest()
tracked = check_output(['git', 'ls-files', '-z', 'android'], cwd=ROOT).decode().strip('\0').split('\0')
totals = {'unchanged': 0, 'changed': 0, 'added': 0}
for path in tracked:
    if not path:
        continue
    name = path.removeprefix('android/')
    if name not in upstream:
        state = 'added'
    elif sha256((ROOT / path).read_bytes()).digest() == upstream[name]:
        state = 'unchanged'
    else:
        state = 'changed'
    if state != 'unchanged':
        print(state, name)
    totals[state] += 1
print(PIN, totals)
print('Only files retained in the fork are compared. See android/README-paid-once.md for omitted modules.')
