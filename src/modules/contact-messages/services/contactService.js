import status from "http-status";
import ResponseHandler, { handleServiceError } from "../../../utils/ResponseHandler.js";
import { responseMessages } from "../responses/responseMessages.js";
import ContactMessages from "../models/contact-message.js";
import { paginationStage, keywordSearchStage, buildSort, parsePagination, pick } from "../../../utils/helpers.js";
import { sendEmail } from "../../../utils/emails/email.js";
import { adminEmails } from "../../../utils/config/config.js";
import { TemplateName } from "../../../utils/common/enums/templates.js";
import { MARKET_LIST } from "../../../utils/common/enums/markets.js";
/**
 * CREATE – Submit contact us form
 */
export const createContactMessage = async (req, res) => {
  const { website } = req.body;
  // Coerce to strings so objects like {"$gt": ""} can never reach the database
  const [firstName, lastName, emailAddress, message, phone, market, sourcePage] = [
    "firstName", "lastName", "emailAddress", "message", "phone", "market", "sourcePage",
  ].map(
    (key) => (typeof req.body[key] === "string" ? req.body[key].trim() : "")
  );

  try {
    // Honeypot: real visitors never fill the hidden "website" field; pretend success for bots
    if (website) {
      return ResponseHandler.success(res, {}, responseMessages.success.CONTACT_MESSAGE_CREATED, status.CREATED);
    }

    // Validate required fields
    if (!firstName || !lastName || !emailAddress || !message) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.MISSING_REQUIRED_FIELDS,
        status.BAD_REQUEST
      );
    }

    if (!MARKET_LIST.includes(market)) return ResponseHandler.fail(res, "Choose Pakistan or UAE");
    if (req.body.phone != null && typeof req.body.phone !== "string") {
      return ResponseHandler.fail(res, "Invalid phone");
    }
    const contactMessage = await ContactMessages.create({
      firstName,
      lastName,
      emailAddress,
      message,
      phone: phone || undefined,
      market,
      sourcePage: sourcePage ? sourcePage.slice(0, 200) : undefined,
    });

    // notify admins of contact details (fire-and-forget so a slow/unresponsive
    // SMTP server can't hold up the HTTP response and cause a gateway timeout)
    if (contactMessage) {
      const contactData = {
        firstName: contactMessage.firstName,
        lastName: contactMessage.lastName,
        emailAddress: contactMessage.emailAddress,
        message: contactMessage.message,
        phone: contactMessage.phone,
        market: contactMessage.market,
        sourcePage: contactMessage.sourcePage,
        logoUrl: "https://www.crowncastleproperties.com/images/logo.svg",
        createdAt: new Date(),
      };
      sendEmail(
        adminEmails,
        TemplateName.CONTACT_MESSAGE_ADMIN,
        contactData
      ).catch((error) => {
        console.error("Failed to send contact message admin notification:", error);
      });
    }

    return ResponseHandler.success(
      res,
      { _id: contactMessage._id },
      responseMessages.success.CONTACT_MESSAGE_CREATED,
      status.CREATED
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET – Get single contact message by ID (Admin)
 */
export const getContactMessageById = async (req, res) => {
  const { id } = req.params;

  try {
    const contactMessage = await ContactMessages.findById(id).lean();

    if (!contactMessage) {
      return ResponseHandler.fail(
        res,
        responseMessages.fail.DATA_NOT_FOUND,
        status.NOT_FOUND
      );
    }

    return ResponseHandler.success(
      res,
      contactMessage,
      responseMessages.success.DATA_FETCHED,
      status.OK
    );
  } catch (error) {
    return handleServiceError(res, error);
  }
};

/**
 * GET ALL – Get all contact messages (Admin)
 */
/**
 * GET ALL – Get all contact messages (Admin) with pagination
 */
export const getAllContactMessages = async (req, res) => {
  try {
    const {
      page = 1,
      perPage = 10,
      sortField = "createdAt",
      sortOrder = "desc",
      keyword,
      market,
    } = req.query;

    const sort = buildSort(sortField, sortOrder, ["createdAt","firstName","lastName","emailAddress"], "createdAt");
    const { page: pageNum, perPage: perPageNum } = parsePagination({ page, perPage });

    // Build match stage dynamically
    const matchStage = {
      ...(MARKET_LIST.includes(market) ? { market } : {}),
      ...(keyword
        ? keywordSearchStage(keyword, [
            "firstName",
            "lastName",
            "emailAddress",
            "phone",
            "message",
          ])
        : {}),
    };

    const contactMessages = await ContactMessages.aggregate([
      { $match: matchStage },
      {
        $project: {
          _id: 1,
          firstName: 1,
          lastName: 1,
          emailAddress: 1,
          phone: 1,
          market: 1,
          sourcePage: 1,
          message: 1,
          createdAt: 1,
        },
      },
      paginationStage({
        page: pageNum,
        perPage: perPageNum,
        sort,
      }),
    ]);

    const result = contactMessages?.[0]?.data || [];
    const total = contactMessages?.[0]?.metadata?.[0]?.total || 0;

    return ResponseHandler.success(
      res,
      {
        contactMessages: result,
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
