// Favourite packs as pictures in Character settings (user, 2026-12-25, UI ideas 12.3).
import { describe, expect, it } from "vitest";
import { favouritePacksRow } from "../../android/web/src/campaign/favourite-packs-row.js";
import {
  characterPane,
  packsFor,
  setPackFavourite,
} from "../../android/web/src/campaign/character-settings.js";

const packName = (id) => ({ LOB: "Legend of <Blue Eyes>" })[id] || id;

describe("favourite packs row", () => {
  it("shows every favourite as a picture that removes it", () => {
    const row = favouritePacksRow(4, ["LOB", "MRD"], packName);
    expect(row.match(/data-do="char-pack-toggle"/g)).toHaveLength(2);
    expect(row).toContain("assets/packs/LOB.jpg");
    expect(row).toContain(
      "Remove from favourites: Legend of &lt;Blue Eyes&gt;",
    );
    expect(row).toContain('data-do="char-packs-clear" data-char-index="4"');
  });

  it("without a favourite shows only the +, and keeps the list closed", () => {
    const row = favouritePacksRow(4, [], packName);
    expect(row).toContain('data-do="char-packs-add" aria-expanded="false"');
    expect(row).not.toContain("char-packs-clear");
    expect(row).not.toContain("char-pack-toggle");
    expect(row).toContain('class="char-pack-picker" hidden');
  });

  it("is part of the settings pane and follows the saved list", () => {
    const settings = {};
    setPackFavourite(settings, 4, "LOB", true);
    expect(packsFor(settings, 4)).toEqual(["LOB"]);
    expect(characterPane(settings, 4, "Yugi", packName)).toContain(
      'data-pack="LOB"',
    );
    setPackFavourite(settings, 4, "LOB", false);
    expect(characterPane(settings, 4, "Yugi", packName)).not.toContain(
      'data-pack="LOB"',
    );
  });
});
