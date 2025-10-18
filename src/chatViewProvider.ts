import * as vscode from 'vscode';
import axios from 'axios';
import * as os from 'os';

export class ChatViewProvider implements vscode.WebviewViewProvider {
	public static readonly viewType = 'chatView';
	private _view?: vscode.WebviewView;
	private _terminal?: vscode.Terminal;
	private _sessionId?: string;
	private _currentTaskIndex = 0;
	private _tasks: any[] = [];

	constructor(private readonly _extensionUri: vscode.Uri) {}

	public resolveWebviewView(
		webviewView: vscode.WebviewView,
		context: vscode.WebviewViewResolveContext,
		_token: vscode.CancellationToken
	) {
		this._view = webviewView;

		webviewView.webview.options = {
			enableScripts: true,
			localResourceRoots: [this._extensionUri],
		};

		webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

		webviewView.webview.onDidReceiveMessage((message) =>
			this._handleMessage(message)
		);
	}

	private async _handleMessage(message: any) {
		switch (message.command) {
			case 'ping':
				try {
					const response = await axios.get('http://104.214.169.28:8000/health');
					this._view?.webview.postMessage({
						command: 'pongResponse',
						status: 'success',
						data: response.data,
					});
				} catch (error: any) {
					this._view?.webview.postMessage({
						command: 'pongResponse',
						status: 'error',
						error: error.message,
					});
				}
				break;

			case 'installPackage':
				await this._handleInstallRequest(message.query);
				break;

			case 'executeCommand':
				await this._executeCommand(message.command);
				break;
		}
	}

	private async _handleInstallRequest(query: string) {
		try {
			this._view?.webview.postMessage({
				command: 'addMessage',
				text: `Starting installation process for: ${query}`,
				isUser: false,
			});

			// Get system info
			const systemInfo = this._getSystemInfo();

			// Start pipeline
			const startResponse = await axios.post('http://104.214.169.28:8000/start-pipeline', {
				query: query,
				system_info: systemInfo,
			});

			this._sessionId = startResponse.data.session_id;
			this._currentTaskIndex = 0;
			this._tasks = [];

			this._view?.webview.postMessage({
				command: 'addMessage',
				text: `Pipeline started. Session ID: ${this._sessionId}`,
				isUser: false,
			});

			// Start polling for tasks
			await this._pollAndExecuteTasks();
		} catch (error: any) {
			this._view?.webview.postMessage({
				command: 'addMessage',
				text: `❌ Error: ${error.message}`,
				isUser: false,
			});
		}
	}

	private async _pollAndExecuteTasks() {
		if (!this._sessionId) {
			return;
		}

		try {
			const taskResponse = await axios.get(
				`http://104.214.169.28:8000/get-next-task/${this._sessionId}`
			);

			if (taskResponse.data.completed) {
				this._view?.webview.postMessage({
					command: 'addMessage',
					text: '✅ All tasks completed successfully!',
					isUser: false,
				});
				return;
			}

			const task = taskResponse.data.task;
			if (task) {
				this._view?.webview.postMessage({
					command: 'addMessage',
					text: `⚙️ Executing: ${task.command}`,
					isUser: false,
				});

				// Create terminal if not exists
				if (!this._terminal) {
					this._terminal = vscode.window.createTerminal('Package Installer');
					this._terminal.show();
				}

				// Execute command and capture output with retry logic
				const result = await this._executeCommandWithRetry(task.command, 2);

				// Display output
				if (result.success) {
					this._view?.webview.postMessage({
						command: 'addMessage',
						text: `✅ Success:\n${result.output}`,
						isUser: false,
					});
				} else {
					this._view?.webview.postMessage({
						command: 'addMessage',
						text: `❌ Failed:\n${result.output}`,
						isUser: false,
					});
				}

				// Submit result with output
				await axios.post('http://104.214.169.28:8000/submit-task-result', {
					session_id: this._sessionId,
					task_id: task.task_id,
					success: result.success,
					output: result.output,
					error: result.success ? null : result.output,
				});

				// Small delay before next task
				await new Promise(resolve => setTimeout(resolve, 500));

				// Poll next task
				await this._pollAndExecuteTasks();
			}
		} catch (error: any) {
			this._view?.webview.postMessage({
				command: 'addMessage',
				text: `❌ Error polling tasks: ${error.message}`,
				isUser: false,
			});
		}
	}

