import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ServiceUnavailableError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface PasswordResetEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function buildPasswordResetEmail(
  resetUrl: string,
  expiresInMinutes: number
): PasswordResetEmailTemplate {
  const subject = 'Reset your Syncode password';
  const safeUrl = resetUrl.replace(/"/g, '&quot;');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>${subject}</title></head>
<body style="margin:0;padding:24px;background-color:#111318;color:#F3F4F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#171A21;border:1px solid #2B2F3A;border-radius:12px;padding:28px;">
    <tr>
      <td>
        <div style="font-size:20px;font-weight:700;color:#F3F4F6;margin-bottom:6px;">Syncode</div>
        <div style="font-size:12px;color:#9CA3AF;margin-bottom:20px;">Real-Time Collaborative Coding for VS Code</div>
        <h1 style="font-size:18px;font-weight:600;color:#F3F4F6;margin:0 0 12px;">Password Reset Request</h1>
        <p style="font-size:14px;line-height:1.5;color:#D1D5DB;margin:0 0 20px;">
          We received a request to reset the password for your Syncode account. Click the button below to choose a new password.
        </p>
        <div style="margin:24px 0;">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:linear-gradient(135deg,#8B5CF6,#6366F1);color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:8px;">
            Reset Password
          </a>
        </div>
        <p style="font-size:12px;line-height:1.5;color:#9CA3AF;margin:0 0 12px;">
          Or copy and paste this link into your browser:<br />
          <a href="${safeUrl}" style="color:#C4B5FD;word-break:break-all;">${safeUrl}</a>
        </p>
        <p style="font-size:12px;line-height:1.5;color:#FCD34D;margin:16px 0 12px;">
          This link expires in ${expiresInMinutes} minutes and can only be used once.
        </p>
        <hr style="border:none;border-top:1px solid #2B2F3A;margin:20px 0;" />
        <p style="font-size:12px;line-height:1.5;color:#9CA3AF;margin:0;">
          <strong>Security notice:</strong> If you did not request a password reset, you can safely ignore this email. Your password will not be changed.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    'Syncode — Password Reset Request',
    '',
    'We received a request to reset the password for your Syncode account.',
    `Open this link to reset your password (expires in ${expiresInMinutes} minutes, single-use):`,
    resetUrl,
    '',
    'Security notice: If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
}

function maskEmailDomain(email: string): string {
  const parts = email.split('@');
  return parts.length === 2 ? `***@${parts[1]}` : '***';
}

export class EmailService {
  public static async sendPasswordResetEmail(
    toEmail: string,
    resetUrl: string,
    expiresInMinutes: number
  ): Promise<void> {
    if (env.isProduction && !resetUrl.startsWith('https://')) {
      throw new ServiceUnavailableError(
        'Password reset links must use HTTPS in production.',
        'INSECURE_RESET_URL'
      );
    }

    const template = buildPasswordResetEmail(resetUrl, expiresInMinutes);

    if (env.EMAIL_PROVIDER === 'resend') {
      if (!env.RESEND_API_KEY) {
        throw new ServiceUnavailableError(
          'Email provider is not configured.',
          'EMAIL_DELIVERY_FAILED'
        );
      }

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [toEmail],
          subject: template.subject,
          html: template.html,
          text: template.text,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        logger.error('Resend email delivery failed', { statusCode: response.status });
        throw new ServiceUnavailableError(
          'Unable to send password reset email right now.',
          'EMAIL_DELIVERY_FAILED'
        );
      }

      logger.info('Password reset email delivered via Resend', {
        recipient: maskEmailDomain(toEmail),
        expiresInMinutes,
      });
      return;
    }

    if (env.EMAIL_PROVIDER === 'smtp') {
      if (!env.SMTP_HOST || !env.SMTP_PORT) {
        throw new ServiceUnavailableError(
          'SMTP email provider is not configured.',
          'EMAIL_DELIVERY_FAILED'
        );
      }

      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth:
          env.SMTP_USER && env.SMTP_PASS
            ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
            : undefined,
      });

      try {
        await transporter.sendMail({
          from: env.EMAIL_FROM,
          to: toEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
      } catch (err) {
        logger.error('SMTP email delivery failed', {
          reason: err instanceof Error ? err.name : 'SmtpError',
        });
        throw new ServiceUnavailableError(
          'Unable to send password reset email right now.',
          'EMAIL_DELIVERY_FAILED'
        );
      }

      logger.info('Password reset email delivered via SMTP', {
        recipient: maskEmailDomain(toEmail),
        expiresInMinutes,
      });
      return;
    }

    // Local development/test console mode: log ONLY safe delivery metadata (never raw token or password)
    logger.info('Password reset email queued in development mode', {
      provider: 'console',
      recipient: maskEmailDomain(toEmail),
      subject: template.subject,
      expiresInMinutes,
    });
  }
}
