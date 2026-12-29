#!/usr/bin/env python3
"""九宫格演示组合（NINE-01 ~ NINE-09）每日增量同步脚本（资产管理平台 v2）。

数据源（akshare 免费公开行情，无需 API key）：
  - NINE-01 A股      沪深300         ak.stock_zh_index_daily_tx("sh000300")
  - NINE-02 港股     恒生指数        ak.stock_hk_index_daily_sina("HSI")
  - NINE-03 美股     标普500         ak.index_us_stock_sina(".INX")
  - NINE-04 中国债券 上证国债指数     ak.stock_zh_index_daily_tx("sh000012")
  - NINE-05 可转债   中证转债        ak.stock_zh_index_daily_tx("sh000832")
  - NINE-06 美元债   IEF (7-10Y美债) ak.stock_us_daily("IEF")
  - NINE-07 黄金     COMEX黄金       ak.futures_foreign_hist("GC")
  - NINE-08 原油     NYMEX WTI       ak.futures_foreign_hist("CL")
  - NINE-09 REITs    RWO             ak.stock_us_daily("RWO")

核心口径：
  1. 以沪深300交易日为主日历，其余序列 reindex(主日历).ffill().bfill() 对齐。
  2. 归一化公式：value_t = round(100000 * close_t / close_2024-01-02)。
  3. 只追加严格晚于既有最新日期的新交易日，绝不改动任何历史数据点。
  4. 九个数据源采用全有或全无原子语义：任一源在重试后仍失败则直接报错退出，不写入半份数据。
  5. 更新演示账户 006 的 lastReview 与各 allocation.lastUpdate，并在出现新交易日（或既有九宫格末日晚于全局基准日）时同步推进全局 snapshotDate，休市日无新数据时保持不变。

推荐运行方式（必须清空 PYTHONPATH，避免 py3.14 venv 干扰 anaconda 的 pandas/numpy）：
    PYTHONPATH= /opt/anaconda3/bin/python3 platform/scripts/sync-nine-grid.py [--dry-run]
"""
from __future__ import annotations

import argparse
import copy
import datetime as dt
import json
import math
import os
import pathlib
import shutil
import sys
import time
from typing import Any, Callable
from zoneinfo import ZoneInfo

# 关闭 akshare 内部 tqdm 进度条，避免在自动化日志中输出大量控制字符
os.environ.setdefault("TQDM_DISABLE", "1")

START_DATE = "2024-01-01"
BASE_DATE = "2024-01-02"
CAL_PID = "NINE-01"
INITIAL_AMOUNT = 100_000
TOTAL_INITIAL_AMOUNT = INITIAL_AMOUNT * 9

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
PLATFORM_DIR = SCRIPT_DIR.parent
REPO_ROOT = PLATFORM_DIR.parent
LOCAL_BACKUP_PATH = PLATFORM_DIR / ".local" / "latest.backup.json"
LEGACY_LATEST_PATH = REPO_ROOT / "data" / "latest.json"
ROLLING_BACKUP_PATH = PLATFORM_DIR / ".local" / "latest.before-nine-grid.json"


def shanghai_today_iso() -> str:
    return dt.datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()


def resolve_default_source() -> pathlib.Path:
    if LOCAL_BACKUP_PATH.exists():
        return LOCAL_BACKUP_PATH
    return LEGACY_LATEST_PATH


def build_sources(ak: Any) -> list[tuple[str, str, str, Callable[[], Any]]]:
    return [
        ("NINE-01", "A股", "沪深300", lambda: ak.stock_zh_index_daily_tx(symbol="sh000300")),
        ("NINE-02", "港股", "恒生指数", lambda: ak.stock_hk_index_daily_sina(symbol="HSI")),
        ("NINE-03", "美股", "标普500", lambda: ak.index_us_stock_sina(symbol=".INX")),
        ("NINE-04", "中国债券", "上证国债指数", lambda: ak.stock_zh_index_daily_tx(symbol="sh000012")),
        ("NINE-05", "可转债", "中证转债", lambda: ak.stock_zh_index_daily_tx(symbol="sh000832")),
        ("NINE-06", "美元债", "IEF", lambda: ak.stock_us_daily(symbol="IEF")),
        ("NINE-07", "黄金", "COMEX黄金", lambda: ak.futures_foreign_hist(symbol="GC")),
        ("NINE-08", "原油", "NYMEX WTI", lambda: ak.futures_foreign_hist(symbol="CL")),
        ("NINE-09", "REITs", "RWO", lambda: ak.stock_us_daily(symbol="RWO")),
    ]


