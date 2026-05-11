// GitHub Gist sync. Stores the whole state JSON in one file in a private gist.

const API = 'https://api.github.com';
const FILE = 'track-dashboard.json';

const headers = (token) => ({
  'Accept': 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json',
});

export const ping = async (token) => {
  const r = await fetch(`${API}/user`, { headers: headers(token) });
  if (!r.ok) throw new Error(`Token check failed: ${r.status}`);
  return r.json();
};

export const createGist = async (token, initialState) => {
  const body = {
    description: 'Track — personal dashboard data',
    public: false,
    files: { [FILE]: { content: JSON.stringify(initialState, null, 2) } },
  };
  const r = await fetch(`${API}/gists`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Gist create failed: ${r.status} ${await r.text()}`);
  return r.json();
};

export const pull = async (token, gistId) => {
  const r = await fetch(`${API}/gists/${gistId}`, { headers: headers(token) });
  if (!r.ok) throw new Error(`Gist pull failed: ${r.status}`);
  const data = await r.json();
  const file = data.files[FILE] || Object.values(data.files)[0];
  if (!file) throw new Error('Gist has no data file.');
  let content = file.content;
  if (file.truncated && file.raw_url) {
    const raw = await fetch(file.raw_url);
    content = await raw.text();
  }
  return { state: JSON.parse(content), updatedAt: data.updated_at };
};

export const push = async (token, gistId, state) => {
  const body = {
    files: { [FILE]: { content: JSON.stringify(state, null, 2) } },
  };
  const r = await fetch(`${API}/gists/${gistId}`, {
    method: 'PATCH',
    headers: headers(token),
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Gist push failed: ${r.status} ${await r.text()}`);
  return r.json();
};
