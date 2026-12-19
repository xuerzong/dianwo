"""Extract the verified DirectML.dll from ort-sys's Windows distribution archive."""

import hashlib
import lzma
import pathlib
import shutil
import sys
import tarfile

ARCHIVE_SHA256 = 'f99aaef23f12986abb05924c944d8433521263ad756b462df762a5a982c98405'
DLL_SHA256 = '9c9e6d822561c6c41b90e6994b3e8857cf1d66dbfb1e0c4c799c7c89b4e92da1'

root = pathlib.Path(__file__).resolve().parent.parent


def sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


if len(sys.argv) != 2:
    sys.exit(f'usage: {pathlib.Path(__file__).name} <ort-directml.tar.lzma2>')

archive = pathlib.Path(sys.argv[1])
if not archive.is_file():
    sys.exit(f'archive not found: {archive}')

archive_digest = sha256_file(archive)
if archive_digest != ARCHIVE_SHA256:
    sys.exit(f'unexpected archive sha256: {archive_digest}')

out = root / 'desktop' / 'DirectML.dll'
tmp = out.with_suffix('.dll.tmp')
with archive.open('rb') as handle:
    stream = lzma.open(
        handle,
        format=lzma.FORMAT_RAW,
        filters=[{'id': lzma.FILTER_LZMA2, 'dict_size': 1 << 26}],
    )
    with tarfile.open(fileobj=stream, mode='r|') as tar:
        for member in tar:
            if member.name != 'DirectML.dll':
                continue
            source = tar.extractfile(member)
            if source is None:
                sys.exit('DirectML.dll is not a regular file')
            with source, tmp.open('wb') as dst:
                shutil.copyfileobj(source, dst)
            break
        else:
            sys.exit('DirectML.dll not found in archive')

dll_digest = sha256_file(tmp)
if dll_digest != DLL_SHA256:
    tmp.unlink()
    sys.exit(f'unexpected DirectML.dll sha256: {dll_digest}')

tmp.replace(out)
print(f'Prepared {out} ({out.stat().st_size} bytes)')
