"""
Lightweight concurrent load test for validating the app under ~60 simultaneous
users before go-live. Not a substitute for a real tool (k6/locust) if you need
sustained/ramping load — this is a quick pass/fail check you can run from a
laptop against a deployed environment.

Usage:
    python scripts/load_test.py --base-url http://localhost:8000 --concurrency 60

    # Include an authenticated, DB-backed endpoint in the mix (recommended —
    # /health alone doesn't exercise Mongo queries or route dependencies):
    python scripts/load_test.py --base-url http://localhost:8000 --concurrency 60 \
        --email candidate@example.com --password secret

Requires: httpx (already a transitive dependency of the backend).
"""
import argparse
import asyncio
import statistics
import time

import httpx


async def timed_get(client: httpx.AsyncClient, url: str, headers: dict | None = None) -> tuple[float, int | None, str | None]:
    start = time.perf_counter()
    try:
        resp = await client.get(url, headers=headers, timeout=60.0)
        return time.perf_counter() - start, resp.status_code, None
    except Exception as exc:
        return time.perf_counter() - start, None, str(exc)


async def login(client: httpx.AsyncClient, base_url: str, email: str, password: str) -> str | None:
    try:
        resp = await client.post(f"{base_url}/api/auth/login", json={"email": email, "password": password}, timeout=30.0)
        resp.raise_for_status()
        return resp.json().get("access_token") or resp.json().get("token")
    except Exception as exc:
        print(f"[login] failed: {exc}")
        return None


def report(name: str, results: list[tuple[float, int | None, str | None]]) -> None:
    durations = [r[0] for r in results]
    errors = [r for r in results if r[1] is None or r[1] >= 400]
    durations_sorted = sorted(durations)
    p95 = durations_sorted[int(len(durations_sorted) * 0.95) - 1] if durations_sorted else 0.0
    print(f"\n--- {name} ({len(results)} requests) ---")
    print(f"  errors:  {len(errors)}/{len(results)}")
    if durations:
        print(f"  min:     {min(durations):.2f}s")
        print(f"  avg:     {statistics.mean(durations):.2f}s")
        print(f"  p95:     {p95:.2f}s")
        print(f"  max:     {max(durations):.2f}s")
    if errors:
        sample = errors[:5]
        print(f"  sample errors: {[(e[1], e[2]) for e in sample]}")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--concurrency", type=int, default=60, help="Simultaneous requests to fire")
    parser.add_argument("--email", default=None, help="Optional: test account to also hit an authenticated DB-backed endpoint")
    parser.add_argument("--password", default=None)
    args = parser.parse_args()

    async with httpx.AsyncClient() as client:
        # 1. Raw /health under concurrency — baseline latency of the API + Mongo/Ollama ping
        health_results = await asyncio.gather(
            *[timed_get(client, f"{args.base_url}/health") for _ in range(args.concurrency)]
        )
        report("GET /health", health_results)

        # 2. Authenticated, DB-backed endpoint — exercises auth + Mongo query path
        if args.email and args.password:
            token = await login(client, args.base_url, args.email, args.password)
            if token:
                headers = {"Authorization": f"Bearer {token}"}
                dash_results = await asyncio.gather(
                    *[timed_get(client, f"{args.base_url}/api/dashboard/state", headers) for _ in range(args.concurrency)]
                )
                report("GET /api/dashboard/state (authenticated)", dash_results)
        else:
            print("\n(skipping authenticated endpoint — pass --email/--password to include it)")


if __name__ == "__main__":
    asyncio.run(main())
