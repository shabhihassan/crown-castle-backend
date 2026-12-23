import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import express from "express";
import nodemailer from "nodemailer";

// Opt in with a local test mongod port. Never use the application's database URL.
const port = Number(process.env.CC_TEST_MONGO_PORT);

test("shared inbox, team, published posts and project edits", { skip: !port }, async (t) => {
  assert.ok(Number.isInteger(port) && port > 1024 && port < 65536);
  const key = randomBytes(16).toString("hex");
  const dbName = "cc_test_" + key;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.JWT_EXPIRES_IN = "5m";
  process.env.ADMIN_EMAILS = "test@example.org";
  process.env.GEMINI_API_KEY = "unused";
  const mail = [];
  t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async (msg) => mail.push(msg) }));
  const { default: routes } = await import("../src/routes/index.js");
  const { default: User } = await import("../src/modules/auth/models/user.js");
  const { default: Project } = await import("../src/modules/projects/models/project.js");
  const { default: Team } = await import("../src/modules/team/models/team.js");
  const { default: Blog } = await import("../src/modules/blogs/models/blog.js");

  await mongoose.connect("mongodb://127.0.0.1:" + port + "/" + dbName);
  const app = express();
  app.use(express.json());
  app.use("/api", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  let token;
  async function request(path, status, body, method = body ? "POST" : "GET") {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, path);
    return (await response.json()).data;
  }

  const lead = { firstName: "Test", lastName: "Lead", emailAddress: "lead@example.org", message: "Looking for a house" };
  await request("/contact", 400, lead);
  await request("/contact", 201, { ...lead, website: "spam" });
  for (const market of ["PK", "AE"]) await request("/contact", 201, { ...lead, market });
  assert.deepEqual(mail.map((item) => [item.to, item.subject.split(" ")[0]]),
    [["test@example.org", "[PK]"], ["test@example.org", "[UAE]"]]);
  await request("/contact", 401);
  const credentials = { emailAddress: "admin@example.org", password: "Az1!" + key };
  const user = await User.create(credentials);
  token = (await request("/auth/login", 200, credentials)).accessToken;
  assert.equal((await request("/contact?perPage=1&page=2", 200)).total, 2);
  await request("/contact?market=XX", 400);
  await Team.create({ market: ["PK", "AE"], name: "Shared", role: "Agent", image: "test.png" });
  for (const market of ["PK", "AE"]) {
    const inbox = await request("/contact?keyword=house&sortOrder=asc&market=" + market, 200);
    assert.equal(inbox.total, 1);
    assert.equal(inbox.contactMessages[0].market, market);
    assert.equal((await request("/team?market=" + market, 200)).total, 1);
  }
  const project = await Project.create({ market: "PK", title: "Test", tagline: "Test", description: "Test",
    slug: "test", priceFrom: 4500000, sizeUnit: "kanal", image: "test.png" });
  await request("/project/" + project.id, 400, { market: "AE" }, "PATCH");
  const saved = await request("/project/slug/test?market=PK", 200);
  assert.equal(saved.currency, "PKR");
  await request("/project/slug/test?market=AE", 404);
  for (const status of ["draft", "live"]) {
    await Blog.create({ title: status, slug: status, status, content: "test", markets: ["PK"] });
  }
  assert.equal((await request("/blog/public?view=sitemap", 200)).total, 1);
  assert.equal((await request("/blog/public?market=AE", 200)).total, 0);
  await request("/blog/slug/draft", 404);
  await User.updateOne({ _id: user._id }, { isActive: false });
  await request("/auth/user", 401);

  await t.test("preview authenticates against a separate account source and edits only preview data", async () => {
    const { previewAccounts } = await import("../src/modules/auth/services/previewAccounts.js");
    const sourceName = dbName + "_accounts";
    const uri = "mongodb://127.0.0.1:" + port + "/" + sourceName;
    const source = await mongoose.createConnection(uri).asPromise();
    try {
      const Account = source.model(User.modelName, User.schema);
      const account = await Account.create(credentials);
      const before = await Account.findById(account.id).lean();
      app.locals.accounts = await previewAccounts(uri);
      token = (await request("/auth/login", 200, credentials)).accessToken;
      assert.equal((await request("/auth/user", 200)).user._id, account.id);
      await request("/project/" + project.id, 200, { title: "Local edit" }, "PATCH");
      assert.equal((await Project.findById(project.id)).title, "Local edit");
      assert.equal(await source.db.collection("projects").countDocuments(), 0);
      assert.deepEqual(await Account.findById(account.id).lean(), before);
      assert.equal(await User.countDocuments({ isActive: true }), 0);
      await Account.updateOne({ _id: account._id }, { isActive: false });
      await request("/auth/user", 401);
    } finally {
      if (source.name === sourceName) await source.dropDatabase();
      await source.close();
    }
  });
});
