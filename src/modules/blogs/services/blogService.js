import status from "http-status";
import mongoose from "mongoose";
import ResponseHandler, { handleServiceError } from "../../../utils/ResponseHandler.js";
import { responseMessages } from "../responses/responseMessages.js";
import Blogs from "../models/blog.js";
import { paginationStage, keywordSearchStage, buildSort, parsePagination, pick } from "../../../utils/helpers.js";
import { deleteFile } from "../../../utils/s3/s3.js";
import { BLOG_STATUS } from "../../../utils/common/enums/blog-status.js";
import { createModelInstance } from "./../../../utils/llm/config.js";
import { UAE_REAL_ESTATE_PRESET } from "./../../../utils/llm/presets.js";
import { getBlogPrompt } from "./../../../utils/llm/prompts.js";
import { stringToMongoIds, normalizeToArray, generateUniqueSlug } from "../../../utils/helpers.js";
import { MARKET_LIST } from "../../../utils/common/enums/markets.js";
import { sanitizeBlogHtml, parseGeneratedBlog } from "../../../utils/sanitize.js";

// Fields an admin may change through PATCH /blog/:id
const UPDATABLE_BLOG_FIELDS = [
  "title", "excerpt", "content", "metaTitle", "metaDescription",
  "metaKeywords", "tags", "category", "status", "author", "markets",
];

// FormData sends one value as a string and several as an array
const parseMarkets = (value) => {
  return value === undefined ? undefined : [...new Set(normalizeToArray(value))];
};
const aiWriter = createModelInstance(UAE_REAL_ESTATE_PRESET);
/**
 * CREATE – Create new blog (Admin)
 */
