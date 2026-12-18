export function getWebviewStyles(): string {
	return `
:root {
	--sc-bg: #111318;
	--sc-surface: #171A21;
	--sc-surface-hover: #1E222B;
	--sc-accent: #8B5CF6;
	--sc-accent-hover: #7C3AED;
	--sc-accent-secondary: #6366F1;
	--sc-success: #22C55E;
	--sc-warning: #F59E0B;
	--sc-error: #EF4444;
	--sc-text: #F3F4F6;
	--sc-text-muted: #9CA3AF;
	--sc-border: #2B2F3A;
	--sc-radius: 8px;
}

* {
	box-sizing: border-box;
}

html, body {
	margin: 0;
	padding: 0;
	background-color: var(--sc-bg);
	color: var(--sc-text);
	font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
	font-size: 13px;
	line-height: 1.45;
}

.sc-container {
	padding: 12px;
	display: flex;
	flex-direction: column;
	gap: 12px;
}

.sc-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding-bottom: 10px;
	border-bottom: 1px solid var(--sc-border);
}

.sc-brand {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.sc-logo {
	width: 24px;
	height: 24px;
	flex-shrink: 0;
	border-radius: 6px;
}

.sc-title-group {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.sc-title {
	font-size: 14px;
	font-weight: 600;
	color: var(--sc-text);
	margin: 0;
	letter-spacing: 0.01em;
}

.sc-subtitle {
	font-size: 11px;
	color: var(--sc-text-muted);
}

.sc-icon-btn {
	background: transparent;
	border: 1px solid transparent;
	color: var(--sc-text-muted);
	border-radius: 6px;
	padding: 5px 7px;
	cursor: pointer;
	font-size: 12px;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.sc-icon-btn:hover {
	background-color: var(--sc-surface-hover);
	color: var(--sc-text);
	border-color: var(--sc-border);
}

.sc-icon-btn:focus-visible,
.sc-btn:focus-visible,
.sc-recent-item:focus-visible {
	outline: 2px solid var(--sc-accent);
	outline-offset: 2px;
}

.sc-card {
	background-color: var(--sc-surface);
	border: 1px solid var(--sc-border);
	border-radius: var(--sc-radius);
	padding: 12px;
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.sc-welcome-title {
	font-size: 14px;
	font-weight: 600;
	margin: 0;
	color: var(--sc-text);
}

.sc-welcome-desc {
	margin: 0;
	font-size: 12px;
	color: var(--sc-text-muted);
}

.sc-actions {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.sc-actions-row {
	display: flex;
	gap: 8px;
	flex-wrap: wrap;
}

.sc-btn {
	appearance: none;
	border: 1px solid transparent;
	border-radius: 6px;
	padding: 8px 12px;
	font-size: 12px;
	font-weight: 500;
	font-family: inherit;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
	width: 100%;
}

.sc-btn:disabled {
	opacity: 0.55;
	cursor: not-allowed;
}

.sc-btn-primary {
	background: linear-gradient(135deg, var(--sc-accent), var(--sc-accent-secondary));
	color: #FFFFFF;
}

.sc-btn-primary:hover:not(:disabled) {
	background: linear-gradient(135deg, var(--sc-accent-hover), var(--sc-accent-secondary));
}

.sc-btn-secondary {
	background-color: var(--sc-bg);
	color: var(--sc-text);
	border-color: var(--sc-border);
}

.sc-btn-secondary:hover:not(:disabled) {
	background-color: var(--sc-surface-hover);
	border-color: var(--sc-accent);
}

.sc-btn-danger {
	background-color: rgba(239, 68, 68, 0.1);
	color: #FCA5A5;
	border-color: rgba(239, 68, 68, 0.35);
}

.sc-btn-danger:hover:not(:disabled) {
	background-color: rgba(239, 68, 68, 0.2);
	border-color: var(--sc-error);
}

.sc-btn-sm {
	padding: 4px 8px;
	font-size: 11px;
	width: auto;
}

.sc-section-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.sc-section-title {
	font-size: 11px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.06em;
	color: var(--sc-text-muted);
	margin: 0;
}

.sc-link-btn {
	background: none;
	border: none;
	color: var(--sc-text-muted);
	font-size: 11px;
	cursor: pointer;
	padding: 2px 4px;
	border-radius: 4px;
}

.sc-link-btn:hover {
	color: var(--sc-text);
	background-color: var(--sc-surface-hover);
}

.sc-badge {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	font-size: 10px;
	font-weight: 600;
	padding: 2px 6px;
	border-radius: 999px;
	border: 1px solid var(--sc-border);
	color: var(--sc-text-muted);
	background-color: var(--sc-bg);
	white-space: nowrap;
}

.sc-badge-accent {
	border-color: rgba(139, 92, 246, 0.45);
	color: #C4B5FD;
	background-color: rgba(139, 92, 246, 0.14);
}

.sc-badge-local {
	border-color: rgba(34, 197, 94, 0.4);
	color: #86EFAC;
	background-color: rgba(34, 197, 94, 0.12);
}

.sc-badge-mock {
	border-color: rgba(245, 158, 11, 0.4);
	color: #FCD34D;
	background-color: rgba(245, 158, 11, 0.12);
}

.sc-status-banner {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 8px 10px;
	border-radius: 6px;
	background-color: rgba(245, 158, 11, 0.1);
	border: 1px solid rgba(245, 158, 11, 0.3);
	font-size: 11px;
	color: #FDE68A;
}

.sc-status-dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	display: inline-block;
	flex-shrink: 0;
}

.sc-dot-online { background-color: var(--sc-success); }
.sc-dot-idle { background-color: var(--sc-warning); }
.sc-dot-offline { background-color: var(--sc-text-muted); }
.sc-dot-mock { background-color: var(--sc-warning); }

.sc-room-meta {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.sc-room-name {
	font-size: 14px;
	font-weight: 600;
	color: var(--sc-text);
	margin: 0;
	word-break: break-word;
}

.sc-room-id-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px;
	background-color: var(--sc-bg);
	border: 1px solid var(--sc-border);
	border-radius: 6px;
	padding: 5px 8px;
}

.sc-room-id {
	font-family: var(--vscode-editor-font-family, monospace);
	font-size: 12px;
	color: #C4B5FD;
	letter-spacing: 0.03em;
}

.sc-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.sc-participant {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 6px 8px;
	border-radius: 6px;
	background-color: var(--sc-bg);
	border: 1px solid var(--sc-border);
}

.sc-participant-left {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.sc-avatar {
	position: relative;
	width: 26px;
	height: 26px;
	border-radius: 50%;
	background: linear-gradient(135deg, var(--sc-accent), var(--sc-accent-secondary));
	color: #FFFFFF;
	font-size: 11px;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
}

.sc-avatar-mock {
	background: #2B2F3A;
	color: var(--sc-text);
}

.sc-avatar-dot {
	position: absolute;
	right: -1px;
	bottom: -1px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	border: 1.5px solid var(--sc-bg);
}

.sc-participant-info {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.sc-participant-name {
	font-size: 12px;
	font-weight: 500;
	color: var(--sc-text);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.sc-participant-sub {
	font-size: 10px;
	color: var(--sc-text-muted);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.sc-participant-tags {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
}

.sc-recent-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 8px 10px;
	border-radius: 6px;
	background-color: var(--sc-bg);
	border: 1px solid var(--sc-border);
	cursor: pointer;
	text-align: left;
	width: 100%;
	color: inherit;
	font-family: inherit;
	transition: background-color 0.15s ease, border-color 0.15s ease;
}

.sc-recent-item:hover {
	background-color: var(--sc-surface-hover);
	border-color: var(--sc-accent);
}

.sc-empty {
	padding: 14px 10px;
	text-align: center;
	color: var(--sc-text-muted);
	font-size: 12px;
	border: 1px dashed var(--sc-border);
	border-radius: 6px;
	background-color: rgba(17, 19, 24, 0.5);
}

.sc-error-banner {
	padding: 8px 10px;
	border-radius: 6px;
	background-color: rgba(239, 68, 68, 0.14);
	border: 1px solid rgba(239, 68, 68, 0.45);
	color: #FECACA;
	font-size: 12px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.sc-loading {
	padding: 16px;
	text-align: center;
	color: var(--sc-text-muted);
	font-size: 12px;
}

.sc-workspace-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 6px 8px;
	border-radius: 6px;
	background-color: var(--sc-bg);
	border: 1px solid var(--sc-border);
	font-size: 12px;
}

.sc-workspace-name {
	color: var(--sc-text);
	font-weight: 500;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.sc-tabs {
	display: flex;
	gap: 4px;
	background-color: var(--sc-bg);
	border: 1px solid var(--sc-border);
	border-radius: 6px;
	padding: 3px;
}

.sc-tab {
	flex: 1;
	background: transparent;
	border: none;
	color: var(--sc-text-muted);
	font-family: inherit;
	font-size: 12px;
	font-weight: 500;
	padding: 6px 8px;
	border-radius: 4px;
	cursor: pointer;
}

.sc-tab-active {
	background-color: var(--sc-surface-hover);
	color: var(--sc-text);
}

.sc-form {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.sc-field {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.sc-label {
	font-size: 11px;
	font-weight: 500;
	color: var(--sc-text-muted);
}

.sc-input {
	width: 100%;
	padding: 7px 9px;
	border-radius: 6px;
	border: 1px solid var(--sc-border);
	background-color: var(--sc-bg);
	color: var(--sc-text);
	font-family: inherit;
	font-size: 12px;
}

.sc-input:focus {
	outline: none;
	border-color: var(--sc-accent);
}

.sc-status-banner-connected {
	background-color: rgba(34, 197, 94, 0.1);
	border-color: rgba(34, 197, 94, 0.3);
	color: #86EFAC;
}

.sc-status-banner-offline {
	background-color: rgba(239, 68, 68, 0.1);
	border-color: rgba(239, 68, 68, 0.35);
	color: #FCA5A5;
}

.sc-field-error {
	font-size: 11px;
	color: #FCA5A5;
	margin-top: 2px;
}

.sc-input-error {
	border-color: var(--sc-error);
}

.sc-success-banner {
	padding: 8px 10px;
	border-radius: 6px;
	background-color: rgba(34, 197, 94, 0.14);
	border: 1px solid rgba(34, 197, 94, 0.45);
	color: #86EFAC;
	font-size: 12px;
}

.sc-link-accent {
	background: none;
	border: none;
	color: #C4B5FD;
	font-size: 11px;
	font-family: inherit;
	cursor: pointer;
	padding: 2px 0;
	text-align: left;
	align-self: flex-start;
}

.sc-link-accent:hover {
	text-decoration: underline;
	color: #DDD6FE;
}
`;
}
