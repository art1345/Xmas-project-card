const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = __dirname;
const AUDIO_DIR = path.join(ROOT, "audio");
const AUDIO_EXTENSIONS = new Set([".aac", ".flac", ".m4a", ".mp3", ".ogg", ".wav"]);
const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

async function listSongs() {
  const entries = await fs.promises.readdir(AUDIO_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => {
      const filename = entry.name;
      return {
        id: `audio:${filename}`,
        label: path.parse(filename).name,
        file: `/audio/${encodeURIComponent(filename)}`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function serveFile(response, filePath) {
  let fileInfo;
  try {
    fileInfo = await fs.promises.stat(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    throw error;
  }

  if (!fileInfo.isFile()) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Length": fileInfo.size,
    "Content-Type": CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  fs.createReadStream(filePath).pipe(response);
}

function createServer() {
  return http.createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end("Method not allowed");
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      response.writeHead(400);
      response.end("Bad request");
      return;
    }

    if (pathname === "/api/songs") {
      try {
        sendJson(response, 200, await listSongs());
      } catch (error) {
        console.error("Could not read the audio folder:", error);
        sendJson(response, 500, { error: "Could not read the audio folder." });
      }
      return;
    }

    const publicFiles = {
      "/": "index.html",
      "/index.html": "index.html",
      "/app.js": "app.js",
      "/styles.css": "styles.css",
    };
    let filePath;
    if (Object.hasOwn(publicFiles, pathname)) {
      filePath = path.join(ROOT, publicFiles[pathname]);
    } else if (pathname.startsWith("/audio/")) {
      filePath = path.resolve(AUDIO_DIR, pathname.slice("/audio/".length));
      const relativePath = path.relative(AUDIO_DIR, filePath);
      if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
    } else {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    if (request.method === "HEAD") {
      try {
        const fileInfo = await fs.promises.stat(filePath);
        response.writeHead(fileInfo.isFile() ? 200 : 404, {
          "Content-Length": fileInfo.size,
          "Content-Type": CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        });
        response.end();
      } catch (error) {
        response.writeHead(error.code === "ENOENT" ? 404 : 500);
        response.end();
      }
      return;
    }

    try {
      await serveFile(response, filePath);
    } catch (error) {
      console.error("Could not serve requested file:", error);
      if (!response.headersSent) {
        response.writeHead(500);
        response.end("Internal server error");
      }
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, "127.0.0.1", () => {
    console.log(`Holiday Card Studio is running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
