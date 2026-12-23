import dotenv from "dotenv";
import nodemailer from "nodemailer";
import { emailTemplates } from "./emailTemplates.js";

dotenv.config();
// Email configuration
const emailConfig = {
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: true,
  auth: {
    user: process.env.EMAIL_USERNAME,
    pass: process.env.EMAIL_PASSWORD,
  },
  // Explicit, generous timeouts (ms) so a stalled SMTP server eventually
  // fails instead of hanging indefinitely. Email sending is fire-and-forget
  // (see contactService.js), so these can be generous without affecting
  // HTTP response times.
  connectionTimeout: 60000,
  greetingTimeout: 60000,
  socketTimeout: 60000,
};

const transporter = nodemailer.createTransport(emailConfig);


/**
 * Send email using specified template
 * @param {string|string[]} to - Recipient email(s) (string or array)
 * @param {string} templateType - Template type from enum
 * @param {object} data - Data for template
 * @returns {Promise<void>}
 */
export const sendEmail = async (to, templateType, data) => {
  try {
    if (!emailTemplates[templateType]) {
      throw new Error(`Email template ${templateType} not found`);
    }

    const template = emailTemplates[templateType]({
      appName: process.env.APP_NAME,
      ...data,
    });

    // Normalize recipients into an array
    const recipients = Array.isArray(to) ? to : [to];

    // Send email to each recipient individually
    for (const recipient of recipients) {
      const mailOptions = {
        from: `"${process.env.APP_NAME || "Our App"}" 
        <${"contact@crowncastleproperties.com"}>`,
        to: recipient,
        subject: template.subject,
        text: template.text,
        html: template.html,
      };
      await transporter.sendMail(mailOptions);
    }
  } catch (error) {
    console.error("Error sending email:", error);
    throw error;
  }
};
