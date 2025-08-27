const axios = require('axios');
const AdmZip = require('adm-zip');
const { parseGithubUrl } = require('../utils/extractor');

const IGNORED_DIRS = ['node_modules/', '.git/', 'vendor/', '.idea/', '__pycache__/'];
const MAX_FILE_SIZE = 200 * 1024;
function isIgnoredPath(p) {
  return IGNORED_DIRS.some(d => p.includes(d));
}

function getExt(path) {
  const idx = path.lastIndexOf('.');
  return idx === -1 ? '' : path.slice(idx + 1).toLowerCase();
}

async function fetchRepoFiles(repoUrl) {
  const parsed = parseGithubUrl(repoUrl);
  if (!parsed) throw new Error('Invalid GitHub URL');

  const { owner, repo } = parsed;
  const branch = 'HEAD';
  const url = `https://api.github.com/repos/${owner}/${repo}/zipball/${branch}`;
  const headers = {};

  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
  }
  headers['User-Agent'] = 'mern-analyzer-backend';

  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    headers
  });

  const zip = new AdmZip(Buffer.from(res.data));
  const entries = zip.getEntries();

  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const entryName = entry.entryName;
    const parts = entryName.split('/').slice(1);
    if (parts.length === 0) continue;
    const relativePath = parts.join('/');
    if (isIgnoredPath(relativePath)) continue;
    const size = entry.header.size || entry.getData().length;
    if (size === 0 || size > MAX_FILE_SIZE) continue;
    const ext = getExt(relativePath);
    let content;
    try {
      content = entry.getData().toString('utf8');
    } catch (e) {
      content = entry.getData().toString('base64');
    }
    files.push({ path: relativePath, content, size, ext });
  }

  return { owner, repo, files };
}

module.exports = { fetchRepoFiles };