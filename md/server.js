const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT_DIR = __dirname;
const HEALTH_PATH = '/__md_reader_health';
const APP_ID = 'md-reader';
const HOST = '127.0.0.1';
const DEFAULT_PORT = 3456;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.markdown': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
};

function parseArgs(argv) {
    let shouldOpen = false;
    let port = Number(process.env.PORT) || DEFAULT_PORT;

    for (const arg of argv) {
        if (arg === '--open') {
            shouldOpen = true;
        } else if (arg.startsWith('--port=')) {
            const parsed = Number(arg.slice('--port='.length));
            if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
                port = parsed;
            } else {
                console.error(`无效端口：${arg}，请输入 1-65535 之间的整数。`);
                process.exit(1);
            }
        }
    }

    return { shouldOpen, port };
}

function openBrowser(url) {
    try {
        let child;
        if (process.platform === 'win32') {
            child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' });
        } else if (process.platform === 'darwin') {
            child = spawn('open', [url], { detached: true, stdio: 'ignore' });
        } else {
            child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
        }
        child.unref();
    } catch (error) {
        console.warn(`无法自动打开浏览器，请手动访问：${url}`);
    }
}

function probeExistingServer(port) {
    return new Promise((resolve) => {
        const req = http.get({ host: HOST, port, path: HEALTH_PATH, timeout: 1500 }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => {
                if (res.statusCode !== 200) {
                    resolve(false);
                    return;
                }
                try {
                    const data = JSON.parse(body);
                    resolve(Boolean(data && data.app === APP_ID && data.ok === true));
                } catch (error) {
                    resolve(false);
                }
            });
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
    });
}

function resolveFilePath(requestUrl) {
    const rawPath = (requestUrl || '/').split(/[?#]/, 1)[0];
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(rawPath);
    } catch (error) {
        return { error: 400 };
    }
    const normalized = decodedPath === '/' ? '/index.html' : decodedPath;
    const targetPath = path.resolve(ROOT_DIR, '.' + normalized);
    const rootPrefix = ROOT_DIR.endsWith(path.sep) ? ROOT_DIR : ROOT_DIR + path.sep;
    if (targetPath !== ROOT_DIR && !targetPath.startsWith(rootPrefix)) {
        return { error: 403 };
    }
    return { targetPath };
}

function createStaticServer() {
    return http.createServer((req, res) => {
        const method = req.method || 'GET';
        if (method !== 'GET' && method !== 'HEAD') {
            res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Method Not Allowed');
            return;
        }

        const rawPath = (req.url || '/').split(/[?#]/, 1)[0];
        if (rawPath === HEALTH_PATH) {
            const payload = JSON.stringify({ app: APP_ID, ok: true });
            res.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-cache'
            });
            res.end(method === 'HEAD' ? undefined : payload);
            return;
        }

        const resolved = resolveFilePath(req.url);
        if (resolved.error) {
            res.writeHead(resolved.error, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(resolved.error === 403 ? 'Forbidden' : 'Bad Request');
            return;
        }

        let filePath = resolved.targetPath;
        fs.stat(filePath, (statErr, stats) => {
            if (statErr) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Not Found');
                return;
            }
            if (stats.isDirectory()) {
                filePath = path.join(filePath, 'index.html');
            }
            fs.stat(filePath, (fileErr, fileStats) => {
                if (fileErr || !fileStats.isFile()) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Not Found');
                    return;
                }
                const ext = path.extname(filePath).toLowerCase();
                const contentType = MIME_TYPES[ext] || 'application/octet-stream';
                res.writeHead(200, {
                    'Content-Type': contentType,
                    'Content-Length': fileStats.size,
                    'Cache-Control': 'no-cache'
                });
                if (method === 'HEAD') {
                    res.end();
                    return;
                }
                const stream = fs.createReadStream(filePath);
                stream.on('error', () => {
                    if (!res.headersSent) {
                        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                    }
                    res.end('Internal Server Error');
                });
                stream.pipe(res);
            });
        });
    });
}

const { shouldOpen, port } = parseArgs(process.argv.slice(2));
const url = `http://localhost:${port}`;
const server = createStaticServer();

server.on('error', async (error) => {
    if (error && error.code === 'EADDRINUSE') {
        const isSelf = await probeExistingServer(port);
        if (isSelf) {
            console.log(`阅读器服务已在 ${url} 运行中`);
            if (shouldOpen && !process.env.NO_OPEN) openBrowser(url);
            process.exit(0);
        }
        console.error(`端口 ${port} 已被其他程序占用，请使用 node server.js --port=${port + 1} 或设置环境变量 PORT 后重试。`);
        process.exit(1);
    }
    console.error('服务启动失败：', error.message || error);
    process.exit(1);
});

server.listen(port, HOST, () => {
    console.log(`阅读器服务已启动：${url}`);
    console.log('按 Ctrl + C 可停止服务。');
    if (shouldOpen && !process.env.NO_OPEN) openBrowser(url);
});

function shutdown() {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
