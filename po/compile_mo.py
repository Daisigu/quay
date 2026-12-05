#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Compile a gettext catalog that has no plural forms."""

import struct
import sys
from pathlib import Path


def unquote(token: str) -> str:
    if len(token) < 2 or token[0] != '"' or token[-1] != '"':
        raise ValueError(f'expected a quoted string, got {token!r}')
    body = token[1:-1]
    out: list[str] = []
    index = 0
    escapes = {'n': '\n', 't': '\t', 'r': '\r', '"': '"', '\\': '\\'}
    while index < len(body):
        if body[index] == '\\':
            code = body[index + 1]
            if code not in escapes:
                raise ValueError(f'unsupported escape \\{code}')
            out.append(escapes[code])
            index += 2
            continue
        out.append(body[index])
        index += 1
    return ''.join(out)


def parse(text: str) -> dict[str, str]:
    messages: dict[str, str] = {}
    msgid: list[str] = []
    msgstr: list[str] = []
    mode: str | None = None

    def finish() -> None:
        if mode == 'msgstr':
            messages[''.join(msgid)] = ''.join(msgstr)

    for raw in text.splitlines():
        line = raw.strip()
        if line == '' or line.startswith('#'):
            continue
        if line.startswith('msgid '):
            finish()
            msgid = [unquote(line[6:].strip())]
            msgstr = []
            mode = 'msgid'
            continue
        if line.startswith('msgstr '):
            msgstr = [unquote(line[7:].strip())]
            mode = 'msgstr'
            continue
        if line.startswith('"') and mode == 'msgid':
            msgid.append(unquote(line))
            continue
        if line.startswith('"') and mode == 'msgstr':
            msgstr.append(unquote(line))
            continue
        raise ValueError(f'unexpected line {raw!r}')
    finish()
    if '' not in messages:
        raise ValueError('catalog has no header entry')
    return messages


def compile_mo(messages: dict[str, str]) -> bytes:
    pairs = sorted(messages.items())
    originals = [msgid.encode() + b'\x00' for msgid, _ in pairs]
    translations = [msgstr.encode() + b'\x00' for _, msgstr in pairs]
    count = len(pairs)
    header = 28
    table = count * 8
    originals_table = header
    translations_table = originals_table + table
    blob = translations_table + table
    original_offsets: list[tuple[int, int]] = []
    for item in originals:
        original_offsets.append((len(item) - 1, blob))
        blob += len(item)
    translation_offsets: list[tuple[int, int]] = []
    for item in translations:
        translation_offsets.append((len(item) - 1, blob))
        blob += len(item)

    out = bytearray(struct.pack('<Iiiiiii', 0x950412DE, 0, count, originals_table, translations_table, 0, 0))
    for length, offset in original_offsets:
        out.extend(struct.pack('<II', length, offset))
    for length, offset in translation_offsets:
        out.extend(struct.pack('<II', length, offset))
    for item in originals:
        out.extend(item)
    for item in translations:
        out.extend(item)
    return bytes(out)


def main() -> int:
    if len(sys.argv) != 3:
        print('usage: compile_mo.py input.po output.mo', file=sys.stderr)
        return 2
    messages = parse(Path(sys.argv[1]).read_text())
    Path(sys.argv[2]).write_bytes(compile_mo(messages))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
