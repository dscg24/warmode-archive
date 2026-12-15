#!/usr/bin/env python3
"""
Fetches the public WAR MODE Libsyn RSS feed and writes data/public_episodes.json.
Uses Python standard library only (no external pip packages required).
"""

import email.utils
import html
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

FEED_URLS = [
    "https://warmode.libsyn.com/rss",
    "https://rss.libsyn.com/shows/263729/destinations/2004185.xml",
]

OUTPUT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "public_episodes.json",
)

PART_REGEX = re.compile(r"[\(\[\-\s]*(?:pt\.?|part)\s*([123])[\)\]]*", re.IGNORECASE)
TAG_REGEX = re.compile(r"<[^>]+>")


def local_name(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def get_child_text(elem: ET.Element, target_local_name: str) -> str:
    for child in elem:
        if local_name(child.tag) == target_local_name and child.text:
            return child.text.strip()
    return ""


def parse_duration(raw: str) -> int:
    if not raw:
        return 0
    clean = raw.strip()
    if clean.isdigit():
        return int(clean)
    parts = [int(p) if p.isdigit() else 0 for p in clean.split(":")]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return 0


def parse_pub_date(raw: str):
    if not raw:
        return "", 0, 0
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        dt_utc = dt.astimezone(timezone.utc)
        return dt_utc.isoformat(), int(dt_utc.timestamp() * 1000), dt_utc.year
    except Exception:
        return "", 0, 0


def clean_description(raw: str) -> str:
    if not raw:
        return ""
    text = TAG_REGEX.sub(" ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:420]


def parse_part_and_key(title: str):
    match = PART_REGEX.search(title)
    part = int(match.group(1)) if match else None
    cleaned = PART_REGEX.sub(" ", title)
    cleaned = re.sub(r"[\(\[\-\s]*(?:paytch|patreon|bonus)[\)\]]*", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip().lower()
    return part, cleaned


def fetch_xml() -> bytes:
    last_err = None
    headers = {"User-Agent": "WarModeArchiveBot/1.0 (+https://github.com)"}
    for url in FEED_URLS:
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.read()
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Failed to fetch War Mode RSS feed: {last_err}")


def main() -> int:
    xml_bytes = fetch_xml()
    root = ET.fromstring(xml_bytes)

    channel = root.find("channel")
    if channel is None:
        raise RuntimeError("RSS feed missing <channel> element")

    episodes = []
    seen_urls = set()

    for item in channel.findall("item"):
        enclosure = item.find("enclosure")
        if enclosure is None:
            continue
        audio_url = (enclosure.attrib.get("url") or "").strip()
        if not audio_url or audio_url in seen_urls:
            continue
        seen_urls.add(audio_url)

        title = get_child_text(item, "title") or "Untitled Episode"
        guid = get_child_text(item, "guid") or audio_url
        pub_iso, ts_ms, year = parse_pub_date(get_child_text(item, "pubDate"))
        duration = parse_duration(get_child_text(item, "duration"))
        raw_desc = get_child_text(item, "encoded") or get_child_text(item, "description")
        description = clean_description(raw_desc)
        part, pair_key = parse_part_and_key(title)

        episodes.append(
            {
                "id": f"public:{guid}",
                "guid": guid,
                "source": "public",
                "title": title,
                "pubDate": pub_iso,
                "timestamp": ts_ms,
                "year": year,
                "duration": duration,
                "description": description,
                "audioUrl": audio_url,
                "part": part,
                "pairKey": pair_key,
            }
        )

    episodes.sort(key=lambda e: e["timestamp"], reverse=True)

    payload = {
        "show": "WAR MODE",
        "sourceFeed": FEED_URLS[0],
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "episodeCount": len(episodes),
        "episodes": episodes,
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
        f.write("\n")

    print(f"Wrote {len(episodes)} public episodes to {OUTPUT_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
