import * as vscode from 'vscode';
import { getWebviewScript } from './scripts';
import { getWebviewStyles } from './styles';

export function buildWebviewHtml(
	webview: vscode.Webview,
	logoUri: vscode.Uri,
	nonce: string
): string {
	const csp = [
		"default-src 'none'",
		`img-src ${webview.cspSource} data:`,
		`style-src 'nonce-${nonce}'`,
		`script-src 'nonce-${nonce}'`,
	].join('; ');

	const styles = getWebviewStyles();
	const script = getWebviewScript();

	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<meta http-equiv="Content-Security-Policy" content="${csp}" />
	<title>Syncode</title>
	<style nonce="${nonce}">${styles}</style>
</head>
<body>
	<div id="app" data-logo-uri="${logoUri.toString()}"></div>
	<script nonce="${nonce}">${script}</script>
</body>
</html>`;
}