	private async _executeCommandWithRetry(
		command: string,
		maxRetries: number
	): Promise<{ success: boolean; output: string }> {
		const { execSync } = require('child_process');

		for (let attempt = 1; attempt <= maxRetries; attempt++) {
			try {
				const output = execSync(command, {
					encoding: 'utf-8',
					stdio: ['pipe', 'pipe', 'pipe'],
					maxBuffer: 10 * 1024 * 1024, // 10MB buffer
				});
				return {
					success: true,
					output: output.trim() || '(no output)',
				};
			} catch (error: any) {
				const errorMsg = error.stderr?.toString() || error.message || 'Unknown error';
				const isLastAttempt = attempt === maxRetries;

				if (isLastAttempt) {
					// Last attempt failed
					return {
						success: false,
						output: `Command failed after ${maxRetries} attempts:\n${errorMsg}`,
					};
				} else {
					// Retry
					this._view?.webview.postMessage({
						command: 'addMessage',
						text: `⚠️ Attempt ${attempt} failed, retrying... (${attempt}/${maxRetries})`,
						isUser: false,
					});

					// Wait before retry
					await new Promise(resolve => setTimeout(resolve, 1000));
				}
			}
		}

		return {
			success: false,
			output: 'Command execution failed',
		};
	}

	private async _executeCommand(command: string) {
		try {
			if (!this._terminal) {
				this._terminal = vscode.window.createTerminal('Package Installer');
				this._terminal.show();
			}

			this._terminal.sendText(command);
		} catch (error: any) {
			this._view?.webview.postMessage({
				command: 'addMessage',
				text: `❌ Error executing command: ${error.message}`,
				isUser: false,
			});
		}
	}

	private _getSystemInfo() {
		const platform = os.platform();
		const arch = os.arch();

		let osName = 'Linux';
		let distro = this._detectDistro();

		if (platform === 'darwin') {
			osName = 'macOS';
			distro = 'macOS';
		} else if (platform === 'win32') {
			osName = 'Windows';
			distro = 'Windows';
		}

		return {
			os: osName,
			arch: arch,
			distro: distro,
			package_manager: this._detectPackageManager(distro),
		};
	}

