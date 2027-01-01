#!/usr/bin/env python3
#
# seechen.github.io
# https://github.com/SeeChen/seechen.github.io
#
# Copyright (C) 2024-2026 LEE SEE CHEN.
#
# This file is licensed under the MIT + No Capture License (MITNC-1.1).
#
# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Build compact Travel GeoJSON assets from Natural Earth source files.

Usage:
    python3 scripts/maps/build_travel_boundaries.py \
        --admin-0 /path/to/ne_110m_admin_0_countries.geojson \
        --admin-1 /path/to/ne_10m_admin_1_states_provinces.geojson \
        --output /path/to/output

The source datasets are available from the public-domain Natural Earth
repository. The generated files retain only geometry, stable IDs, and English
reference names needed by the website. Admin-1 geometry is simplified to keep
route-level downloads small; it must not be used for surveying or legal work.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


ADMIN_0_SOURCE_URL = (
    "https://github.com/nvkelso/natural-earth-vector/blob/master/"
    "geojson/ne_110m_admin_0_countries.geojson"
)
ADMIN_1_SOURCE_URL = (
    "https://github.com/nvkelso/natural-earth-vector/blob/master/"
    "geojson/ne_10m_admin_1_states_provinces.geojson"
)
NATURAL_EARTH_VERSION = "5.1.1"
SIMPLIFY_TOLERANCE = 0.01
TARGET_AREAS = {
    "CHN": "cn-subdivisions.geojson",
    "MYS": "my-subdivisions.geojson",
    "SGP": "sg-subdivisions.geojson",
}
GROUPED_SUBDIVISIONS = {
    "HKG": ("CHN", "CN-HK", "Hong Kong"),
    "MAC": ("CHN", "CN-MO", "Macao")
}


