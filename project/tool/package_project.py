"""Package the editable sources into the root projekt.zip used by GitHub Actions."""
from pathlib import Path
import os
import zipfile

source = Path(__file__).resolve().parent.parent
output = source.parent / 'projekt.zip'
temporary = output.with_suffix('.zip.tmp')
files = [source / name for name in ('WERSJA.txt', 'pubspec.yaml', 'pubspec.lock', 'analysis_options.yaml')]
for folder in ('assets', 'config', 'lib', 'tool'):
    files.extend(p for p in (source / folder).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
assert all(p.is_file() and p.is_relative_to(source) for p in files)
with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for file in sorted(files):
        archive.write(file, file.relative_to(source).as_posix())
with zipfile.ZipFile(temporary) as archive:
    assert archive.testzip() is None
    assert archive.read('WERSJA.txt').decode().strip() == (source / 'WERSJA.txt').read_text().strip()
os.replace(temporary, output)
print(f'Created {output.name}: {len(files)} files, version {(source / "WERSJA.txt").read_text().strip()}')