export const createBlog = async (req, res) => {
  const {
    title,
    excerpt,
    content,
    metaTitle,
    metaDescription,
    metaKeywords,
    tags,
    category,
    status: blogStatus,
    author,
    markets,
  } = req.body;

  const featuredImage = req.files?.image?.[0]?.key;
  try {
    if (!title || !content) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.MISSING_REQUIRED_FIELDS,
        status.BAD_REQUEST,
      );
    }
    const slug = await generateUniqueSlug(Blogs, title);
    const blog = await Blogs.create({
      title,
      slug,
      excerpt,
      content: sanitizeBlogHtml(content),
      featuredImage,
      metaTitle,
      metaDescription,
      metaKeywords,
      tags,
      category,
      status: blogStatus || BLOG_STATUS.DRAFT,
      author,
      markets: parseMarkets(markets),
      publishedAt: blogStatus === BLOG_STATUS.LIVE ? new Date() : null,
    });

    return ResponseHandler.success(
      res,
      { _id: blog._id },
      responseMessages.success.DATA_CREATED,
      status.CREATED,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET – Get single blog by ID
 */
export const getBlogById = async (req, res) => {
  const { id } = req.params;

  try {
    const blog = await Blogs.findById(id).lean();

    if (!blog) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND,
      );
    }

    return ResponseHandler.success(
      res,
      blog,
      responseMessages.success.DATA_FETCHED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET – Get single blog by slug
 */
export const getBlogBySlug = async (req, res) => {
  const { slug } = req.params;

  try {
    const match = { slug: String(slug) };

    // If the request is unauthenticated, only return LIVE blogs
    if (!req.user?._id) match.status = BLOG_STATUS.LIVE;

    const blog = await Blogs.findOne(match).lean();
    if (blog) blog.content = sanitizeBlogHtml(blog.content);

    if (!blog) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND,
      );
    }

    return ResponseHandler.success(
      res,
      blog,
      responseMessages.success.DATA_FETCHED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET ALL – Get all blogs with pagination & search
 */
export const getAllBlogs = async (req, res) => {
  try {
    const {
      page = 1,
      perPage = 10,
      sortField = "publishedAt",
      sortOrder = "desc",
      keyword,
      status: blogStatus,
      market,
    } = req.query;

    const sort = buildSort(sortField, sortOrder, ["publishedAt","createdAt","updatedAt","title","viewCount"], "publishedAt");
    const { page: pageNum, perPage: perPageNum } = parsePagination({ page, perPage });
    const matchStage = {
      // If user is NOT authenticated → only show LIVE blogs
      ...(!req.user?._id ? { status: BLOG_STATUS.LIVE } : {}),

      // If admin/authenticated user passes status explicitly → allow it
      ...(req.user?._id && blogStatus ? { status: blogStatus } : {}),

      // ?market=PK → posts tagged for Pakistan
      ...(MARKET_LIST.includes(market) ? { markets: market } : {}),

      ...(keyword
        ? keywordSearchStage(keyword, ["title", "content"])
        : {}),
    };
    const blogs = await Blogs.aggregate([
      { $match: matchStage },
      {
        $project: req.query.view === "sitemap" ? { slug: 1, updatedAt: 1, publishedAt: 1 } : {
          title: 1,
          category: 1,
          viewCount: 1,
          updatedAt: 1,
          slug: 1,
          featuredImage: 1,
          status: 1,
          publishedAt: 1,
          createdAt: 1,
          content: 1,
          excerpt: 1,
          markets: 1,
        },
      },
      paginationStage({
        page: pageNum,
        perPage: perPageNum,
        sort,
      }),
    ]);

    const result = blogs?.[0]?.data || [];
    const total = blogs?.[0]?.metadata?.[0]?.total || 0;

    return ResponseHandler.success(
      res,
      { blogs: result, total, page: pageNum, perPage: perPageNum },
      responseMessages.success.DATA_FETCHED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
/**
 * GET – Get latest 3 LIVE blogs for homepage or "latest posts" sections
 */
/**
 * GET – Get latest 3 LIVE blogs, optionally skipping a specific ID
 * (Useful for "Related Posts" or "Read Next" to avoid showing the current blog)
 */
export const getLatestBlogs = async (req, res) => {
  try {
    const { excludeId, market } = req.query;

    const matchStage = {
      status: BLOG_STATUS.LIVE,
      ...(MARKET_LIST.includes(market) ? { markets: market } : {}),
    };

    // If an ID is provided, exclude it from the results
    if (excludeId && mongoose.isValidObjectId(excludeId)) {
      matchStage._id = { $ne: stringToMongoIds(excludeId) };
    }
    const latestBlogs = await Blogs.aggregate([
      { $match: matchStage },
      { $sort: { publishedAt: -1, _id: -1 } },
      { $limit: 3 },
      {
        $project: {
          title: 1,
          slug: 1,
          featuredImage: 1,
          publishedAt: 1,
        },
      },
    ]);

    return ResponseHandler.success(
      res,
      { blogs: latestBlogs },
      responseMessages.success.DATA_FETCHED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
/**
 * UPDATE – Update blog by ID (Admin)
 */
export const updateBlog = async (req, res) => {
  const { id } = req.params;
  const newImage = req.files?.image?.[0]?.key;

  try {
    const blog = await Blogs.findById(id);

    if (!blog) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND,
      );
    }

    const oldImage = blog.featuredImage;

    const updates = pick(req.body, UPDATABLE_BLOG_FIELDS);
    if (updates.markets !== undefined) {
      updates.markets = parseMarkets(updates.markets);
    }
    if (updates.content !== undefined) {
      updates.content = sanitizeBlogHtml(updates.content);
    }
    Object.assign(blog, updates);

    if (newImage) blog.featuredImage = newImage;

    if (req.body.status === BLOG_STATUS.LIVE && !blog.publishedAt) {
      blog.publishedAt = new Date();
    }

    await blog.save();

    if (newImage && oldImage) {
      await deleteFile(oldImage);
    }

    return ResponseHandler.success(
      res,
      { _id: blog._id },
      responseMessages.success.DATA_UPDATED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * DELETE – Delete blog by ID (Admin)
 */
export const deleteBlog = async (req, res) => {
  const { id } = req.params;

  try {
    const blog = await Blogs.findById(id);

    if (!blog) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND,
      );
    }

    await blog.deleteOne();

    if (blog.featuredImage) {
      await deleteFile(blog.featuredImage);
    }

    return ResponseHandler.success(
      res,
      null,
      responseMessages.success.DATA_DELETED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

export const generateBlogContent = async (req, res) => {
  const { keywords, description, location } = req.body;
  try {
    const finalPrompt = getBlogPrompt({
      keywords: normalizeToArray(keywords).map(String),
      description,
      // Market-specific location (e.g. "Lahore", "Dubai"); defaults to Dubai
      location: typeof location === "string" && location.trim() ? location.trim().slice(0, 60) : "Dubai",
    });
    const result = await aiWriter.generateContent(finalPrompt);

    // 1. Extract the JSON content (The AI result text)
    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
    const data = parseGeneratedBlog(rawText);

    // 3. Send structured response back to Next.js
    return ResponseHandler.success(
      res,
      {
        data,
      },
      responseMessages.success.CONTENT_GENERATED,
      200,
    );
  } catch (error) {
    console.error("Blog generation failed:", error);
    return ResponseHandler.fail(
      res,
      responseMessages.fail.SOMETHING_WENT_WRONG,
      status.INTERNAL_SERVER_ERROR,
    );
  }
};

// controllers/blog.controller.js

export const uploadInlineImage = async (req, res) => {
  try {
    // Check if file exists in the interceptor's output
    const file = req.files?.image?.[0];

    if (!file) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.FILE_UPLOAD,
        status.BAD_REQUEST,
      );
    }

    // Return the relative path (key).
    // The frontend will prepend NEXT_PUBLIC_DO_URL to display it.
    return ResponseHandler.success(
      res,
      {
        relativePath: `${file.key}`, // Ensure leading slash for consistency
        fullUrl: file.location,
      },
      responseMessages.success.IMAGE_UPLOADED,
      status.OK,
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
