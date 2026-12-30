"""Read-only RAR inventory. Run from project root with Python 3.10+."""
from collections import Counter
from pathlib import Path
from html import escape
import argparse
import json
import re
import shutil
import subprocess
import zlib

ROOT = Path(__file__).resolve().parents[2] / "reference"
ENTRY = re.compile(r"^\s*([.A-Z]+)\s+(\d+)\s+\S+\s+\d+:\d+\s+(.+)$")
SAMPLE = 24_000_000
KINDS = {b"MOXB", b"MOXT", b"DDS "}


def inventory(listing):
    rows = []
    for line in listing.splitlines():
        match = ENTRY.match(line)
        if match and "D" not in match[1]:
            rows.append((match[3], int(match[2])))
    if not rows:
        raise ValueError("Unrecognized UnRAR listing")
    return rows


def scan(data):
    # Count header candidates only. Never assume a complete asset or inflate
    # unbounded data from a candidate embedded inside another stream.
    counts = Counter()
    for pos in re.finditer(rb"x[\x01\x5e\x9c\xda]", data):
        try:
            head = zlib.decompressobj().decompress(data[pos.start():pos.start()+256], 128)
        except zlib.error:
            continue
        if head[:4] in KINDS:
            if head[:4] == b"DDS " and head[4:8] != b"|\0\0\0":
                continue
            counts[head[:4].decode().strip()] += 1
    return dict(counts)


def sample(command, name, size, *, budget=None):
    if not re.fullmatch(r"[\w. \\/-]+", name) or name.startswith(("-", "@")):
        raise ValueError("Unsupported member name")
    limit = min(size, SAMPLE if budget is None else budget)
    if limit < 0:
        raise ValueError("Invalid sample size")
    with subprocess.Popen([*command, name], stdout=subprocess.PIPE,
                          stdin=subprocess.DEVNULL) as proc:
        try:
            data = proc.stdout.read(limit)
            if size <= limit and proc.wait(timeout=15):
                raise ValueError("UnRAR read error")
            if len(data) != limit:
                raise ValueError("Incomplete sample")
        finally:
            if proc.poll() is None:
                proc.kill()
    return data


def report(rows, command):
    packs = []
    for name, size in rows:
        if not name.lower().endswith((".pck", ".pkx")):
            continue
        item = dict(name=name, size=size, bytes_read=0, candidates={})
        try:
            data = sample(command, name, size)
            item.update(bytes_read=len(data), candidates=scan(data))
        except (ValueError, subprocess.TimeoutExpired) as err:
            item["error"] = str(err)
        packs.append(item)
    return dict(files=len(rows), extensions=Counter(Path(n).suffix.lower() or "(none)" for n,_ in rows),
                packages=packs, complete_assets=None)


def page(result):
    table = []
    for item in result["packages"]:
        hits = item["candidates"]
        cells = [escape(item["name"].split("element\\")[-1]), f'{item["size"]:,}',
                 f'{item["bytes_read"]:,}', *(str(hits.get(k,0)) for k in ("DDS","MOXB","MOXT")),
                 escape(item.get("error", ""))]
        table.append("<tr>" + "".join(f"<td>{v}</td>" for v in cells) + "</tr>")
    return """<!doctype html><html lang="vi"><meta charset="utf-8">
<title>Vân Tiêu Lục · Kiểm kê cục bộ</title>
<style>body{background:#102328;color:#edf3ec;font:16px system-ui;margin:4vw}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:9px;text-align:right;border-bottom:1px solid #345056}
th:first-child,td:first-child{text-align:left}th,h1{color:#e9c983}
tr:hover{background:#214249}</style><h1>Kiểm kê tài nguyên · Bản cục bộ</h1>""" + (
        f'<p>{result["files"]:,} tệp trong RAR · {len(table)} gói PCK/PKX</p>'
        '<p>Đọc từ byte 0, tối đa 24 MB mỗi gói. Ba cột định dạng đếm dấu hiệu đầu khối zlib. '
        'Chưa xác minh số tài nguyên hoàn chỉnh. Số 0 chỉ áp dụng cho mẫu đã đọc.</p>'
        '<table><tr><th>Gói<th>Dung lượng (byte)<th>Đã đọc (byte)<th>DDS<th>MOXB<th>MOXT<th>Lỗi</tr>'
        + "".join(table) + "</table></html>")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--unrar", default=shutil.which("unrar") or r"C:\Program Files\WinRAR\UnRAR.exe")
    args = parser.parse_args()
    archive = args.archive.resolve(strict=True)
    if not archive.is_relative_to(ROOT.resolve()) or archive.suffix.lower() != ".rar":
        parser.error("Select a .rar in reference/")
    opts = ["-p-", "-c-", "-scur", str(archive)]
    listing = subprocess.check_output([args.unrar, "l", *opts], stdin=subprocess.DEVNULL)
    rows = inventory(listing.decode("utf-16le" if b"\0" in listing[:50] else "utf-8"))
    result = report(rows, [args.unrar, "p", "-inul", "-p-", str(archive)])
    out = ROOT / "reports" / archive.stem
    out.mkdir(exist_ok=True, parents=True)
    (out / "inventory.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf8")
    (out / "index.html").write_text(page(result), encoding="utf8")
    print(len(rows), len(result["packages"]), "errors:", sum("error" in p for p in result["packages"]))


