import status from "http-status";
import ResponseHandler, { handleServiceError } from "../../../utils/ResponseHandler.js";
import { responseMessages } from "../responses/responseMessages.js";
import Projects from "../models/project.js";
import {
  paginationStage,
  keywordSearchStage,
  buildSort,
  parsePagination,
  pick,
  generateUniqueSlug,
  normalizeFormFields,
} from "../../../utils/helpers.js";
import { deleteFile } from "../../../utils/s3/s3.js";
import { escapeRegex } from "../../../utils/sanitize.js";
import { MARKET_LIST, PROPERTY_TYPES, PROJECT_STATUS } from "../../../utils/common/enums/markets.js";

// Fields an admin may set on create / change on update
const PROJECT_FIELDS = [
  "title", "tagline", "description", "market", "city", "area", "developer",
  "propertyType", "status", "priceFrom", "size", "sizeUnit", "featured",
];
const BOOLEAN_FIELDS = ["featured"];

// Fields returned in list responses
const LIST_PROJECTION = {
  _id: 1, title: 1, slug: 1, tagline: 1, description: 1, image: 1, market: 1,
  city: 1, area: 1, developer: 1, propertyType: 1, status: 1, priceFrom: 1,
  currency: 1, size: 1, sizeUnit: 1, featured: 1, createdAt: 1, updatedAt: 1,
};

const SORT_FIELDS = ["createdAt", "updatedAt", "title", "priceFrom"];

/**
 * Build the $match stage from public query filters (only known values are used).
 */
const buildProjectFilters = ({ market, city, propertyType, status: projectStatus, featured, keyword }) => ({
  ...(MARKET_LIST.includes(market) ? { market } : {}),
  ...(typeof city === "string" && city.trim() ? { city: new RegExp(`^${escapeRegex(city.trim().slice(0, 60))}$`, "i") } : {}),
  ...(Object.values(PROPERTY_TYPES).includes(propertyType) ? { propertyType } : {}),
  ...(Object.values(PROJECT_STATUS).includes(projectStatus) ? { status: projectStatus } : {}),
  ...(featured === "true" ? { featured: true } : {}),
  ...(keyword ? keywordSearchStage(keyword, ["title", "description", "area", "city"]) : {}),
});

/**
 * CREATE – Create new project (Admin)
 */
export const createProject = async (req, res) => {
  const fields = normalizeFormFields(pick(req.body, PROJECT_FIELDS), BOOLEAN_FIELDS);
  const image = req.files?.images?.[0]?.key;
  try {
    if (!fields.title || !fields.description || !fields.market || !image) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.MISSING_REQUIRED_FIELDS,
        status.BAD_REQUEST
      );
    }

    const project = await Projects.create({
      ...fields,
      slug: await generateUniqueSlug(Projects, fields.title),
      image,
    });

    return ResponseHandler.success(
      res,
      { _id: project._id, slug: project.slug },
      responseMessages.success.DATA_CREATED,
      status.CREATED
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET – Get single project by ID
 */
export const getProjectById = async (req, res) => {
  const { id } = req.params;

  try {
    const project = await Projects.findById(id).lean();

    if (!project) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND
      );
    }

    return ResponseHandler.success(
      res,
      project,
      responseMessages.success.DATA_FETCHED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET – Get single project by slug (public project detail page)
 * Optional ?market= ensures a Pakistan URL can't show a UAE project.
 */
export const getProjectBySlug = async (req, res) => {
  const { slug } = req.params;
  const { market } = req.query;

  try {
    const project = await Projects.findOne({
      slug: String(slug).toLowerCase(),
      ...(MARKET_LIST.includes(market) ? { market } : {}),
    }).lean();

    if (!project) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND
      );
    }

    return ResponseHandler.success(
      res,
      project,
      responseMessages.success.DATA_FETCHED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET ALL – Get all projects with pagination, search and market filters
 * Query: page, perPage, sortField, sortOrder, keyword, market, city, propertyType, status, featured
 */
export const getAllProjects = async (req, res) => {
  try {
    const { page = 1, perPage = 10, sortField = "createdAt", sortOrder = "desc" } = req.query;

    const sort = buildSort(sortField, sortOrder, SORT_FIELDS, "createdAt");
    const { page: pageNum, perPage: perPageNum } = parsePagination({ page, perPage });

    const projects = await Projects.aggregate([
      { $match: buildProjectFilters(req.query) },
      { $project: req.query.view === "sitemap"
          ? { slug: 1, market: 1, updatedAt: 1, createdAt: 1 }
          : LIST_PROJECTION },
      paginationStage({
        page: pageNum,
        perPage: perPageNum,
        sort,
      }),
    ]);

    const result = projects?.[0]?.data || [];
    const total = projects?.[0]?.metadata?.[0]?.total || 0;

    return ResponseHandler.success(
      res,
      {
        projects: result,
        total,
        page: pageNum,
        perPage: perPageNum,
      },
      responseMessages.success.DATA_FETCHED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * UPDATE – Update project by ID (Admin)
 */
export const updateProject = async (req, res) => {
  const { id } = req.params;
  const updates = normalizeFormFields(pick(req.body, PROJECT_FIELDS), BOOLEAN_FIELDS);
  const image = req.files?.images?.[0]?.key;

  try {
    const project = await Projects.findById(id);
    if (!project) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND
      );
    }
    if (project.market && updates.market !== undefined && updates.market !== project.market) {
      return ResponseHandler.fail(res, "The market of an existing project cannot change");
    }
    const oldImage = project.image;

    // Required fields can't be blanked; optional ones are cleared when sent empty
    const REQUIRED = ["title", "tagline", "description", "market"];
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined && REQUIRED.includes(key)) continue;
      project.set(key, value);
    }
    if (image) project.image = image;

    // Projects created before markets existed get a slug on first edit.
    // The slug is NOT changed when the title changes, so shared links keep working.
    if (!project.slug) {
      project.slug = await generateUniqueSlug(Projects, project.title, project._id);
    }

    await project.save();
    //delete file from bucket
    if (image && oldImage) {
      await deleteFile(oldImage);
    }
    return ResponseHandler.success(
      res,
      { _id: project._id, slug: project.slug },
      responseMessages.success.DATA_UPDATED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * DELETE – Delete project by ID (Admin)
 */
export const deleteProject = async (req, res) => {
  const { id } = req.params;

  try {
    const project = await Projects.findById(id);

    if (!project) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND
      );
    }

    await project.deleteOne();
    //delete file from bucket
    await deleteFile(project.image);
    return ResponseHandler.success(
      res,
      null,
      responseMessages.success.DATA_DELETED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
