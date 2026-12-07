
export const commonResponses = {
    success: {
      OPERATION_SUCCESSFUL: 'Operation completed successfully.',
      DATA_FETCHED: 'Data fetched successfully.',
    },
    fail: {
      INTERNAL_SERVER_ERROR: 'Internal server error.',
      VALIDATION_ERROR: 'Validation failed.',
      UNAUTHORIZED: 'You are not authorized to access this route.',
      ACCESS_DENIED: 'Access denied.',
      INVALID_TOKEN: 'Invalid token.',
      NO_TOKEN_PROVIDED: 'No token provided.',
      ROUTE_NOT_FOUND: 'The requested route does not exist.',
      INVALID_ID: 'Invalid ID.',
      DUPLICATE: 'A record with this value already exists.',
      TOO_MANY_REQUESTS: 'Too many requests. Please try again later.',
      TOO_MANY_LOGIN_ATTEMPTS: 'Too many login attempts. Please try again later.',
      TOO_MANY_CONTACT_MESSAGES: 'Too many messages. Please try again later or contact us on WhatsApp.',
      INVALID_FILE_TYPE: 'Invalid file type. Only JPEG, PNG, GIF, WebP and AVIF images are allowed.',
      FILE_TOO_LARGE: 'File is too large.',
      TOO_MANY_FILES: 'Too many files uploaded.',
      FILE_UPLOAD_FAILED: 'File upload failed.',
    },
  };