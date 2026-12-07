import status from "http-status";
import ResponseHandler, { handleServiceError } from "../../../utils/ResponseHandler.js";
import { responseMessages } from "../responses/responseMessages.js";
import Projects from "../models/project.js";
import { paginationStage, keywordSearchStage, buildSort, parsePagination, pick } from "../../../utils/helpers.js";
import { deleteFile } from "../../../utils/s3/s3.js";

/**
 * CREATE – Create new project (Admin)
 */
export const createProject = async (req, res) => {
  const { title, description, tagline } = req.body;
  const image = req.files?.images?.[0]?.key;
  try {
    if (!title || !description || !image) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.MISSING_REQUIRED_FIELDS,
        status.BAD_REQUEST
      );
    }

    const project = await Projects.create({
      title,
      tagline,
      description,
      image,
    });

    return ResponseHandler.success(
      res,
      { _id: project._id },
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
 * GET ALL – Get all projects with pagination & search
 */
export const getAllProjects = async (req, res) => {
  try {
    const {
      page = 1,
      perPage = 10,
      sortField = "createdAt",
      sortOrder = "desc",
      keyword,
    } = req.query;

    const sort = buildSort(sortField, sortOrder, ["createdAt","updatedAt","title"], "createdAt");
    const { page: pageNum, perPage: perPageNum } = parsePagination({ page, perPage });

    const matchStage = {
      ...(keyword
        ? keywordSearchStage(keyword, ["title", "description"])
        : {}),
    };

    const projects = await Projects.aggregate([
      { $match: matchStage },
      {
        $project: {
          _id: 1,
          title: 1,
          tagline: 1,
          description: 1,
          image: 1,
          createdAt: 1,
        },
      },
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
  const { title, description, tagline } = req.body;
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
    const oldImage = project.image;

    if (title) project.title = title;
    if (description) project.description = description;
    if (tagline) project.tagline = tagline;
    if (image) project.image = image;

    await project.save();
    //delete file from bucket
    if(image && oldImage){
      await deleteFile(oldImage)
    }
    return ResponseHandler.success(
      res,
      { _id: project._id },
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
    await deleteFile(project.image)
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
