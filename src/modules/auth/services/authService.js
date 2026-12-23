import {
  comparePassword,
} from "../../../utils/helpers.js";
import ResponseHandler, { handleServiceError } from "../../../utils/ResponseHandler.js";
import { responseMessages } from "../responses/responseMessages.js";
import status from "http-status";
import User from "../models/user.js";
import Team from "../../team/models/team.js";
import Project from "../../projects/models/project.js"
import Blog from "../../blogs/models/blog.js";
import ContactMessages from "../../contact-messages/models/contact-message.js"
import { BLOG_STATUS } from "../../../utils/common/enums/blog-status.js";
/**
 * Login admin and return token
 */
export const login = async (req, res) => {
  const { emailAddress, password } = req.body;

  try {
    // Validate input
    if (!emailAddress || !password) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.INVALID_CREDENTIALS,
        status.BAD_REQUEST
      );
    }

    // Find admin user with password
    const accounts = req.app.locals.accounts ?? User;
    const admin = await accounts.findOne({
      emailAddress: String(emailAddress).toLowerCase().trim(),
    }).select("+password");
    // Same message for unknown email and wrong password (no account enumeration)
    if (!admin || !admin.isActive) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.INVALID_CREDENTIALS,
        status.UNAUTHORIZED
      );
    }

    // Verify password
    const isMatch = await comparePassword(password, admin.password);
    if (!isMatch) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.INVALID_CREDENTIALS,
        status.UNAUTHORIZED
      );
    }

    // Return admin details and token
    return ResponseHandler.success(
      res,
      {
        user: {
          _id: admin?._id,
          fullName: admin?.fullName,
          emailAddress: admin?.emailAddress,
        },
        accessToken: admin.getSignedJwtToken(),
      },
      responseMessages.success.USER_LOGGED_IN,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
/**
 * Get current authenticated user
 */
export const getUser = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.USER_NOT_FOUND,
        status.NOT_FOUND
      );
    }
    return ResponseHandler.success(
      res,
      { user },
      responseMessages.success.USER_DETAILS_FETCHED
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * @desc    Fetch dashboard statistics
 * @route   GET /api/admin/dashboard
 * @access  Private (Admin)
 *
 * This function retrieves aggregated dashboard statistics including:
 * - Total live blogs
 * - Total projects
 * - Total contact messages
 * - Total team members
 *
 * All counts are fetched in parallel using Promise.all for better performance.
 */
export const getDashboardStats = async (req, res) => {
  try {
    const [
      totalLiveBlogs,
      totalProjects,
      totalMessages,
      totalTeamMembers,
    ] = await Promise.all([
      Blog.countDocuments({ status: BLOG_STATUS.LIVE }),
      Project.countDocuments(),
      ContactMessages.countDocuments(),
      Team.countDocuments(),
    ]);

    return ResponseHandler.success(
      res,
      {
        stats: {
          totalLiveBlogs,
          totalProjects,
          totalMessages,
          totalTeamMembers,
        },
      },
      responseMessages.success.DASHBOARD_STATS_FETCHED
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};
