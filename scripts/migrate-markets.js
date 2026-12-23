/**
 * One-off migration for "one website, two markets".
 *
 * Legacy data defaults to UAE. Skip conflicting currencies for manual review.
 *  - projects without a market     → market "AE", currency "AED", plus a URL slug
 *  - team members without a market → market ["AE"]
 *  - blogs without markets          → markets ["AE"]
 *
 * Safe to run more than once: it only touches documents that are missing the fields.
 *
 * Usage:
 *   node scripts/migrate-markets.js            # dry run, prints what would change
 *   node scripts/migrate-markets.js --apply    # writes the changes
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import Project from "../src/modules/projects/models/project.js";
import Team from "../src/modules/team/models/team.js";
import Blog from "../src/modules/blogs/models/blog.js";
import { slugify } from "../src/utils/helpers.js";
import { MARKETS, MARKET_CURRENCY } from "../src/utils/common/enums/markets.js";

dotenv.config();

const APPLY = process.argv.includes("--apply");
const missing = (field) => ({ $or: [{ [field]: { $exists: false } }, { [field]: null }] });

await mongoose.connect(process.env.MONGODB_URL, { autoIndex: false, autoCreate: false });
console.log(APPLY ? "Applying migration…" : "Dry run (pass --apply to write changes)");

// Projects: market + currency
const eligible = [null, MARKET_CURRENCY[MARKETS.AE]];
const projectFilter = { ...missing("market"), currency: { $in: eligible } };
const conflicts = await Project.countDocuments({ ...missing("market"), currency: { $nin: eligible } });
console.log("Projects skipped for currency review:", conflicts);
const projectCount = await Project.countDocuments(projectFilter);
console.log(`Projects without a market: ${projectCount} → AE`);
if (APPLY && projectCount) {
  await Project.updateMany(projectFilter, {
    $set: { market: MARKETS.AE, currency: MARKET_CURRENCY[MARKETS.AE] },
  });
}

// Projects: slugs (one at a time so each is unique)
const withoutSlug = await Project.find(missing("slug"), "title").sort({ _id: 1 }).lean();
const reserved = new Set();
console.log(`Projects without a slug: ${withoutSlug.length}`);
for (const project of withoutSlug) {
  const base = slugify(project.title) || "item";
  let slug = base;
  for (let suffix = 2; reserved.has(slug) || await Project.exists({ slug }); suffix++) {
    slug = base + "-" + suffix;
  }
  reserved.add(slug);
  console.log(`  ${project.title} → ${slug}`);
  if (APPLY) await Project.updateOne({ _id: project._id, ...missing("slug") }, { $set: { slug } });
}

// Team members
const teamFilter = missing("market");
const teamCount = await Team.countDocuments(teamFilter);
console.log(`Team members without a market: ${teamCount} → AE`);
if (APPLY && teamCount) await Team.updateMany(teamFilter, { $set: { market: [MARKETS.AE] } });

// Blogs
const blogFilter = { $or: [{ markets: { $exists: false } }, { markets: { $size: 0 } }] };
const blogCount = await Blog.countDocuments(blogFilter);
console.log(`Blogs without markets: ${blogCount} → [AE]`);
if (APPLY && blogCount) await Blog.updateMany(blogFilter, { $set: { markets: [MARKETS.AE] } });

// Create indexes for the new fields (slug unique, market). createIndexes only adds
// missing indexes; it never drops existing ones (unlike syncIndexes).
if (APPLY) {
  await Promise.all([Project.createIndexes(), Team.createIndexes(), Blog.createIndexes()]);
  console.log("Indexes created.");
}

console.log("Done.");
await mongoose.disconnect();
