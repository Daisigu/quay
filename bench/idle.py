#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later

import argparse
import csv
import os
import sys
import time
from pathlib import Path


def read_cpu_ticks(pid: int) -> int:
    raw = Path(f"/proc/{pid}/stat").read_text()
    end = raw.rfind(")")
    if end < 0:
        raise RuntimeError(f"/proc/{pid}/stat has no comm field")
    fields = raw[end + 2 :].split()
    utime = int(fields[11])
    stime = int(fields[12])
    return utime + stime


def read_status_value(pid: int, key: str) -> int:
    prefix = f"{key}:"
    for line in Path(f"/proc/{pid}/status").read_text().splitlines():
        if line.startswith(prefix):
            return int(line.split()[1])
    raise RuntimeError(f"{key} missing in /proc/{pid}/status")


def sample(pid: int, duration: int, output: Path) -> None:
    clk_tck = os.sysconf("SC_CLK_TCK")
    if clk_tck <= 0:
        raise RuntimeError(f"invalid CLK_TCK {clk_tck}")

    previous_ticks = read_cpu_ticks(pid)
    previous_switches = read_status_value(pid, "voluntary_ctxt_switches")
    previous_time = time.monotonic()

    with output.open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["cpu_percent", "rss_mib", "voluntary_ctxt_per_s"])
        for _ in range(duration):
            time.sleep(1)
            now = time.monotonic()
            ticks = read_cpu_ticks(pid)
            switches = read_status_value(pid, "voluntary_ctxt_switches")
            rss_kib = read_status_value(pid, "VmRSS")
            elapsed = now - previous_time
            if elapsed <= 0:
                raise RuntimeError("non-positive sample interval")
            cpu_percent = ((ticks - previous_ticks) / clk_tck) / elapsed * 100
            switches_per_s = (switches - previous_switches) / elapsed
            rss_mib = rss_kib / 1024
            writer.writerow([
                f"{cpu_percent:.6f}",
                f"{rss_mib:.6f}",
                f"{switches_per_s:.6f}",
            ])
            handle.flush()
            previous_ticks = ticks
            previous_switches = switches
            previous_time = now


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Writes one CSV row per second: single-core CPU, RSS, and voluntary context switches.",
    )
    parser.add_argument("pid", type=int)
    parser.add_argument("duration", type=int)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if args.duration <= 0:
        print("duration must be greater than 0", file=sys.stderr)
        return 2
    if not Path(f"/proc/{args.pid}").exists():
        print(f"no process {args.pid}", file=sys.stderr)
        return 2
    args.output.parent.mkdir(parents=True, exist_ok=True)
    sample(args.pid, args.duration, args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