def parse_arguments() -> argparse.Namespace:
    """Parses command-line arguments."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--admin-0", required=True, type=Path)
    parser.add_argument("--admin-1", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    return parser.parse_args()


def load_geojson(path: Path) -> dict[str, Any]:
    """Loads one GeoJSON source file."""
    with path.open("r", encoding="utf-8") as source_file:
        value = json.load(source_file)

    if value.get("type") != "FeatureCollection":
        raise ValueError(f"Expected a FeatureCollection: {path}")

    return value


def point_segment_distance_squared(
    point: list[float],
    start: list[float],
    end: list[float],
) -> float:
    """Returns squared planar distance from a point to a line segment."""
    delta_x = end[0] - start[0]
    delta_y = end[1] - start[1]

    if delta_x == 0 and delta_y == 0:
        return (
            (point[0] - start[0]) ** 2 +
            (point[1] - start[1]) ** 2
        )

    ratio = (
        (point[0] - start[0]) * delta_x +
        (point[1] - start[1]) * delta_y
    ) / (delta_x ** 2 + delta_y ** 2)
    ratio = max(0.0, min(1.0, ratio))
    projected_x = start[0] + ratio * delta_x
    projected_y = start[1] + ratio * delta_y
    return (
        (point[0] - projected_x) ** 2 +
        (point[1] - projected_y) ** 2
    )


def simplify_line(
    points: list[list[float]],
    tolerance: float,
) -> list[list[float]]:
    """Simplifies one line using the Douglas-Peucker algorithm."""
    if len(points) <= 2:
        return points

    greatest_distance = 0.0
    greatest_index = 0

    for index in range(1, len(points) - 1):
        distance = point_segment_distance_squared(
            points[index],
            points[0],
            points[-1],
        )

        if distance > greatest_distance:
            greatest_distance = distance
            greatest_index = index

    if greatest_distance <= tolerance ** 2:
        return [points[0], points[-1]]

    first = simplify_line(points[:greatest_index + 1], tolerance)
    second = simplify_line(points[greatest_index:], tolerance)
    return first[:-1] + second


def simplify_ring(
    ring: list[list[float]],
    tolerance: float,
) -> list[list[float]]:
    """Simplifies a closed ring while preserving a deterministic endpoint."""
    if len(ring) < 5:
        return ring

    points = ring[:-1]
    anchor_index = min(
        range(len(points)),
        key=lambda index: (points[index][0], points[index][1]),
    )
    rotated = points[anchor_index:] + points[:anchor_index]
    rotated.append(rotated[0])
    simplified = simplify_line(rotated, tolerance)
    return simplified if len(simplified) >= 4 else ring


def simplify_geometry(
    geometry: dict[str, Any],
    tolerance: float,
) -> dict[str, Any]:
    """Simplifies Polygon and MultiPolygon coordinates."""
    geometry_type = geometry.get("type")
    coordinates = geometry.get("coordinates")

    if geometry_type == "Polygon":
        simplified = [
            simplify_ring(ring, tolerance)
            for ring in coordinates
        ]
    elif geometry_type == "MultiPolygon":
        simplified = [
            [
                simplify_ring(ring, tolerance)
                for ring in polygon
            ]
            for polygon in coordinates
        ]
    else:
        raise ValueError(f"Unsupported geometry type: {geometry_type}")

    return {
        "type": geometry_type,
        "coordinates": simplified,
    }


def create_feature(
    feature_id: str,
    name: str,
    geometry: dict[str, Any],
) -> dict[str, Any]:
    """Creates one compact generated feature."""
    return {
        "type": "Feature",
        "properties": {
            "ID": feature_id,
            "NAME": name,
        },
        "geometry": geometry,
    }


def create_collection(
    level: str,
    source_url: str,
    features: list[dict[str, Any]],
) -> dict[str, Any]:
    """Creates one generated FeatureCollection with source metadata."""
    return {
        "type": "FeatureCollection",
        "SEECHEN": {
            "LEVEL": level,
            "SOURCE": "Natural Earth",
            "SOURCE_VERSION": NATURAL_EARTH_VERSION,
            "SOURCE_URL": source_url,
            "LICENSE": "Public Domain",
            "GENERATED": True,
        },
        "features": features,
    }


def get_admin_0_id(properties: dict[str, Any]) -> str:
    """Returns a stable two-letter ID or a three-letter fallback."""
    iso_id = properties.get("ISO_A2_EH")

    if (
        isinstance(iso_id, str) and
        len(iso_id) == 2 and
        iso_id != "-99"
    ):
        return iso_id

    return properties["ADM0_A3"]


def get_feature_polygons(feature: dict[str, Any]) -> list[list[Any]]:
    """Returns all polygons from one Polygon or MultiPolygon feature."""
    geometry = feature["geometry"]

    if geometry["type"] == "Polygon":
        return [geometry["coordinates"]]

    if geometry["type"] == "MultiPolygon":
        return geometry["coordinates"]

    raise ValueError(f"Unsupported geometry type: {geometry['type']}")


def build_world_collection(
    admin_0: dict[str, Any],
    admin_1: dict[str, Any],
) -> dict[str, Any]:
    """Builds the world collection and restores tiny Singapore geometry."""
    features = []

    for source_feature in admin_0["features"]:
        properties = source_feature["properties"]
        features.append(create_feature(
            get_admin_0_id(properties),
            properties.get("NAME_EN") or properties["ADMIN"],
            source_feature["geometry"],
        ))

    singapore_polygons = []

    for source_feature in admin_1["features"]:
        if source_feature["properties"].get("adm0_a3") == "SGP":
            singapore_polygons.extend(get_feature_polygons(source_feature))

    features.append(create_feature(
        "SG",
        "Singapore",
        {
            "type": "MultiPolygon",
            "coordinates": singapore_polygons,
        },
    ))
    features.sort(key=lambda feature: feature["properties"]["ID"])
    return create_collection("AREA", ADMIN_0_SOURCE_URL, features)


def build_subdivision_collections(
    admin_1: dict[str, Any],
) -> dict[str, dict[str, Any]]:
    """Builds one subdivision collection for each configured area."""
    collections = {
        area_id: []
        for area_id in TARGET_AREAS
    }
    grouped_polygons = {
        area_id: []
        for area_id in GROUPED_SUBDIVISIONS
    }

    for source_feature in admin_1["features"]:
        properties = source_feature["properties"]
        area_id = properties.get("adm0_a3")

        if area_id in grouped_polygons:
            grouped_polygons[area_id].extend(
                get_feature_polygons(source_feature),
            )
            continue

        if area_id not in collections:
            continue

        feature_id = properties.get("iso_3166_2")

        if not isinstance(feature_id, str) or not feature_id:
            continue

        collections[area_id].append(create_feature(
            feature_id,
            properties.get("name_en") or properties["name"],
            simplify_geometry(
                source_feature["geometry"],
                SIMPLIFY_TOLERANCE,
            ),
        ))

    for source_area_id, polygons in grouped_polygons.items():
        target_area_id, feature_id, name = GROUPED_SUBDIVISIONS[
            source_area_id
        ]

        if not polygons:
            raise ValueError(
                f"Grouped subdivision source is empty: {source_area_id}",
            )

        collections[target_area_id].append(create_feature(
            feature_id,
            name,
            simplify_geometry(
                {
                    "type": "MultiPolygon",
                    "coordinates": polygons,
                },
                SIMPLIFY_TOLERANCE,
            ),
        ))

    return {
        area_id: create_collection(
            "SUBDIVISION",
            ADMIN_1_SOURCE_URL,
            sorted(
                features,
                key=lambda feature: feature["properties"]["ID"],
            ),
        )
        for area_id, features in collections.items()
    }


def write_collection(path: Path, collection: dict[str, Any]) -> None:
    """Writes compact deterministic JSON."""
    encoded = json.dumps(
        collection,
        ensure_ascii=True,
        separators=(",", ":"),
        sort_keys=False,
    )
    path.write_text(f"{encoded}\n", encoding="utf-8")


def main() -> None:
    """Builds every Travel boundary file."""
    arguments = parse_arguments()
    admin_0 = load_geojson(arguments.admin_0)
    admin_1 = load_geojson(arguments.admin_1)
    arguments.output.mkdir(parents=True, exist_ok=True)

    write_collection(
        arguments.output / "world.geojson",
        build_world_collection(admin_0, admin_1),
    )

    collections = build_subdivision_collections(admin_1)

    for area_id, filename in TARGET_AREAS.items():
        write_collection(arguments.output / filename, collections[area_id])


if __name__ == "__main__":
    main()
