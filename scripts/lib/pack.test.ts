import { test } from "node:test";
import assert from "node:assert/strict";
import { sha256Line } from "./pack.ts";

test("sha256Line uses the sha256sum format", () => {
  assert.equal(
    sha256Line(new TextEncoder().encode("abc"), "a.tar.gz"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  a.tar.gz\n",
  );
});