def load_all_series(retries: int = 3) -> dict[str, Any]:
    import akshare as ak
    import pandas as pd

    sources = build_sources(ak)
    out: dict[str, pd.Series] = {}

    for pid, asset_name, bench_label, fn in sources:
        last_exc: Exception | None = None
        df = None
        for attempt in range(1, max(1, retries) + 1):
            try:
                df = fn()
                if df is None or len(df) == 0:
                    raise ValueError("接口返回空表")
                break
            except Exception as exc:
                last_exc = exc
                if attempt < retries:
                    wait_sec = attempt * 2
                    print(
                        f"[sync:nine-grid] [RETRY {attempt}/{retries}] {pid} {bench_label} 失败: "
                        f"{type(exc).__name__}: {exc}，{wait_sec}s 后重试...",
                        file=sys.stderr,
                    )
                    time.sleep(wait_sec)
        if df is None or len(df) == 0:
            raise RuntimeError(
                f"数据源 {pid} ({asset_name}/{bench_label}) 拉取失败（已重试 {retries} 次）: "
                f"{type(last_exc).__name__ if last_exc else 'Error'}: {last_exc}"
            )

        df = df.copy()
        df.columns = [str(c).strip().lower() for c in df.columns]
        dc = "date" if "date" in df.columns else ("日期" if "日期" in df.columns else None)
        cc = "close" if "close" in df.columns else ("收盘价" if "收盘价" in df.columns else None)
        if not dc or not cc:
            raise RuntimeError(
                f"数据源 {pid} ({bench_label}) 缺少日期或收盘价列，实际列: {list(df.columns)}"
            )

        dates = pd.to_datetime(df[dc], errors="coerce").dt.strftime("%Y-%m-%d")
        closes = pd.to_numeric(df[cc], errors="coerce")
        s = pd.Series(closes.values, index=dates.values).dropna()
        s = s[~s.index.duplicated(keep="last")].sort_index()
        s = s[s.index >= START_DATE]
        if len(s) == 0:
            raise RuntimeError(f"数据源 {pid} ({bench_label}) 在 {START_DATE} 之后无有效收盘价")

        out[pid] = s
        print(
            f"[sync:nine-grid] [OK] {pid} {bench_label:8s} rows={len(s):4d} "
            f"first={s.index[0]}({s.iloc[0]:.4f}) last={s.index[-1]}({s.iloc[-1]:.4f})"
        )

    return out


