"""Player reports of 2026-12-29 (evening): from LVL 6 up the first duel's curse choice never offers Thin Ranks."""

import random

import campaign
import challenge_levels
from challenge_levels import opening_curse_block

RUNS = 40
THIN_RANKS = "short_handed"


def _opening_curses(level):
    offered = set()
    validate = challenge_levels.validate
    challenge_levels.validate = lambda character, level: level  # every level is open
    try:
        for seed in range(RUNS):
            run = campaign.new_run(0, random.Random(seed), level)
            for curses in run["route_curses"].values():
                offered.update(curses)
    finally:
        challenge_levels.validate = validate
    return offered


def test_first_curse_choice_leaves_out_thin_ranks():
    offered = _opening_curses(6)
    assert len(offered) > 10  # the other curses still come up
    assert THIN_RANKS not in offered


def test_only_the_persistent_curse_is_limited():
    assert opening_curse_block({"challenge_level": 6}) == {THIN_RANKS}
    assert opening_curse_block({"challenge_level": 5}) == set()
