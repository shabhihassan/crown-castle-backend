import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const port = Number(process.env.CC_TEST_MONGO_PORT);

test("market backfill is read-only by default and safe to retry", { skip: !port }, async (t) => {
  assert.ok(Number.isInteger(port) && port > 1024 && port < 65536);
  const name = "cc_test_" + randomUUID().replaceAll("-", "");
  const url = "mongodb://127.0.0.1:" + port + "/" + name;
  await mongoose.connect(url, { autoIndex: false, autoCreate: false });
  const db = mongoose.connection.db;
  t.after(async () => {
    if (db.databaseName === name) await db.dropDatabase();
    await mongoose.disconnect();
  });
  const run = (...args) => promisify(execFile)(process.execPath, ["scripts/migrate-markets.js", ...args],
    { env: { ...process.env, MONGODB_URL: url } });
  const projects = db.collection("projects");
  await projects.insertMany([{ title: "Castle" }, { title: "Castle" },
    { title: "Review", currency: "PKR", slug: "review" },
    { title: "Preserve", currency: "PKR", market: "PK", slug: "preserve" }]);
  await db.collection("team-members").insertOne({ name: "Shared", market: ["PK", "AE"] });
  await db.collection("blogs").insertOne({ markets: [], slug: "test" });
  const before = await projects.find().toArray();
  const preview = await run();
  assert.match(preview.stdout, /castle-2/);
  assert.deepEqual(await projects.find().toArray(), before);
  assert.equal((await projects.indexes()).length, 1);
  await run("--apply");
  const after = await projects.find().sort({ _id: 1 }).toArray();
  assert.deepEqual(after.map((p) => p.slug), ["castle", "castle-2", "review", "preserve"]);
  assert.equal(after[0].market, "AE");
  assert.equal(after[1].currency, "AED");
  assert.equal(after[2].market, undefined);
  assert.equal(after[2].currency, "PKR");
  assert.equal(after[3].market, "PK");
  assert.deepEqual((await db.collection("team-members").findOne()).market, ["PK", "AE"]);
  assert.deepEqual((await db.collection("blogs").findOne()).markets, ["AE"]);
  await run("--apply");
  assert.deepEqual(await projects.find().sort({ _id: 1 }).toArray(), after);
});
