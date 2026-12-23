import { S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import multer from "multer";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { ACL } from "../common/enums/acl.js";
import { DEFAULT_UPLOAD_OPTIONS } from "./uploadPaths.js";
import { commonResponses } from "../responseMessages.js";
import dotenv from "dotenv";
dotenv.config();

// Create S3 client
const s3Client = new S3Client({
  forcePathStyle: false,
  region: process.env.DO_REGION || process.env.DO_REIGON, // DO_REIGON kept for old .env files
  endpoint: process.env.DO_ENDPOINT,
  credentials: {
    accessKeyId: process.env.DO_ACCESS_KEY,
    secretAccessKey: process.env.DO_SECRET_KEY,
  },
});
const formats = { jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heif: "image/avif" };

// Decode and re-encode before publishing. Drop metadata and trailing bytes.
export async function validateImage(file) {
  try {
    const image = sharp(file.buffer, { animated: true, limitInputPixels: 32_000_000, failOn: "warning" });
    const meta = await image.metadata();
    if (!formats[meta.format] || formats[meta.format] !== file.mimetype ||
        (meta.format === "heif" && meta.compression !== "av1") ||
        (meta.pages || 1) > 100 || meta.width > 10000 || (meta.pageHeight || meta.height) > 10000) {
      throw new Error();
    }
    const extension = meta.format === "heif" ? "avif" : meta.format;
    const body = await image.autoOrient().toFormat(extension, { quality: 92 }).toBuffer();
    if (body.length > 16 * 1024 * 1024) throw new Error();
    return { body, extension };
  } catch {
    throw Object.assign(new Error(commonResponses.fail.INVALID_FILE_TYPE), { code: "INVALID_FILE_TYPE" });
  }
}

export const uploadInterceptor = (fieldsConfig, options = {}) => {
  const settings = { ...DEFAULT_UPLOAD_OPTIONS, ...options };
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: settings.fileSizeMB * 1024 * 1024, files: settings.maxFiles, fields: 80 },
  }).fields(fieldsConfig.map(({ fieldName, maxCount }) => ({
    name: fieldName, maxCount: maxCount ?? settings.maxCount,
  })));

  return (req, res, next) => parse(req, res, async (error) => {
    if (error) return next(error);
    const uploaded = [];
    const cleanup = () => Promise.all(uploaded.map(deleteFile));
    try {
      for (const file of Object.values(req.files || {}).flat()) {
        const field = fieldsConfig.find((item) => item.fieldName === file.fieldname);
        const isPublic = field.isPublic ?? settings.isPublic;
        const { body, extension } = await validateImage(file);
        const folder = isPublic ? ACL.PUBLIC : ACL.PRIVATE;
        const prefix = process.env.CC_LOCAL_PREVIEW === "1" ? folder + "/local-preview" : folder;
        file.key = [prefix, field.path ?? settings.path ?? "uploads", randomUUID() + "." + extension].join("/");
        await s3Client.send(new PutObjectCommand({
          Bucket: process.env.DO_SPACE_NAME, Key: file.key, Body: body,
          ACL: isPublic ? ACL.PUBLIC_READ : ACL.PRIVATE, ContentType: file.mimetype,
        }));
        uploaded.push(file.key);
        if (isPublic) file.location = getPublicUrl(file.key);
        delete file.buffer;
      }
      res.once("finish", () => {
        if (res.statusCode >= 400) void cleanup();
      });
      next();
    } catch (err) {
      await cleanup();
      next(err);
    }
  });
};

/**
 * Generate signed URL for private files
 * @param {string} path - The full S3 path (e.g., 'private/users/profile-pictures/filename.jpg')
 * @param {number} expiresIn - URL expiry in seconds (default: 1 hour)
 */
export const generateSignedUrl = async (key, expiresIn = 3600) => {
  if (!key) throw new Error("Key is required");

  const command = new GetObjectCommand({
    Bucket: process.env.DO_SPACE_NAME,
    Key: key,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
};

/**
 * Get public URL (for public files)
 * @param {string} path - The full S3 path
 */
export const getPublicUrl = (key) => {
  if (!key) return null;

  return `https://${process.env.DO_SPACE_NAME}.${process.env.DO_REGION || process.env.DO_REIGON}.digitaloceanspaces.com/${key}`;
};

/**
 * Delete file from S3
 * @param {string} key - S3 object key
 */
export const deleteFile = async (key) => {
  if (!key) return;
  // Preview records may reference original listing photos in the same bucket.
  if (process.env.CC_LOCAL_PREVIEW === "1" && !/^(public|private)\/local-preview\//.test(key)) return;

  const command = new DeleteObjectCommand({
    Bucket: process.env.DO_SPACE_NAME,
    Key: key,
  });

  // A stale file must not turn an already committed database update into a failed upload.
  await s3Client.send(command).catch((error) => console.error("Object cleanup failed", key, error.name));
};
