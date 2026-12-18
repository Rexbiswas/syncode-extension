import crypto from 'node:crypto';
import { Router } from 'express';
import { AuthService } from '../services/auth.service.js';

export const resetPageRouter = Router();

resetPageRouter.get('/reset-password', async (req, res) => {
  const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const isValid = rawToken.length > 0 ? await AuthService.verifyResetToken(rawToken) : false;
  const nonce = crypto.randomBytes(16).toString('hex');

  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self';`
  );
  res.setHeader('Cache-Control', 'no-store');

  const escapedToken = rawToken
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  res.status(isValid ? 200 : 400).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Password — Syncode</title>
  <style nonce="${nonce}">
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #111318;
      color: #F3F4F6;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #171A21;
      border: 1px solid #2B2F3A;
      border-radius: 12px;
      padding: 28px;
    }
    .brand { font-size: 18px; font-weight: 700; margin-bottom: 4px; }
    .sub { font-size: 12px; color: #9CA3AF; margin-bottom: 20px; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #9CA3AF; margin: 0 0 18px; line-height: 1.5; }
    .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
    label { font-size: 12px; color: #D1D5DB; font-weight: 500; }
    input {
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #2B2F3A;
      background: #111318;
      color: #F3F4F6;
      font-size: 13px;
    }
    input:focus { outline: none; border-color: #8B5CF6; }
    .strength { font-size: 11px; color: #9CA3AF; margin-top: 2px; }
    .strength.ok { color: #22C55E; }
    .strength.warn { color: #F59E0B; }
    .btn {
      width: 100%;
      padding: 10px 14px;
      border: none;
      border-radius: 8px;
      background: linear-gradient(135deg, #8B5CF6, #6366F1);
      color: #fff;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .msg {
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 12px;
      margin-bottom: 14px;
      display: none;
    }
    .msg.error { display: block; background: rgba(239,68,68,0.14); border: 1px solid rgba(239,68,68,0.45); color: #FECACA; }
    .msg.success { display: block; background: rgba(34,197,94,0.14); border: 1px solid rgba(34,197,94,0.45); color: #86EFAC; }
    .back { display: inline-block; margin-top: 14px; font-size: 12px; color: #C4B5FD; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">Syncode</div>
    <div class="sub">Real-Time Collaborative Coding for VS Code</div>
    <h1>Reset your password</h1>
    ${
      isValid
        ? `<p>Enter a strong new password for your Syncode account.</p>
           <div id="statusMsg" class="msg"></div>
           <form id="resetForm" data-token="${escapedToken}">
             <div class="field">
               <label for="pw">New Password</label>
               <input id="pw" type="password" required minlength="8" placeholder="8+ chars, upper, lower, number" />
               <div id="strength" class="strength">Must be 8+ chars with uppercase, lowercase, and a number.</div>
             </div>
             <div class="field">
               <label for="confirmPw">Confirm New Password</label>
               <input id="confirmPw" type="password" required minlength="8" placeholder="Re-enter new password" />
             </div>
             <button id="submitBtn" class="btn" type="submit">Reset Password</button>
           </form>
           <a class="back" href="vscode://">Return to VS Code Login</a>`
        : `<div class="msg error">This password reset link is invalid, expired, or has already been used. Please request a new reset link from Syncode in VS Code.</div>
           <a class="back" href="vscode://">Return to VS Code Login</a>`
    }
  </div>
  ${
    isValid
      ? `<script nonce="${nonce}">
    (function () {
      var form = document.getElementById('resetForm');
      var pw = document.getElementById('pw');
      var confirmPw = document.getElementById('confirmPw');
      var strength = document.getElementById('strength');
      var msg = document.getElementById('statusMsg');
      var btn = document.getElementById('submitBtn');

      function checkStrength(val) {
        var score = 0;
        if (val.length >= 8) score++;
        if (/[A-Z]/.test(val)) score++;
        if (/[a-z]/.test(val)) score++;
        if (/[0-9]/.test(val)) score++;
        return score;
      }

      pw.addEventListener('input', function () {
        var score = checkStrength(pw.value);
        if (score === 4) {
          strength.textContent = 'Password strength: Strong';
          strength.className = 'strength ok';
        } else if (score >= 2) {
          strength.textContent = 'Password strength: Medium (needs upper, lower, number, 8+ chars)';
          strength.className = 'strength warn';
        } else {
          strength.textContent = 'Password strength: Weak';
          strength.className = 'strength';
        }
      });

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        msg.className = 'msg';
        msg.textContent = '';

        if (checkStrength(pw.value) < 4) {
          msg.className = 'msg error';
          msg.textContent = 'Password must be at least 8 characters with uppercase, lowercase, and a number.';
          return;
        }
        if (pw.value !== confirmPw.value) {
          msg.className = 'msg error';
          msg.textContent = 'Passwords do not match.';
          return;
        }

        btn.disabled = true;
        btn.textContent = 'Resetting...';
        try {
          var token = form.getAttribute('data-token') || '';
          var res = await fetch('/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token, password: pw.value })
          });
          var data = await res.json();
          if (!res.ok) {
            msg.className = 'msg error';
            msg.textContent = (data && data.message) || (data && data.error && data.error.message) || 'Could not reset password.';
            btn.disabled = false;
            btn.textContent = 'Reset Password';
            return;
          }
          msg.className = 'msg success';
          msg.textContent = data.message || 'Password reset successfully. Please sign in with your new password in VS Code.';
          form.style.display = 'none';
        } catch (err) {
          msg.className = 'msg error';
          msg.textContent = 'Network error while resetting password.';
          btn.disabled = false;
          btn.textContent = 'Reset Password';
        }
      });
    })();
  </script>`
      : ''
  }
</body>
</html>`);
});
