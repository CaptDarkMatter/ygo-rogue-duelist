// Pieces of the Settings screen's tabs that need no game state: the head of a tab with its reset icon, and the picture
// tiles of About and Tutorial (user, 2026-12-25, UI ideas 79.3 and 85.1). Imported by mobile.js.
import { RESET_ICON } from "./settings-reset.js";

// A tab's title with "Reset to default" at the top right; setting-defaults.js switches the icon on once something on the
// tab differs from its default.
export const settingsPaneHead = (title, tab) =>
  `<div class="settings-pane-head"><h2>${title}</h2><button type="button" class="settings-reset-icon" data-do="settings-reset" data-tab="${tab}" aria-label="Reset to default" title="Reset to default" disabled>${RESET_ICON}</button></div>`;

// One help tile: a card picture, a title and one sentence. action: the data-do it runs.
export const helpTile = ({ title, text, picture, action }) =>
  `<button type="button" class="help-tile" data-do="${action}"><img src="${picture}" alt=""><span><b>${title}</b><small>${text}</small></span></button>`;
