"""Stream bounded DDS samples to gallery.mjs without extracting game files."""
import sys
import base64
from inventory import ROOT, inventory, sample, re, json, zlib, subprocess, shutil

rar = (ROOT / sys.argv[1]).resolve(strict=True)
if rar.parent != ROOT or rar.suffix.lower() != ".rar":
    raise ValueError("Expected a RAR filename under reference/")
exe = shutil.which("unrar") or r"C:\Program Files\WinRAR\UnRAR.exe"
listing = subprocess.check_output([exe, "l", "-p-", "-c-", "-scur", str(rar)])
for name, size in inventory(listing.decode("utf-16le" if b"\0" in listing[:50] else "utf8")):
    if not name.endswith((".pck", ".pkx")):
        continue
    buf = sample([exe, "p", "-inul", "-p-", str(rar)], name, size)
    for hit in re.finditer(rb"x[\x01\x5e\x9c\xda]", buf):
        start = hit.start()
        try:
            if zlib.decompressobj().decompress(buf[start:start+256], 4) != b"DDS ":
                continue
        except zlib.error:
            continue
        entry = dict(pack=name.split("\\")[-1], offset=start)
        try:
            stream = zlib.decompressobj()
            raw = stream.decompress(buf[start:start+4200000], 4194304)
            if stream.eof:
                entry["data"] = base64.b64encode(raw).decode()
            else:
                entry["error"] = "Khối vượt giới hạn hoặc bị cắt ở cuối mẫu"
        except zlib.error:
            entry["error"] = "Khối nén lỗi"
        print(json.dumps(entry))
