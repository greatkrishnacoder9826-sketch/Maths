"""
Interactive Math Explorer - Python Backend & Math Engine
Computes Cube Roots (1-50), Squares (1-50), Square Roots (1-20),
Multiplication Tables (1-30), and Fractions (1/1-1/50),
and serves the colorful multi-page web application.
"""

from __future__ import annotations

import json
import math
import os
from decimal import Decimal, ROUND_HALF_UP
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "static"


def _simplify_square_root(n: int) -> str:
    """Return simplified radical string for sqrt(n), e.g. 2√2 or √5."""
    root = math.isqrt(n)
    if root * root == n:
        return str(root)
    outside = 1
    inside = n
    factor = 2
    while factor * factor <= inside:
        while inside % (factor * factor) == 0:
            outside *= factor
            inside //= factor * factor
        factor += 1
    if outside == 1:
        return f"√{inside}"
    return f"{outside}√{inside}"


def _is_terminating_unit_fraction(denominator: int) -> bool:
    """Return True if 1/denominator has a terminating decimal expansion."""
    d = denominator
    while d % 2 == 0:
        d //= 2
    while d % 5 == 0:
        d //= 5
    return d == 1


def build_cube_roots() -> list[dict[str, Any]]:
    """Compute cube roots for integers 1 through 50."""
    items = []
    for n in range(1, 51):
        val = n ** (1 / 3)
        nearest = round(val)
        is_perfect = nearest ** 3 == n
        display = str(nearest) if is_perfect else f"{val:.4f}"
        items.append(
            {
                "n": n,
                "expression": f"∛{n}",
                "answer": display,
                "exact": is_perfect,
                "precise": str(nearest) if is_perfect else f"{val:.8f}",
                "cube": n ** 3,
            }
        )
    return items


def build_squares() -> list[dict[str, Any]]:
    """Compute squares for integers 1 through 50."""
    items = []
    for n in range(1, 51):
        sq = n * n
        items.append(
            {
                "n": n,
                "expression": f"{n}²",
                "answer": sq,
                "parity": "Even" if n % 2 == 0 else "Odd",
                "ends_with": sq % 10,
            }
        )
    return items


def build_square_roots() -> list[dict[str, Any]]:
    """Compute square roots for integers 1 through 20."""
    items = []
    for n in range(1, 21):
        val = math.sqrt(n)
        root = math.isqrt(n)
        is_perfect = root * root == n
        display = str(root) if is_perfect else f"{val:.4f}"
        items.append(
            {
                "n": n,
                "expression": f"√{n}",
                "answer": display,
                "exact": is_perfect,
                "precise": str(root) if is_perfect else f"{val:.8f}",
                "radical": _simplify_square_root(n),
            }
        )
    return items


def build_tables() -> list[dict[str, Any]]:
    """Compute multiplication tables from 1 to 30 (multipliers 1 to 10)."""
    tables = []
    for n in range(1, 31):
        rows = [
            {"multiplier": m, "expression": f"{n} × {m}", "result": n * m}
            for m in range(1, 11)
        ]
        tables.append({"table_of": n, "rows": rows})
    return tables


def build_fractions() -> list[dict[str, Any]]:
    """Compute unit fractions 1/1 through 1/50 with decimal and percentage forms."""
    items = []
    for d in range(1, 51):
        terminating = _is_terminating_unit_fraction(d)
        dec_val = Decimal(1) / Decimal(d)
        if terminating:
            dec_str = format(dec_val.normalize(), "f")
            pct_val = (dec_val * 100).normalize()
            pct_str = f"{format(pct_val, 'f')}%"
        else:
            dec_rounded = dec_val.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
            dec_str = f"{dec_rounded}"
            pct_rounded = (dec_val * 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            pct_str = f"{pct_rounded}%"

        items.append(
            {
                "denominator": d,
                "fraction": f"1/{d}",
                "decimal": dec_str,
                "percentage": pct_str,
                "terminating": terminating,
                "precise_decimal": f"{1 / d:.8f}" if not terminating else dec_str,
            }
        )
    return items


def get_all_datasets() -> dict[str, Any]:
    """Return all five math datasets computed in Python."""
    return {
        "cube_roots": build_cube_roots(),
        "squares": build_squares(),
        "square_roots": build_square_roots(),
        "tables": build_tables(),
        "fractions": build_fractions(),
    }


def export_static_fallback() -> Path:
    """Write computed datasets to static/data.js for offline/file:// fallback."""
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    datasets = get_all_datasets()
    out_file = PUBLIC_DIR / "data.js"
    payload = json.dumps(datasets, ensure_ascii=False, indent=2)
    out_file.write_text(f"window.PYTHON_MATH_DATA = {payload};\n", encoding="utf-8")
    return out_file


class MathExplorerHandler(SimpleHTTPRequestHandler):
    """HTTP handler serving static HTML/CSS/JS pages and Python JSON APIs."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        route = parsed.path

        api_map = {
            "/api/all": get_all_datasets,
            "/api/cube-roots": build_cube_roots,
            "/api/squares": build_squares,
            "/api/square-roots": build_square_roots,
            "/api/tables": build_tables,
            "/api/fractions": build_fractions,
        }

        if route in api_map:
            data = api_map[route]()
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        if route == "/":
            self.path = "/index.html"

        super().do_GET()

    def log_message(self, format: str, *args: Any) -> None:
        """Keep server output clean and concise."""
        print(f"[MathExplorer] {self.address_string()} - {format % args}")


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    """Export static data fallback and start the local Python HTTP server."""
    export_static_fallback()
    server = ThreadingHTTPServer((host, port), MathExplorerHandler)
    print(f"Interactive Math Explorer running at http://{host}:{port}/")
    print("Press Ctrl+C to stop the server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    chosen_port = int(os.environ.get("PORT", "8000"))
    run_server(port=chosen_port)
