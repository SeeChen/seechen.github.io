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

"""Rules shared by the authoring forms."""

import re

from workspace import require

SLUG_PATTERN = '[a-z0-9]+(-[a-z0-9]+)*'


def slug(value):
    require(isinstance(value, str) and re.fullmatch(SLUG_PATTERN, value), 'slug')
    return value


def match(items, field, value):
    return next((item for item in items if item[field] == value), None)
