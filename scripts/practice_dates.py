"""Date and order the published practice catalog without changing Studio's source."""
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ZONE = ZoneInfo("Asia/Yekaterinburg")
ARCHIVE = dict(enumerate([
    "2026-05-21", "2026-02-12", "2025-11-18", "2025-08-06",
    "2025-05-14", "2025-02-20", "2024-11-07", "2024-07-23",
    "2024-04-16", "2023-12-14", "2023-08-22", "2023-04-11",
], 1))
MONTHS = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split()


def first_publications():
    history = subprocess.check_output([
        "git", "log", "--reverse", "--format=DATE:%ct", "-p", "-U0",
        "--", "praktika/index.html",
    ], encoding="utf-8")
    dates = {}
    for line in history.splitlines():
        if line.startswith("DATE:"):
            stamp = datetime.fromtimestamp(int(line[5:]), ZONE)
        elif line.startswith("+"):
            for key in re.findall(r'\bid="delo-([\w-]+)"', line):
                dates.setdefault(key, stamp)
    for number, day in ARCHIVE.items():
        dates[str(number)] = datetime.fromisoformat(day).replace(tzinfo=ZONE)
    return dates


def render(html, dates):
    before, catalog = html.split("<!-- practice:catalog:start -->")
    catalog, after = catalog.split("<!-- practice:catalog:end -->")
    cards = []
    for card in re.findall(r"<article\b.*?</article>", catalog, re.S):
        key = re.search(r'\bid="delo-([\w-]+)"', card)[1]
        stamp = dates[key]
        day = stamp.date()
        label = f"{day.day} {MONTHS[day.month - 1]} {day.year}"
        tag = f'<time datetime="{day}" style="font-size:14px;color:#425b77;font-weight:400;opacity:0.8;white-space:nowrap;margin-left:auto">{label}</time>'
        row = '<div style="display:flex;align-items:baseline;gap:2px 12px;flex-wrap:wrap;margin-bottom:12px">'
        card = card.replace("<small>", row + "<small>", 1)
        card = card.replace("</small>", "</small>" + tag + "</div>", 1)
        cards.append((stamp, card))
    if len(cards) != catalog.count("<article"):
        raise ValueError("Unexpected practice catalog markup")
    cards.sort(key=lambda pair: pair[0], reverse=True)
    return before + "<!-- practice:catalog:start -->\n" + "\n".join(
        card for _, card in cards
    ) + "\n<!-- practice:catalog:end -->" + after


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.write_text(render(path.read_text(), first_publications()))
