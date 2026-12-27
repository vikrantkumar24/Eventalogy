#!/usr/bin/env node
/**
 * Uploads Eventalogy Android artifacts to Google Drive.
 *
 * Requirements:
 *   gcloud auth login --enable-gdrive-access
 *   (or set GOOGLE_ACCESS_TOKEN env var with drive.file scope)
 *
 * Usage:
 *   node tool/upload_to_drive.js [dist/android-YYYY-MM-DD] [--folder "Eventalogy Android Builds"]
 *
 * Stable file names are updated in place each build, so the shared Drive folder
 * always has the latest APK/AAB files and Drive keeps revision history.
 * Retries automatically when Google's Drive API rate-limits requests.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const os = require('os');
const { execSync } = require('child_process');

const FOLDER_NAME_DEFAULT = 'Eventalogy Android Builds';
const STATE_FILE = path.join(__dirname, '.drive_state.json');
const API_BASE = 'https://www.googleapis.com/drive/v3';
const UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const RETRY_DELAY_MS = Number(process.env.DRIVE_RETRY_DELAY_MS || 45000);
const MAX_RETRIES = Number(process.env.DRIVE_MAX_RETRIES || 20);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateOrTransientError(status, text) {
  if (status === 429 || (status >= 500 && status < 600)) return true;
  if (status === 403 && /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|Quota exceeded/i.test(text || '')) {
    return true;
  }
  return false;
}

function getToken() {
  if (process.env.GOOGLE_ACCESS_TOKEN && process.env.GOOGLE_ACCESS_TOKEN.trim()) {
    return process.env.GOOGLE_ACCESS_TOKEN.trim();
  }
  try {
    const token = execSync('gcloud auth print-access-token', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .pop();
    if (!token) throw new Error('empty token');
    return token;
  } catch (err) {
    throw new Error(
      'Could not get a Google access token. Run: gcloud auth login --enable-gdrive-access'
    );
  }
}

function readState() {
  try {
    if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {}
  return {};
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function rawRequest(method, url, token, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const payload = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;
    const req = https.request(
      {
        method,
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(payload ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
        timeout: 60000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`Drive API ${res.statusCode}: ${text.slice(0, 600)}`);
            err.status = res.statusCode;
            err.body = text;
            reject(err);
            return;
          }
          try {
            resolve(text ? JSON.parse(text) : {});
          } catch {
            resolve({});
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Drive API request timeout')));
    if (payload) req.write(payload);
    req.end();
  });
}

async function requestJson(method, url, token, body) {
  let attempt = 0;
  for (;;) {
    try {
      return await rawRequest(method, url, token, body);
    } catch (err) {
      const retryable = isRateOrTransientError(err.status, err.body) || /timeout|socket hang up|ECONNRESET|EAI_AGAIN/i.test(String(err.message || ''));
      if (!retryable || attempt >= MAX_RETRIES) throw err;
      attempt++;
      console.error(
        `Drive API rate/transient error (${err.status || err.message}). Retry ${attempt}/${MAX_RETRIES} in ${Math.round(RETRY_DELAY_MS / 1000)}s...`
      );
      await sleep(RETRY_DELAY_MS);
    }
  }
}

async function ensureFolder(token) {
  const state = readState();
  if (state.folderId) {
    return {
      id: state.folderId,
      name: state.folderName || FOLDER_NAME_DEFAULT,
      webViewLink: state.folderLink || `https://drive.google.com/drive/folders/${state.folderId}`,
    };
  }
  const folderName = FOLDER_NAME_DEFAULT;
  const q = encodeURIComponent(
    `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and 'root' in parents and trashed=false`
  );
  const found = await requestJson(
    'GET',
    `${API_BASE}/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=10`,
    token
  );
  let folder = found.files && found.files[0];
  if (!folder) {
    folder = await requestJson('POST', `${API_BASE}/files?fields=id,name,webViewLink`, token, {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['root'],
    });
  }
  state.folderId = folder.id;
  state.folderName = folderName;
  state.folderLink = folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`;
  saveState(state);
  return folder;
}

async function listFolderFiles(token, folderId) {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await requestJson(
    'GET',
    `${API_BASE}/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=200`,
    token
  );
  const map = {};
  for (const f of res.files || []) map[f.name] = f;
  return map;
}

function putStream(token, location, filePath, size, mimeType) {
  return new Promise((resolve, reject) => {
    const putUrl = new URL(location);
    const putReq = https.request(
      {
        method: 'PUT',
        hostname: putUrl.hostname,
        path: putUrl.pathname + putUrl.search,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': mimeType,
          'Content-Length': String(size),
        },
        timeout: 900000,
      },
      (putRes) => {
        const out = [];
        putRes.on('data', (c) => out.push(c));
        putRes.on('end', () => {
          const text = Buffer.concat(out).toString('utf8');
          if (putRes.statusCode < 200 || putRes.statusCode >= 300) {
            const err = new Error(`Drive upload failed ${putRes.statusCode}: ${text.slice(0, 600)}`);
            err.status = putRes.statusCode;
            err.body = text;
            reject(err);
            return;
          }
          try {
            resolve(JSON.parse(text || '{}'));
          } catch {
            resolve({});
          }
        });
      }
    );
    putReq.on('error', reject);
    putReq.on('timeout', () => putReq.destroy(new Error('Drive upload PUT timeout')));
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.pipe(putReq);
  });
}

async function uploadResumable(token, filePath, fileName, mimeType, fileId, folderId) {
  const size = fs.statSync(filePath).size;
  let attempt = 0;
  for (;;) {
    try {
      const metadata = fileId ? { name: fileName } : { name: fileName, parents: [folderId] };
      const metaBody = JSON.stringify(metadata);
      const initUrl = fileId
        ? `${UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=resumable&fields=id,name,size,webViewLink,modifiedTime`
        : `${UPLOAD_BASE}/files?uploadType=resumable&fields=id,name,size,webViewLink,modifiedTime`;
      // Initiate resumable session (one request).
      const init = await new Promise((resolve, reject) => {
        const initReq = https.request(
          initUrl,
          {
            method: fileId ? 'PATCH' : 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json; charset=UTF-8',
              'Content-Length': Buffer.byteLength(metaBody),
              'X-Upload-Content-Type': mimeType,
              'X-Upload-Content-Length': String(size),
            },
            timeout: 60000,
          },
          (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              if (res.statusCode !== 200 && res.statusCode !== 201) {
                const text = Buffer.concat(chunks).toString('utf8');
                const err = new Error(`Drive upload init ${res.statusCode}: ${text.slice(0, 600)}`);
                err.status = res.statusCode;
                err.body = text;
                reject(err);
                return;
              }
              const location = res.headers.location;
              if (!location) {
                reject(new Error('Drive upload did not return a resumable upload URL.'));
                return;
              }
              resolve(location);
            });
          }
        );
        initReq.on('error', reject);
        initReq.on('timeout', () => initReq.destroy(new Error('Drive upload init timeout')));
        initReq.write(metaBody);
        initReq.end();
      });
      return await putStream(token, init, filePath, size, mimeType);
    } catch (err) {
      const retryable =
        isRateOrTransientError(err.status, err.body) ||
        /timeout|socket hang up|ECONNRESET|EAI_AGAIN/i.test(String(err.message || ''));
      if (!retryable || attempt >= MAX_RETRIES) throw err;
      attempt++;
      console.error(
        `Upload rate/transient error for ${fileName} (${err.status || err.message}). Retry ${attempt}/${MAX_RETRIES} in ${Math.round(RETRY_DELAY_MS / 1000)}s...`
      );
      await sleep(RETRY_DELAY_MS);
    }
  }
}

async function downloadText(token, fileId) {
  const attempt = async () => {
    return new Promise((resolve, reject) => {
      const req = https.get(
        `${API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 },
        (res) => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf8');
              const err = new Error(`Drive download ${res.statusCode}: ${text.slice(0, 400)}`);
              err.status = res.statusCode;
              err.body = text;
              reject(err);
            });
            return;
          }
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        }
      );
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('Drive download timeout')));
    });
  };
  let attemptNo = 0;
  for (;;) {
    try {
      return await attempt();
    } catch (err) {
      const retryable = isRateOrTransientError(err.status, err.body);
      if (!retryable || attemptNo >= MAX_RETRIES) throw err;
      attemptNo++;
      console.error(`Download rate error. Retry ${attemptNo}/${MAX_RETRIES}...`);
      await sleep(RETRY_DELAY_MS);
    }
  }
}

function sha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toUpperCase();
}

function findLatestDist() {
  const distRoot = path.join(__dirname, '..', 'dist');
  if (!fs.existsSync(distRoot)) return null;
  const dirs = fs
    .readdirSync(distRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('android-'))
    .map((d) => ({
      full: path.join(distRoot, d.name),
      mtime: fs.statSync(path.join(distRoot, d.name)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime);
  return dirs[0] ? dirs[0].full : null;
}

async function main() {
  const args = process.argv.slice(2);
  let sourceDir = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--folder' && args[i + 1]) {
      i++;
    } else if (!args[i].startsWith('--')) {
      sourceDir = args[i];
    }
  }
  if (!sourceDir) sourceDir = findLatestDist();
  if (!sourceDir || !fs.existsSync(sourceDir)) {
    throw new Error('No dist/android-* folder found. Build artifacts first.');
  }
  sourceDir = path.resolve(sourceDir);
  const files = fs
    .readdirSync(sourceDir)
    .filter((f) => /\.(apk|aab)$/i.test(f))
    .sort();
  if (files.length === 0) throw new Error(`No APK/AAB files in ${sourceDir}`);

  const token = getToken();
  const folder = await ensureFolder(token);
  console.log(`Drive folder: ${folder.name} (${folder.id})`);
  console.log(`Folder link: ${folder.webViewLink}`);

  const existingMap = await listFolderFiles(token, folder.id);
  const state = readState();
  state.fileIds = state.fileIds || {};
  state.fileLinks = state.fileLinks || {};

  const now = new Date();
  const buildLabel = now.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const entries = [];
  for (const fileName of files) {
    const filePath = path.join(sourceDir, fileName);
    const size = fs.statSync(filePath).size;
    const hash = sha256(filePath);
    const mimeType = fileName.toLowerCase().endsWith('.aab')
      ? 'application/octet-stream'
      : 'application/vnd.android.package-archive';
    const existing = existingMap[fileName];
    const fileId = (existing && existing.id) || state.fileIds[fileName] || null;
    const result = await uploadResumable(token, filePath, fileName, mimeType, fileId, folder.id);
    const id = result.id || fileId;
    if (id) {
      state.fileIds[fileName] = id;
      state.fileLinks[fileName] = result.webViewLink || state.fileLinks[fileName] || `https://drive.google.com/file/d/${id}/view`;
      saveState(state);
    }
    console.log(`${existing || fileId ? 'Updated' : 'Uploaded'} ${fileName} (${size} bytes) -> ${result.webViewLink || id || ''}`);
    entries.push({ fileName, size, hash, link: result.webViewLink || `https://drive.google.com/file/d/${id}/view` });
  }

  // Update BUILDS.md (stable file containing latest build hashes + history).
  const logName = 'BUILDS.md';
  const existingLog = existingMap[logName];
  let previous = '';
  if (existingLog) {
    try {
      previous = await downloadText(token, existingLog.id);
    } catch {}
  }
  const entryText =
    `\n## Build ${buildLabel}\n` +
    `Source folder: ${path.basename(sourceDir)}\n\n` +
    entries.map((e) => `- **${e.fileName}** — ${e.size} bytes — SHA256 \`${e.hash}\``).join('\n') +
    '\n';
  const logContent = (previous || '# Eventalogy Android Builds\n') + entryText;
  const tmpLog = path.join(os.tmpdir(), `eventalogy_builds_${Date.now()}.md`);
  fs.writeFileSync(tmpLog, logContent, 'utf8');
  const logResult = await uploadResumable(
    token,
    tmpLog,
    logName,
    'text/markdown',
    existingLog ? existingLog.id : null,
    folder.id
  );
  const logId = logResult.id || (existingLog && existingLog.id);
  if (logId) {
    state.fileIds[logName] = logId;
    state.fileLinks[logName] = logResult.webViewLink || `https://drive.google.com/file/d/${logId}/view`;
    saveState(state);
  }
  fs.unlinkSync(tmpLog);
  console.log(`Updated ${logName}`);
  console.log(
    JSON.stringify(
      {
        folderId: folder.id,
        folderLink: folder.webViewLink,
        files: entries,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
