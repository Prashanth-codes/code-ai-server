const axios = require('axios');


function basicFallbackAnalysis(files) {
  const perFile = files.map(f => {
    const text = f.content || '';
    const lines = Math.max(1, text.split('\n').length);
    const comments = (text.match(/\/\/|\/\*|\#|<!--/g) || []).length;
    const commentRatio = comments / lines;
    let score = Math.round(60 + Math.min(40, commentRatio * 200));
    if (lines > 2000) score = Math.max(10, score - 20);
    return { path: f.path, qualityScore: Math.max(0, Math.min(100, score)) };
  });
  const overall = Math.round(perFile.reduce((s, p) => s + p.qualityScore, 0) / Math.max(1, perFile.length));
  return { overall, perFile, raw: { note: 'fallback-basic-analysis' } };
}

async function sonarAuthHeader() {
  const token = process.env.SONARCLOUD_TOKEN;
  if (!token) return null;
  const basic = Buffer.from(`${token}:`).toString('base64');
  return { Authorization: `Basic ${basic}` };
}

async function findSonarProject(owner, repo) {
  const org = process.env.SONARCLOUD_ORG;
  const headers = await sonarAuthHeader();
  if (!headers) return null;

  try {
    const q = encodeURIComponent(`${owner}/${repo}`);
    const base = 'https://sonarcloud.io/api/projects/search';
    const url = org ? `${base}?organization=${encodeURIComponent(org)}&q=${encodeURIComponent(repo)}` : `${base}?q=${encodeURIComponent(repo)}`;
    const resp = await axios.get(url, { headers, timeout: 15000 });
    const projects = resp.data && resp.data.components;
    if (!projects || projects.length === 0) {
      const altUrl = `${base}?q=${encodeURIComponent(`${owner}_${repo}`)}`;
      const resp2 = await axios.get(altUrl, { headers, timeout: 15000 });
      const comps = resp2.data && resp2.data.components;
      if (comps && comps.length) return comps[0];
      return null;
    }
    return projects[0];
  } catch (err) {
    console.warn('SonarCloud project search failed:', err?.response?.data || err.message);
    return null;
  }
}

function convertSonarMeasuresToScore(measures) {
  const map = {};
  (measures || []).forEach(m => { map[m.metric] = m.value; });

  const bugs = Number(map.bugs || 0);
  const codeSmells = Number(map.code_smells || 0);
  const dup = Number(map.duplicated_lines_density || 0); 
  const coverage = Number(map.coverage || 0); 

  let score = 100;
  score -= Math.min(40, bugs * 2); 
  score -= Math.min(30, codeSmells * 0.5);
  score -= Math.min(30, dup); 
  score += Math.min(20, coverage * 0.2); 
  score = Math.round(Math.max(0, Math.min(100, score)));
  return score;
}

async function fetchSonarMeasures(componentKey) {
  const headers = await sonarAuthHeader();
  if (!headers) throw new Error('Missing SONARCLOUD_TOKEN');

  const metricKeys = ['bugs', 'code_smells', 'duplicated_lines_density', 'coverage'].join(',');

  try {
    const url = `https://sonarcloud.io/api/measures/component?component=${encodeURIComponent(componentKey)}&metricKeys=${metricKeys}`;
    const resp = await axios.get(url, { headers, timeout: 15000 });
    const measures = resp.data && resp.data.component && resp.data.component.measures;
    return measures || [];
  } catch (err) {
    console.warn('SonarCloud measures fetch failed:', err?.response?.data || err.message);
    throw err;
  }
}

async function analyze(files, meta = {}) {
  try {
    const headers = await sonarAuthHeader();
    if (!headers) {
      return basicFallbackAnalysis(files);
    }

    const owner = meta.owner || '';
    const repo = meta.repo || '';

    const project = await findSonarProject(owner, repo);
    if (!project || !project.key) {
      console.warn('Sonar project not found for', owner, repo, 'falling back');
      return basicFallbackAnalysis(files);
    }

    const measures = await fetchSonarMeasures(project.key);
    const overallScore = convertSonarMeasuresToScore(measures);

    const perFile = files.map(f => ({ path: f.path, qualityScore: overallScore }));

    const raw = { project, measures };
    return { overall: overallScore, perFile, raw };
  } catch (err) {
    console.warn('qualityService analyze error, using fallback:', err?.message || err);
    return basicFallbackAnalysis(files);
  }
}

module.exports = { analyze };