def merge_nine_grid_data(
    data: dict[str, Any],
    series_map: dict[str, Any],
    review_date: str,
) -> tuple[bool, dict[str, Any]]:
    """原地增量合并九宫格净值到 data，返回 (changed, summary)。

    不修改任何既有历史点；有新交易日或九宫格末日晚于全局 snapshotDate 时同步推进全局 snapshotDate。
    """
    expected_pids = [f"NINE-0{i}" for i in range(1, 10)]
    demos = {
        p.get("id"): p
        for p in data.get("products", [])
        if p.get("id") in expected_pids and p.get("demo") is True
    }
    missing_products = [pid for pid in expected_pids if pid not in demos]
    if missing_products:
        raise ValueError(f"主账本缺少九宫格演示产品: {missing_products}")

    missing_series = [pid for pid in expected_pids if pid not in series_map]
    if missing_series:
        raise ValueError(f"拉取结果缺少九宫格序列: {missing_series}")

    demo_inv = next(
        (x for x in data.get("investors", []) if x.get("id") == "006" or x.get("demo") is True),
        None,
    )
    if not demo_inv:
        raise ValueError("主账本缺少演示投资者 006")

    cal = list(series_map[CAL_PID].index)
    if not cal:
        raise ValueError("沪深300 主日历为空")
    if BASE_DATE not in cal:
        raise ValueError(f"沪深300 主日历缺少归一化基准日 {BASE_DATE}（首日为 {cal[0]}）")

    aligned: dict[str, Any] = {}
    base_closes: dict[str, float] = {}
    for pid in expected_pids:
        s = series_map[pid].reindex(cal).ffill().bfill()
        base = float(s.loc[BASE_DATE])
        if not math.isfinite(base) or base <= 0:
            raise ValueError(f"{pid} 在基准日 {BASE_DATE} 收盘价无效: {base}")
        aligned[pid] = s
        base_closes[pid] = base

    last_old_candidates = [
        p["valueHistory"][-1]["date"]
        for p in demos.values()
        if isinstance(p.get("valueHistory"), list) and len(p["valueHistory"]) > 0
    ]
    if not last_old_candidates:
        raise ValueError("九宫格产品 valueHistory 为空，拒绝执行增量追加")
    last_old = max(last_old_candidates)

    warnings: list[str] = []
    for pid in expected_pids:
        p = demos[pid]
        last_pt = p["valueHistory"][-1]
        if last_pt["date"] in aligned[pid].index:
            recalc = int(round(INITIAL_AMOUNT * float(aligned[pid].loc[last_pt["date"]]) / base_closes[pid]))
            diff = abs(recalc - last_pt["value"]) / max(last_pt["value"], 1)
            if diff > 0.005:
                msg = (
                    f"{pid} {p.get('name', '')} 既有末日({last_pt['date']})重算偏差 "
                    f"{diff * 100:.2f}%（既有 {last_pt['value']} vs 重算 {recalc}），历史点保持原样"
                )
                warnings.append(msg)
                print(f"[sync:nine-grid] [WARN] {msg}")

    new_dates = [d for d in cal if d > last_old]
    changed = False

    if new_dates:
        for pid in expected_pids:
            p = demos[pid]
            s = aligned[pid]
            base = base_closes[pid]
            vh = p["valueHistory"]
            known = {pt["date"] for pt in vh}
            for d in new_dates:
                if d not in known:
                    val = int(round(INITIAL_AMOUNT * float(s.loc[d]) / base))
                    vh.append({"date": d, "value": val})
                    known.add(d)
                    changed = True

        demo_inv["lastReview"] = review_date
        if isinstance(demo_inv.get("allocations"), list):
            for alloc in demo_inv["allocations"]:
                if isinstance(alloc, dict):
                    alloc["lastUpdate"] = review_date
        changed = True

    new_last_date = max(p["valueHistory"][-1]["date"] for p in demos.values())

    # 同步推进全局数据基准日：仅当本次有新交易日（推进至 review_date / new_last_date 较大者）
    # 或既有九宫格最新交易日已领先于全局 snapshotDate 时更新；休市日无新数据时不误推日期。
    prev_global_snapshot = str(data.get("snapshotDate") or "")
    target_snapshot = max(
        d
        for d in (
            prev_global_snapshot,
            new_last_date,
            review_date if new_dates else "",
        )
        if d
    )
    if target_snapshot and target_snapshot > prev_global_snapshot:
        data["snapshotDate"] = target_snapshot
        for inv in data.get("investors", []):
            if isinstance(inv, dict) and not inv.get("demo"):
                prev_rev = str(inv.get("lastReview") or "")
                if target_snapshot > prev_rev:
                    inv["lastReview"] = target_snapshot
        changed = True

    assets_summary: dict[str, Any] = {}
    portfolio_value = 0
    for pid in expected_pids:
        p = demos[pid]
        last_pt = p["valueHistory"][-1]
        v = int(last_pt["value"])
        portfolio_value += v
        src_last = str(series_map[pid].index[-1])
        assets_summary[pid] = {
            "name": p.get("name", pid),
            "lastDate": last_pt["date"],
            "value": v,
            "returnPct": round((v / INITIAL_AMOUNT - 1) * 100, 2),
            "sourceLastDate": src_last,
            "ffilled": src_last < last_pt["date"],
            "points": len(p["valueHistory"]),
        }

    summary = {
        "ok": True,
        "prevLastDate": last_old,
        "newLastDate": new_last_date,
        "addedDays": len(new_dates),
        "addedDates": new_dates,
        "changed": changed,
        "lastReview": demo_inv.get("lastReview", ""),
        "globalSnapshotDate": data.get("snapshotDate", ""),
        "portfolioValue": portfolio_value,
        "portfolioReturnPct": round((portfolio_value / TOTAL_INITIAL_AMOUNT - 1) * 100, 2),
        "warnings": warnings,
        "assets": assets_summary,
    }
    return changed, summary


