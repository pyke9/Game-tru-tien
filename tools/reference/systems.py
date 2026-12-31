"""Local structural survey. No scripts executed, no game assets exported."""
import json
import re
import zlib
from collections import Counter
from xml.etree import ElementTree
from catalog import OUT, members, chunks, directory


def entries(rows, key, ext):
    name, size = next(row for row in rows if row[0].endswith('\\' + key + '.pck'))
    data = bytearray()
    for chunk in chunks(name, size):
        data.extend(chunk)
    index = directory(data[-48 * 1024**2:])
    names = {p.lower() for p, *_ in index}
    for path, offset, length, packed in index:
        if not path.endswith(ext):
            continue
        raw = data[offset:offset + packed]
        if packed < length:
            raw = zlib.decompress(raw)
        if len(raw) != length:
            raise ValueError(path)
        yield path, bytes(raw), names


def survey(rows):
    attacks, dialogs, guides, maps, audio = {}, {}, {}, {}, {}
    gfx_headers = {}
    for path, raw, names in entries(rows, 'gfx', ('.att', '.gfx')):
        if path.endswith('.gfx'):
            gfx_headers[path.lower()] = raw[:4].hex()
            continue
        fields = {}
        for line in raw.decode('gb18030', 'replace').splitlines():
            key, sep, value = line.partition(':')
            if sep and key in ('MOXTVersion', 'Path', 'FlyTime', 'FlySpeed', 'Count',
                               'Interv', 'MoveMode', 'DelayTime', 'StayTime', 'IsArea'):
                fields.setdefault(key, []).append(value.strip())
        refs = [v for v in fields.get('Path', []) if v.lower().endswith('.gfx')]
        fields['linked'] = [v for v in refs if ('gfx\\' + v.lower()) in names]
        fields['missing'] = [v for v in refs if v not in fields['linked']]
        attacks[path] = fields
    for path, raw, _ in entries(rows, 'interfaces', '.xml'):
        try:
            root = ElementTree.fromstring(raw)
            dialogs[path] = [root.tag, root.get('Width'), root.get('Height'), Counter(c.tag for c in root)]
        except (ElementTree.ParseError, ValueError, LookupError):
            dialogs[path] = None
    for path, raw, _ in entries(rows, 'script', '.script'):
        text = raw.decode('utf8', 'replace')
        steps = re.search(r'(?m)^#steps\s+"([^"]*)"', text)
        guides[path] = len(steps[1].split(r'\r')) if steps and steps[1] else 0
    for path, raw, _ in entries(rows, 'sfx', '.wav'):
        audio[path] = raw[:4] == b'RIFF' and raw[8:12] == b'WAVE'
    xyz = r'(-?[0-9.]+)\s+(-?[0-9.]+)\s+(-?[0-9.]+)'
    for name, size in rows:
        if not name.endswith(('\\region.clt', '\\precinct.clt')):
            continue
        raw = b''.join(chunks(name, size))
        text = raw.decode('utf-16' if raw.startswith(b'\xff\xfe') else 'gb18030', 'replace')
        lines = [s.strip() for s in text.splitlines() if s.strip()]
        points, zones, transfers = [], [], []
        for i, line in enumerate(lines):
            if line == '[trans]' and i+4 < len(lines):
                header = lines[i+1].split()
                triples = [s.replace(',', ' ') for s in lines[i+2:i+5]]
                if header and all(re.fullmatch(r'-?\d+', v) for v in header) and all(
                        re.fullmatch(xyz, s) for s in triples):
                    transfers.append([list(map(int, header)), *[list(map(float, s.split())) for s in triples]])
            match = re.fullmatch(r'"([^"]+)"\s+' + xyz, line)
            if match:
                points.append([match[1], *map(float, match.groups()[1:])])
            if line == '[region]' and i+2 < len(lines):
                header = lines[i+2].split()
                count = int(header[-1]) if header and header[-1].isdigit() else 0
                coords = lines[i+3:i+3+count]
                if count >= 3 and len(coords) == count and all(re.fullmatch(xyz, c) for c in coords):
                    zones.append([lines[i+1], count])
        maps[name] = dict(points=points, regions=lines.count('[region]'), zones=zones,
                          trans=lines.count('[trans]'), transfers=transfers,
                          version=next((s for s in lines if s.startswith('version')), None))
    return dict(attacks=attacks, dialogs=dialogs, guides=guides, maps=maps, audio=audio,
                gfx_headers=gfx_headers)


if __name__ == '__main__':
    result = survey(members())
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'systems.json').write_text(json.dumps(result, ensure_ascii=False), encoding='utf8')
    print({k: len(v) for k, v in result.items()})
