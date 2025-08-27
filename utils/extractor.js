function parseGithubUrl(url) {
  if (!url) return null;
  try {
    if (url.startsWith('git@')) {
      const m = url.match(/git@[^:]+:([^/]+)\/(.+?)(\.git)?$/);
      if (m) return { owner: m[1], repo: m[2] };
    }
    const parsed = new URL(url);
    const parts = parsed.pathname.replace(/^\//, '').replace(/\.git$/, '').split('/');
    if (parts.length >= 2) {
      return { owner: parts[0], repo: parts[1] };
    }
  } catch (e) {
    return null;
  }
  return null;
}

module.exports = { parseGithubUrl };