def atomic_write_json(target_path: pathlib.Path, data: dict[str, Any]) -> None:
    tmp_path = target_path.with_name(f".{target_path.name}.tmp.{os.getpid()}")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp_path, target_path)


def run_self_test() -> int:
    """离线确定性自检：验证对齐、ffill、公式、只追加不改历史与交易日基准日同步。"""
    import pandas as pd

    fixture_products = []
    for i in range(1, 10):
        pid = f"NINE-0{i}"
        fixture_products.append(
            {
                "id": pid,
                "name": f"资产{i}",
                "demo": True,
                "valueHistory": [
                    {"date": "2024-01-02", "value": 100000},
                    # 刻意在 NINE-03 制造 2% 历史漂移，验证绝不被覆盖
                    {"date": "2026-12-24", "value": 150000 if pid == "NINE-03" else 110000},
                ],
            }
        )

    fixture = {
        "platformName": "测试平台",
        "snapshotDate": "2026-12-25",
        "investors": [
            {
                "id": "006",
                "name": "演示",
                "demo": True,
                "lastReview": "2026-12-25",
                "allocations": [
                    {"id": f"ALLOC-NINE-0{i}", "productId": f"NINE-0{i}", "amount": 100000, "lastUpdate": "2026-12-25"}
                    for i in range(1, 10)
                ],
            }
        ],
        "products": fixture_products,
    }

    series_map = {}
    for i in range(1, 10):
        pid = f"NINE-0{i}"
        if pid == "NINE-03":
            # 模拟美股 12-25 休市、12-29 尚未收盘（只到 12-28），需 ffill 到 12-25 和 12-29
            series_map[pid] = pd.Series(
                [100.0, 153.0, 160.0],
                index=["2024-01-02", "2026-12-24", "2026-12-28"],
            )
        else:
            series_map[pid] = pd.Series(
                [100.0, 110.0, 112.0, 115.0, 120.0],
                index=["2024-01-02", "2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"],
            )

    before = copy.deepcopy(fixture)
    changed, summary = merge_nine_grid_data(fixture, series_map, review_date="2026-12-29")

    assert changed is True
    assert summary["addedDays"] == 3
    assert summary["addedDates"] == ["2026-12-25", "2026-12-28", "2026-12-29"]
    # 有新交易日时，全局 snapshotDate 应同步推进至当日
    assert fixture["snapshotDate"] == "2026-12-29"
    # 演示投资者日期同步到 review_date
    assert fixture["investors"][0]["lastReview"] == "2026-12-29"
    assert all(a["lastUpdate"] == "2026-12-29" for a in fixture["investors"][0]["allocations"])
    # 既有历史点必须 1 字节都不动（包括漂移的 NINE-03 12-24）
    for orig_p, new_p in zip(before["products"], fixture["products"]):
        assert new_p["valueHistory"][:2] == orig_p["valueHistory"]
        assert len(new_p["valueHistory"]) == 5
    # NINE-03 12-25 应沿用 12-24 的 153.0 -> 153000；12-28/12-29 应为 160000
    nine03_vh = fixture["products"][2]["valueHistory"]
    assert nine03_vh[1] == {"date": "2026-12-24", "value": 150000}
    assert nine03_vh[2] == {"date": "2026-12-25", "value": 153000}
    assert nine03_vh[3] == {"date": "2026-12-28", "value": 160000}
    assert nine03_vh[4] == {"date": "2026-12-29", "value": 160000}
    assert summary["assets"]["NINE-03"]["ffilled"] is True
    assert len(summary["warnings"]) == 1

    # 幂等复跑（如休市日）：无新交易日时不应发生任何变更，也不应误把 snapshotDate 推到 12-30
    snapshot_after_first = copy.deepcopy(fixture)
    changed2, summary2 = merge_nine_grid_data(fixture, series_map, review_date="2026-12-30")
    assert changed2 is False
    assert summary2["addedDays"] == 0
    assert fixture["snapshotDate"] == "2026-12-29"
    assert fixture == snapshot_after_first

    print("[sync:nine-grid] Self-test PASSED (alignment, ffill, append-only immutability, idempotency, trading-day snapshotDate sync).")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="增量同步九宫格演示组合数据到资产管理平台本地主账本")
    ap.add_argument("--dry-run", action="store_true", help="仅拉取和试算，不写回主账本")
    ap.add_argument("--source", type=str, default="", help="指定主账本 JSON 路径（默认 platform/.local/latest.backup.json）")
    ap.add_argument("--date", type=str, default="", help="指定演示账户更新日期 YYYY-MM-DD（默认北京时间今天）")
    ap.add_argument("--retries", type=int, default=3, help="单源网络失败重试次数（默认 3）")
    ap.add_argument("--self-test", action="store_true", help="运行离线逻辑自检")
    args = ap.parse_args()

    if args.self_test:
        return run_self_test()

    source_path = pathlib.Path(args.source).expanduser().resolve() if args.source else resolve_default_source()
    if not source_path.exists():
        print(f"[sync:nine-grid] [FAIL] 未找到主账本文件: {source_path}", file=sys.stderr)
        return 1

    review_date = args.date.strip() or shanghai_today_iso()
    with open(source_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    try:
        series_map = load_all_series(retries=args.retries)
        changed, summary = merge_nine_grid_data(data, series_map, review_date=review_date)
    except Exception as exc:
        print(f"[sync:nine-grid] [FAIL] {exc}", file=sys.stderr)
        return 1

    summary["sourceFile"] = str(source_path)
    summary["dryRun"] = bool(args.dry_run)

    print(
        f"[sync:nine-grid] 区间 {summary['prevLastDate']} -> {summary['newLastDate']} | "
        f"新增 {summary['addedDays']} 个交易日 {summary['addedDates']} | "
        f"组合现值 ¥{summary['portfolioValue']:,} ({summary['portfolioReturnPct']:+.2f}%)"
    )
    for pid in sorted(summary["assets"]):
        item = summary["assets"][pid]
        ff_tag = f" [ffill from {item['sourceLastDate']}]" if item["ffilled"] else ""
        print(
            f"  {pid} {item['name']:6s} ¥{item['value']:>7,d} "
            f"({item['returnPct']:+6.2f}%)  末日 {item['lastDate']}{ff_tag}"
        )

    if args.dry_run:
        print("[sync:nine-grid] [dry-run] 试运行模式，未写入文件。")
    elif changed:
        if source_path == LOCAL_BACKUP_PATH:
            ROLLING_BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source_path, ROLLING_BACKUP_PATH)
        atomic_write_json(source_path, data)
        print(f"[sync:nine-grid] 已原子写入 {source_path}")
    else:
        print("[sync:nine-grid] 无新交易日，主账本保持不变。")

    print(f"NINE_GRID_SUMMARY_JSON={json.dumps(summary, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
