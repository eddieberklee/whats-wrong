#!/usr/bin/env python3
"""Call a locally running What's Wrong API and print its JSON result."""

import argparse
import json
import sys
import urllib.error
import urllib.request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--url", help="Public product or store URL to diagnose")
    target.add_argument("--example", choices=("etsy", "amazon"))
    target.add_argument("--market-json", metavar="PATH", help="Evidence JSON file, or - for stdin")
    parser.add_argument("--port", type=int, default=4317, help="Local server port (default: 4317)")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")
    if args.market_json is not None:
        try:
            if args.market_json == "-":
                payload = json.load(sys.stdin)
            else:
                with open(args.market_json, encoding="utf-8") as source:
                    payload = json.load(source)
        except (OSError, ValueError, UnicodeError) as exc:
            print(f"Cannot read evidence JSON: {exc}", file=sys.stderr)
            return 1
        if not isinstance(payload, dict):
            print("Evidence JSON must be an object", file=sys.stderr)
            return 1
        endpoint = "market"
    else:
        payload = {"url": args.url} if args.url is not None else {"example": args.example}
        endpoint = "diagnose"
    request = urllib.request.Request(
        f"http://127.0.0.1:{args.port}/api/{endpoint}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            result = json.load(response)
    except urllib.error.HTTPError as exc:
        try:
            detail = json.load(exc)
        except (ValueError, UnicodeError):
            detail = {"error": f"HTTP {exc.code}: {exc.reason}"}
        print(json.dumps(detail, ensure_ascii=False), file=sys.stderr)
        return 1
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, UnicodeError) as exc:
        print(f"Diagnosis failed: {exc}", file=sys.stderr)
        return 1
    if not isinstance(result, dict):
        print("Diagnosis failed: server returned a non-object response", file=sys.stderr)
        return 1
    if "error" in result:
        print(json.dumps(result, ensure_ascii=False), file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
