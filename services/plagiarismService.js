const axios = require('axios');
const FormData = require('form-data');


async function getCopyleaksToken() {
  if (process.env.COPYLEAKS_AUTH_TOKEN) return process.env.COPYLEAKS_AUTH_TOKEN;

  const email = process.env.COPYLEAKS_EMAIL;
  const apiKey = process.env.COPYLEAKS_API_KEY;
  if (!email || !apiKey) return null;

  try {
    const resp = await axios.post('https://id.copyleaks.com/v3/account/login/api', {
      email,
      apiKey
    }, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 15000
    });
    const token = resp.data && (resp.data.access_token || resp.data.token || resp.data.accessToken);
    return token || null;
  } catch (err) {
    console.warn('Copyleaks auth failed:', err?.response?.data || err.message);
    return null;
  }
}

async function submitFilesToCopyleaks(token, files) {
  
  if (!token) throw new Error('Missing Copyleaks token');

  const apiBase = 'https://api.copyleaks.com/v3';
  try {
    const createResp = await axios.post(`${apiBase}/scans/create`, {
      properties: { title: `Repo scan ${Date.now()}`, sandbox: true }
    }, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      timeout: 15000
    });

    const scanId = createResp.data && createResp.data.id;
    for (const f of files) {
      const fd = new FormData();
      fd.append('file', Buffer.from(f.content, 'utf8'), { filename: f.path });
      try {
        await axios.post(`${apiBase}/scans/${scanId}/files`, fd, {
          headers: {
            Authorization: `Bearer ${token}`,
            ...fd.getHeaders()
          },
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
          timeout: 60000
        });
      } catch (uploadErr) {
        console.warn(`Copyleaks upload failed for ${f.path}:`, uploadErr?.response?.data || uploadErr.message);
      }
    }

    let result = null;
    try {
      const r = await axios.get(`${apiBase}/scans/${scanId}/results`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      result = r.data;
    } catch (pollErr) {
      console.warn('Copyleaks poll failed or results not ready yet:', pollErr?.response?.data || pollErr.message);
    }

    if (result) {
      const perFile = (result.files || []).map(f => ({
        path: f.fileName || f.name || 'unknown',
        plagiarismScore: Math.round((f.similarity || f.similarityScore || 0) * 100)
      }));
      const overall = perFile.length ? Math.round(perFile.reduce((s, p) => s + p.plagiarismScore, 0) / perFile.length) : 0;
      return { overall, perFile, raw: result };
    }

    return { overall: null, perFile: [], raw: { scanId } };
  } catch (err) {
    console.warn('Copyleaks submission flow failed:', err?.response?.data || err.message);
    throw err;
  }
}

async function fallbackScan(files) {
  const filenameCounts = {};
  for (const f of files) filenameCounts[f.path.split('/').pop()] = (filenameCounts[f.path.split('/').pop()] || 0) + 1;

  const perFile = files.map(f => {
    const name = f.path.split('/').pop();
    const duplicates = filenameCounts[name] > 1 ? 50 : 0;
    const sizeFactor = Math.min(50, Math.round((f.size / 1024) / 10));
    const score = Math.min(100, duplicates + sizeFactor);
    return { path: f.path, plagiarismScore: score };
  });

  const overall = Math.round(perFile.reduce((s, p) => s + p.plagiarismScore, 0) / Math.max(1, perFile.length));
  const raw = { note: 'fallback-local-heuristic-used' };
  return { overall, perFile, raw };
}

async function scan(files) {
  try {
    const token = await getCopyleaksToken();
    if (token) {
      try {
        const res = await submitFilesToCopyleaks(token, files);
        if (res) return res;
      } catch (e) {
        console.warn('Copyleaks integration error, falling back to local scan:', e?.message || e);
      }
    } else {
      console.warn('No Copyleaks credentials found, using fallback scan.');
    }
  } catch (err) {
    console.warn('Unexpected error in plagiarismService.scan copyleaks attempt:', err?.message || err);
  }

  return fallbackScan(files);
}

module.exports = { scan };