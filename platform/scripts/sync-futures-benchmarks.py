#!/usr/bin/env python3
"""期货综合基准指数增量更新脚本（供 sync-futures-excel.mjs 调用）。

口径（与 cfmmc-daily-equity 技能完全一致，12/25 验证零误差）：
  - 中泰综合基准 (zhongtaiCompositeData / benchmarks.zhongtaiComposite):
      70% 中证1000 (sh000852) + 30% 沪金主力连续 (AU0)，每日再平衡连乘
  - 中信综合基准 (citicCompositeData / benchmarks.citicComposite):
      10% 中证1000 (sh000852) + 10% 沪金主力连续 (AU0) + 80% 中证商品期货指数 (100001.CCI)，每日再平衡连乘

只追加严格晚于既有最新日期的新交易日，绝不改动历史基准点位。
"""
from __future__ import annotations

import argparse
import json
import math
import os
import pathlib
import sys
import time
import urllib.request
from typing import Any

os.environ.setdefault("TQDM_DISABLE", "1")

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
PLATFORM_DIR = SCRIPT_DIR.parent
REPO_ROOT = PLATFORM_DIR.parent
LOCAL_BACKUP_PATH = PLATFORM_DIR / ".local" / "latest.backup.json"
LEGACY_LATEST_PATH = REPO_ROOT / "data" / "latest.json"


def resolve_default_source() -> pathlib.Path:
    if LOCAL_BACKUP_PATH.exists():
        return LOCAL_BACKUP_PATH
    return LEGACY_LATEST_PATH


def fetch_with_retry(label: str, fn, retries: int = 3):
    last_exc = None
    for attempt in range(1, max(1, retries) + 1):
        try:
            res = fn()
            if res:
                return res
            raise ValueError("返回空数据")
        except Exception as exc:
            last_exc = exc
            if attempt < retries:
                time.sleep(attempt * 2)
    raise RuntimeError(f"拉取 {label} 失败: {type(last_exc).__name__}: {last_exc}")


def fetch_zz1000() -> dict[str, float]:
    url = (
        "https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/"
        "CN_MarketData.getKLineData?symbol=sh000852&scale=240&ma=no&datalen=120"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    raw = urllib.request.urlopen(req, timeout=20).read().decode("utf-8")
    rows = json.loads(raw)
    out: dict[str, float] = {}
    for item in rows:
        day = str(item.get("day", ""))[:10]
        close = float(item.get("close", 0))
        if len(day) == 10 and math.isfinite(close) and close > 0:
            out[day] = close
    return out


def fetch_au0() -> dict[str, float]:
    import akshare as ak

    df = ak.futures_zh_daily_sina(symbol="AU0")
    out: dict[str, float] = {}
    for _, row in df.tail(120).iterrows():
        day = str(row["date"])[:10]
        close = float(row["close"])
        if len(day) == 10 and math.isfinite(close) and close > 0:
            out[day] = close
    return out


def fetch_cci() -> dict[str, float]:
    import akshare as ak

    df = ak.futures_index_ccidx(symbol="中证商品期货指数")
    df.columns = [str(c).strip() for c in df.columns]
    out: dict[str, float] = {}
    for _, row in df.tail(120).iterrows():
        day = str(row["日期"])[:10]
        close = float(row["收盘点位"])
        if len(day) == 10 and math.isfinite(close) and close > 0:
            out[day] = close
    return out


def chain_series(
    existing: list[dict[str, Any]],
    components: list[tuple[float, dict[str, float]]],
    max_date: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    if not existing:
        return existing, 0
    series = sorted(existing, key=lambda x: str(x["date"]))
    prev_date = str(series[-1]["date"])
    prev_val = float(series[-1]["value"])

    # 共同可用交易日（所有成分均须有收盘价）
    common_dates = set(components[0][1].keys())
    for _, m in components[1:]:
        common_dates &= set(m.keys())

    if prev_date not in common_dates:
        return series, 0

    todo = sorted(
        d
        for d in common_dates
        if d > prev_date and (not max_date or d <= max_date)
    )
    added = 0
    for d in todo:
        factor = 0.0
        valid = True
        for weight, m in components:
            p0 = m.get(prev_date, 0.0)
            p1 = m.get(d, 0.0)
            if p0 <= 0 or p1 <= 0:
                valid = False
                break
            factor += weight * (p1 / p0)
        if not valid or not math.isfinite(factor) or factor <= 0:
            break
        prev_val = prev_val * factor
        series.append({"date": d, "value": round(prev_val, 6)})
        prev_date = d
        added += 1

    return series, added


def atomic_write_json(target_path: pathlib.Path, data: dict[str, Any]) -> None:
    tmp_path = target_path.with_name(f".{target_path.name}.tmp.{os.getpid()}")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp_path, target_path)


def main() -> int:
    ap = argparse.ArgumentParser(description="增量同步中泰/中信期货综合基准指数")
    ap.add_argument("--source", type=str, default="", help="本地主账本 JSON 路径")
    ap.add_argument("--zt-max-date", type=str, default="", help="中泰综合基准截止日 YYYY-MM-DD")
    ap.add_argument("--citic-max-date", type=str, default="", help="中信综合基准截止日 YYYY-MM-DD")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    source_path = pathlib.Path(args.source).expanduser().resolve() if args.source else resolve_default_source()
    if not source_path.exists():
        print(f"[sync:futures-bench] 未找到主账本: {source_path}", file=sys.stderr)
        return 1

    with open(source_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    zz = fetch_with_retry("中证1000(sh000852)", fetch_zz1000)
    au = fetch_with_retry("沪金主力(AU0)", fetch_au0)
    cci = fetch_with_retry("中证商品期货指数(100001.CCI)", fetch_cci)

    is_v2 = isinstance(data.get("benchmarks"), dict)
    zt_existing = data["benchmarks"].get("zhongtaiComposite", []) if is_v2 else data.get("zhongtaiCompositeData", [])
    ci_existing = data["benchmarks"].get("citicComposite", []) if is_v2 else data.get("citicCompositeData", [])

    zt_next, zt_added = chain_series(
        zt_existing,
        [(0.7, zz), (0.3, au)],
        max_date=args.zt_max_date.strip() or None,
    )
    ci_next, ci_added = chain_series(
        ci_existing,
        [(0.1, zz), (0.1, au), (0.8, cci)],
        max_date=args.citic_max_date.strip() or None,
    )

    if not args.dry_run and (zt_added > 0 or ci_added > 0):
        if is_v2:
            data["benchmarks"]["zhongtaiComposite"] = zt_next
            data["benchmarks"]["citicComposite"] = ci_next
        else:
            data["zhongtaiCompositeData"] = zt_next
            data["citicCompositeData"] = ci_next
        atomic_write_json(source_path, data)

    summary = {
        "ok": True,
        "dryRun": bool(args.dry_run),
        "zhongtai": {
            "added": zt_added,
            "count": len(zt_next),
            "latest": zt_next[-1] if zt_next else None,
        },
        "citic": {
            "added": ci_added,
            "count": len(ci_next),
            "latest": ci_next[-1] if ci_next else None,
        },
    }
    print(f"[sync:futures-bench] Completed: {json.dumps(summary, ensure_ascii=False)}")
    print(f"FUTURES_BENCH_SUMMARY_JSON={json.dumps(summary, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
