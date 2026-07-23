import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("the add-opportunity dialog has non-submitting close controls", () => {
  assert.match(html, /id="close-role-dialog"[^>]*type="button"/);
  assert.match(html, /id="cancel-role-dialog"[^>]*type="button"/);
  assert.match(html, /type="submit" class="primary-button">Add opportunity/);
});

test("the application funnel is removed", () => {
  assert.doesNotMatch(html, /funnel-card|funnel-applied|funnel-interview|funnel-offer/);
});

test("the opportunity workspace uses spreadsheet-style columns", () => {
  assert.match(html, /href="#opportunities"/);
  assert.match(html, /<th>Company<\/th>\s*<th>Role<\/th>/);
});