	private _detectDistro(): string {
		const fs = require('fs');
		const path = require('path');

		// Check for /etc/os-release (most Linux distros)
		const osReleasePath = '/etc/os-release';
		if (fs.existsSync(osReleasePath)) {
			try {
				const content = fs.readFileSync(osReleasePath, 'utf-8');
				const lines = content.split('\n');
				for (const line of lines) {
					if (line.startsWith('ID=')) {
						const distroId = line.split('=')[1].replace(/"/g, '').trim();
						return distroId;
					}
				}
			} catch (e) {
				// Fallback
			}
		}

		// Check for /etc/lsb-release (Ubuntu/Debian)
		const lsbReleasePath = '/etc/lsb-release';
		if (fs.existsSync(lsbReleasePath)) {
			try {
				const content = fs.readFileSync(lsbReleasePath, 'utf-8');
				if (content.includes('DISTRIB_ID=Ubuntu')) {
					return 'ubuntu';
				}
			} catch (e) {
				// Fallback
			}
		}

		return 'linux';
	}

	private _detectPackageManager(distro: string): string {
		const platform = os.platform();

		if (platform === 'darwin') {
			return 'brew';
		} else if (platform === 'win32') {
			return 'choco';
		}

		const distroLower = distro.toLowerCase();
		if (distroLower.includes('arch')) {
			return 'pacman';
		} else if (distroLower.includes('fedora')) {
			return 'dnf';
		} else if (distroLower.includes('centos') || distroLower.includes('rhel')) {
			return 'yum';
		} else if (distroLower.includes('ubuntu') || distroLower.includes('debian')) {
			return 'apt';
		}

		return 'apt'; // default fallback
	}

	private _getHtmlForWebview(webview: vscode.Webview): string {
		return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Chat</title>
	<style>
		* {
			margin: 0;
			padding: 0;
			box-sizing: border-box;
		}

		body {
			font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
			background: var(--vscode-editor-background);
			color: var(--vscode-editor-foreground);
			display: flex;
			flex-direction: column;
			height: 100vh;
		}

		.chat-container {
			display: flex;
			flex-direction: column;
			height: 100%;
			padding: 12px;
		}

		.messages {
			flex: 1;
			overflow-y: auto;
			margin-bottom: 12px;
			display: flex;
			flex-direction: column;
			gap: 8px;
		}

		.message {
			padding: 8px 12px;
			border-radius: 6px;
			max-width: 100%;
			word-wrap: break-word;
			font-size: 13px;
			line-height: 1.4;
		}

		.message.user {
			align-self: flex-end;
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
			max-width: 90%;
		}

		.message.assistant {
			align-self: flex-start;
			background: var(--vscode-editor-lineHighlightBackground);
			border: 1px solid var(--vscode-editor-lineHighlightBorder);
			max-width: 90%;
		}

		.message.output {
			align-self: flex-start;
			background: var(--vscode-editor-background);
			border: 1px solid var(--vscode-terminal-border);
			border-left: 3px solid var(--vscode-terminal-ansiGreen);
			font-family: 'Courier New', monospace;
			font-size: 12px;
			max-width: 95%;
			white-space: pre-wrap;
			word-break: break-all;
			padding: 10px;
		}

		.message.output.error {
			border-left-color: var(--vscode-terminal-ansiRed);
		}

		.input-area {
			display: flex;
			gap: 6px;
		}

		input {
			flex: 1;
			padding: 8px 10px;
			border: 1px solid var(--vscode-input-border);
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			border-radius: 3px;
			font-size: 12px;
		}

		button {
			padding: 8px 12px;
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
			border: none;
			border-radius: 3px;
			cursor: pointer;
			font-size: 12px;
			white-space: nowrap;
		}

		button:hover {
			background: var(--vscode-button-hoverBackground);
		}

		button:active {
			opacity: 0.8;
		}

		button:disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}
	</style>
</head>
<body>
	<div class="chat-container">
		<div class="messages" id="messages"></div>
		<div class="input-area">
			<input type="text" id="input" placeholder="What do you want to install?" />
			<button id="installBtn">Install</button>
			<button id="pingBtn">Ping</button>
		</div>
	</div>

	<script>
		const vscode = acquireVsCodeApi();
		const messagesDiv = document.getElementById('messages');
		const input = document.getElementById('input');
		const installBtn = document.getElementById('installBtn');
		const pingBtn = document.getElementById('pingBtn');

		function addMessage(text, isUser = false, isOutput = false) {
			const messageDiv = document.createElement('div');
			let className = 'message ';

			if (isOutput) {
				className += 'output';
				if (text.includes('Error') || text.includes('❌')) {
					className += ' error';
				}
			} else {
				className += isUser ? 'user' : 'assistant';
			}

			messageDiv.className = className;
			messageDiv.textContent = text;
			messagesDiv.appendChild(messageDiv);
			messagesDiv.scrollTop = messagesDiv.scrollHeight;
		}

		installBtn.addEventListener('click', () => {
			const text = input.value.trim();
			if (text) {
				addMessage(text, true);
				installBtn.disabled = true;
				vscode.postMessage({ command: 'installPackage', query: text });
				input.value = '';
			}
		});

		pingBtn.addEventListener('click', () => {
			addMessage('Pinging 104.214.169.28:8000/health...', true);
			vscode.postMessage({ command: 'ping' });
		});

		input.addEventListener('keypress', (e) => {
			if (e.key === 'Enter') {
				installBtn.click();
			}
		});

		window.addEventListener('message', (event) => {
			const message = event.data;

			if (message.command === 'pongResponse') {
				if (message.status === 'success') {
					addMessage('✓ Health check passed: ' + JSON.stringify(message.data), false);
				} else {
					addMessage('✗ Health check failed: ' + message.error, false);
				}
			} else if (message.command === 'addMessage') {
				const isOutput = message.text.includes('Output:') || message.text.includes('Executing:');
				addMessage(message.text, message.isUser || false, isOutput);
				if (message.isUser === false && !message.text.includes('Executing:')) {
					installBtn.disabled = false;
				}
			}
		});

		// Initial message
		addMessage('Hello! Type what you want to install and click "Install" or press Enter.', false);
	</script>
</body>
</html>`;
	}
}

