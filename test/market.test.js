import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { parseGeneratedBlog } from "../src/utils/sanitize.js";
import { S3Client } from "@aws-sdk/client-s3";
import { deleteFile, validateImage } from "../src/utils/s3/s3.js";
import Project from "../src/modules/projects/models/project.js";
import Contact from "../src/modules/contact-messages/models/contact-message.js";
import Team from "../src/modules/team/models/team.js";
import { buildSort } from "../src/utils/helpers.js";

test("preview validates fields and retains safe headings and links", () => {
  const content = '<h2 onclick="x()">Hello</h2><script>bad()</script><a href="/contact">Contact</a>';
  const parse = (html) => parseGeneratedBlog(JSON.stringify({ title: "Example", main_content: html, seo_keywords: ["test"] }));
  assert.equal(parse(content).main_content, '<h2>Hello</h2><a href="/contact">Contact</a>');
  assert.throws(() => parseGeneratedBlog("{}"));
  assert.throws(() => parse("<script>x()</script>"));
});

test("invalid contacts are rejected before persistence", async () => {
  const lead = { firstName: "Test", lastName: "Test", emailAddress: "test@example.org", market: "PK", message: "Please call me" };
  await new Contact({ ...lead, phone: "+92 333 4904343" }).validate();
  for (const invalid of [{ phone: "-------" }, { phone: "1".repeat(16) }, { market: undefined },
    { market: "XX" }, { message: "Hi" }, { emailAddress: "a".repeat(250) + "@example.org" }]) {
    await assert.rejects(new Contact({ ...lead, ...invalid }).validate());
  }
});

test("shared team memberships and project units", async () => {
  const team = { name: "Test", role: "Agent", image: "photo.jpg" };
  await new Team({ ...team, market: ["PK", "AE"] }).validate();
  await assert.rejects(new Team({ ...team, market: ["AE", "XX"] }).validate());
  const input = { title: "Test", tagline: "Tag", description: "Desc", image: "photo.jpg", sizeUnit: "kanal" };
  const pk = new Project({ ...input, market: "PK" });
  await pk.validate();
  assert.equal(pk.currency, "PKR");
  await assert.rejects(new Project({ ...input, market: "AE" }).validate());
  assert.deepEqual(buildSort("updatedAt", "desc", ["updatedAt"]), { updatedAt: -1, _id: -1 });
});

test("uploads must decode and match the declared format", async () => {
  const buffer = await sharp({ create: { width: 32, height: 20, channels: 3, background: "white" } }).png().toBuffer();
  const file = { buffer, mimetype: "image/png" };
  assert.equal((await validateImage(file)).extension, "png");
  await assert.rejects(validateImage({ ...file, mimetype: "image/jpeg" }), { code: "INVALID_FILE_TYPE" });
  await assert.rejects(validateImage({ ...file, buffer: Buffer.from("invalid") }), { code: "INVALID_FILE_TYPE" });
});

test("preview cleanup leaves original listing photos alone", async (t) => {
  const previous = process.env.CC_LOCAL_PREVIEW;
  const send = t.mock.method(S3Client.prototype, "send", async () => ({}));
  process.env.CC_LOCAL_PREVIEW = "1";
  try {
    await deleteFile("public/projects/images/original.jpg");
    assert.equal(send.mock.callCount(), 0);
    await deleteFile("public/local-preview/projects/images/temporary.jpg");
    assert.equal(send.mock.callCount(), 1);
  } finally {
    if (previous === undefined) delete process.env.CC_LOCAL_PREVIEW;
    else process.env.CC_LOCAL_PREVIEW = previous;
  }
});
