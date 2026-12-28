"""Pending input Dec 27: the user's calls on items 14-66, campaign side. Item 21: Tier 1 stall decks are never drawn
for duel 2; from duel 3 on they are drawn as before (at half weight)."""

import random

import campaign as g
import stall_weights

YUGI = 0
SEEDS = 150
DUEL_2_ROUND = 1
DUEL_3_ROUND = 2
TIER_1 = 1


def _tier_1_stall_drawn(round_number):
    """Every opponent drawn on that round's opponent screen across SEEDS runs that are Tier 1 stall decks."""
    drawn = set()
    for seed in range(SEEDS):
        run = g.new_run(YUGI)
        run["round"] = round_number
        g.routes(run, random.Random(seed))
        drawn |= {i for i in run["routes"] if (i, TIER_1) in stall_weights.STALL}
    return drawn


def test_no_tier_1_stall_deck_on_duel_2():
    assert _tier_1_stall_drawn(DUEL_2_ROUND) == set()


def test_tier_1_stall_decks_come_back_on_duel_3():
    assert _tier_1_stall_drawn(DUEL_3_ROUND)


def test_only_stall_decks_left_are_still_drawn():
    run = {"round": DUEL_2_ROUND}
    stall = sorted(i for i, t in stall_weights.STALL if t == TIER_1)[:2]
    original = stall_weights.tier
    stall_weights.tier = lambda run: TIER_1
    try:
        assert stall_weights.early_choices(run, stall) == stall
        assert stall_weights.early_choices(run, stall + [-1]) == [-1]
    finally:
        stall_weights.tier = original
