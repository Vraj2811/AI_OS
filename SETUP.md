# VS Code Chat Extension - Setup Guide

A powerful package installation extension with real-time command output and intelligent OS detection.

## Quick Start

### Prerequisites
- VS Code 1.75.0 or higher
- Node.js 14+ and npm
- Backend server running on `104.214.169.28:8000`

### Installation Steps

#### 1. Install Dependencies
Navigate to the extension folder and install npm packages:

```bash
cd vscode-chat-extension
npm install
```

This will install all required dependencies including:
- TypeScript
- VS Code Extension API
- Axios (for HTTP requests)

#### 2. Compile TypeScript
Compile the TypeScript source code to JavaScript:

```bash
npm run compile
```

You should see output like:
```
> chat-extension@0.0.1 compile
> tsc -p ./
```

This generates the compiled JavaScript files in the `out/` directory.

#### 3. Open in VS Code
Open the extension folder in VS Code:

```bash
code .
```

Or if already in the folder, just open VS Code.

#### 4. Reload VS Code Window
Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS) to open the Command Palette.

Type "Reload Window" and press Enter:
```
Ctrl+Shift+P → Reload Window
```

This reloads VS Code and loads the extension.

#### 5. Open Chat Window
After reloading, look at the **Activity Bar** on the left side of VS Code.

You should see a new icon (comment-discussion icon) at the bottom of the Activity Bar.

Click it to open the **Chat sidebar**.

## Usage

### Installing Packages

1. Type what you want to install in the chat input box
   - Examples: `python3`, `nodejs`, `docker`, `git`

2. Click **"Install"** or press **Enter**

3. The extension will:
   - Detect your OS and package manager
   - Send request to the backend server
   - Execute check commands
   - Display real-time output
   - Execute installation commands
   - Show final results

### Checking Server Status

Click the **"Ping"** button to verify the backend server is running.

You should see a response like:
```
✓ Health check passed: {"status": "healthy", ...}
```

## Features

### 🎯 Real-Time Command Output
- Displays actual command output in the chat
- Terminal-style formatting with syntax highlighting
- Error messages highlighted in red
- Success messages highlighted in green

### 🖥️ Intelligent OS Detection
Automatically detects your Linux distribution:
- **Arch Linux** → Uses `pacman` package manager
- **Ubuntu/Debian** → Uses `apt` package manager
- **Fedora** → Uses `dnf` package manager
- **CentOS/RHEL** → Uses `yum` package manager
- **macOS** → Uses `brew` package manager
- **Windows** → Uses `choco` package manager

### 🔄 Automatic Retry
- Failed commands are automatically retried up to 2 times
- Retry attempts are shown in the chat
- Only marks as complete when successful or max retries reached

### 📊 Pipeline Management
- Tracks command execution status
- Manages task queue
- Handles dependencies between commands
- Logs all operations

## Troubleshooting

### Extension doesn't appear in Activity Bar
1. Make sure you ran `npm run compile`
2. Reload the window again: `Ctrl+Shift+P` → `Reload Window`
3. Check the VS Code output console for errors: `Ctrl+Shift+U`

### "Health check failed" error
1. Verify the backend server is running on `104.214.169.28:8000`
2. Check your internet connection
3. Verify the server's `/health` endpoint is accessible

### Commands not executing
1. Check that you have proper permissions (may need sudo)
2. Verify the package manager is installed on your system
3. Check the terminal output for specific error messages

### Large output not displaying
- The extension supports up to 10MB of output per command
- Very large outputs may be truncated in the chat display

## Development

### Project Structure
```
vscode-chat-extension/
├── src/
│   ├── extension.ts          # Main extension entry point
│   └── chatViewProvider.ts   # Chat UI and logic
├── out/                      # Compiled JavaScript (auto-generated)
├── package.json              # Extension manifest
├── tsconfig.json             # TypeScript configuration
└── SETUP.md                  # This file
```

### Modifying the Extension

1. Edit files in `src/` directory
2. Run `npm run compile` to compile changes
3. Press `Ctrl+R` in the Extension Development Host to reload

### Available Commands

```bash
# Compile TypeScript
npm run compile

# Watch for changes and auto-compile
npm run watch

# Run linter
npm run lint

# Package as VSIX
vsce package
```

## Architecture

```
User Input (Chat)
    ↓
Extension detects OS/Distro
    ↓
Sends request to server (104.214.169.28:8000)
    ↓
Server generates check commands
    ↓
Extension executes commands
    ↓
Captures and displays output
    ↓
Server generates install commands
    ↓
Extension executes install commands
    ↓
Results displayed in chat
```

## API Endpoints Used

The extension communicates with these backend endpoints:

- `GET /health` - Health check
- `POST /start-pipeline` - Start installation pipeline
- `GET /get-next-task/{session_id}` - Get next command to execute
- `POST /submit-task-result` - Submit command result

## System Requirements

### Minimum
- VS Code 1.75.0+
- Node.js 14+
- 50MB disk space

### Recommended
- VS Code latest version
- Node.js 16+
- 100MB disk space
- 2GB RAM

## Supported Operating Systems

### Linux
- Ubuntu 18.04+
- Debian 10+
- Fedora 30+
- CentOS 7+
- Arch Linux
- Any systemd-based distribution

### macOS
- macOS 10.13+

### Windows
- Windows 10+

## Known Limitations

1. **Interactive Commands**: Commands requiring user input (like password prompts) may not work properly
2. **Sudo Password**: Requires terminal interaction for sudo commands
3. **Large Outputs**: Very large command outputs may be truncated
4. **Network**: Requires stable connection to backend server

## Future Improvements

- [ ] Interactive password input handling
- [ ] Real-time output streaming
- [ ] Progress indicators
- [ ] Command history
- [ ] Rollback functionality
- [ ] Parallel command execution
- [ ] Custom command support
- [ ] Installation profiles

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the VS Code output console: `Ctrl+Shift+U`
3. Check backend server logs
4. Verify network connectivity

## License

Same as parent project

## Version

- **Current Version**: 2.0
- **Last Updated**: October 2024
- **Status**: Active Development

