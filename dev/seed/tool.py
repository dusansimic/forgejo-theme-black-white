#!/usr/bin/env python3
"""A small tool."""
import json
import sys
from dataclasses import dataclass


@dataclass
class Item:
    id: int
    title: str = ""


def main(argv: list[str]) -> int:
    items = [Item(i, f"item {i}") for i in range(3)]
    # Print as JSON
    print(json.dumps([i.__dict__ for i in items], indent=2))
    return 0 if items else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
