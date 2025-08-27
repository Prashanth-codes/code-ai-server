const Analysis = require('../models/Analysis');
const { fetchRepoFiles } = require('../services/githubService');
const aiService = require('../services/aiDetectionService');
const plagiarismService = require('../services/plagiarismService');
const qualityService = require('../services/qualityService');
const { parseGithubUrl } = require('../utils/extractor');

async function analyzeRepo(req, res) {
  try {
    const { repoUrl } = req.body;
    if (!repoUrl) return res.status(400).json({ error: 'repoUrl is required' });

    const { owner, repo, files } = await fetchRepoFiles(repoUrl);

    const [aiRes, plagRes, qualRes] = await Promise.all([
      aiService.analyze(files),
      plagiarismService.scan(files),
      qualityService.analyze(files)
    ]);

    const fileMap = {};
    files.forEach(f => fileMap[f.path] = { path: f.path, size: f.size, ext: f.ext });

    (aiRes.perFile || []).forEach(p => { if (fileMap[p.path]) fileMap[p.path].aiScore = p.aiScore; });
    (plagRes.perFile || []).forEach(p => { if (fileMap[p.path]) fileMap[p.path].plagiarismScore = p.plagiarismScore; });
    (qualRes.perFile || []).forEach(p => { if (fileMap[p.path]) fileMap[p.path].qualityScore = p.qualityScore; });

    const filesForDb = Object.values(fileMap);

    const analysis = new Analysis({
      repoUrl,
      owner,
      repo,
      files: filesForDb,
      summary: {
        aiScore: aiRes.overall,
        plagiarismScore: plagRes.overall,
        maintainabilityScore: qualRes.overall
      },
      raw: {
        aiService: aiRes.raw,
        plagiarismService: plagRes.raw,
        qualityService: qualRes.raw
      }
    });

    await analysis.save();

    return res.json({ id: analysis._id, summary: analysis.summary });
  } catch (err) {
    console.error('analyzeRepo error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}

module.exports = { analyzeRepo };