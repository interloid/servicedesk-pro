/**
 * A small client for the Heroku Platform API, for the Deploy workflow.
 *
 * Reads HEROKU_API_KEY from the environment. Error messages carry Heroku's
 * own explanation, which never echoes a value we sent.
 */
const API = "https://api.heroku.com";

export async function heroku(method, path, body) {
  const key = process.env.HEROKU_API_KEY;
  if (!key) throw new Error("HEROKU_API_KEY is not set.");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/vnd.heroku+json; version=3",
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    let detail = await res.text();
    try {
      detail = JSON.parse(detail).message ?? detail;
    } catch {
      // Not JSON: keep the text.
    }
    throw new Error(`${method} ${path}: ${res.status} ${detail}`);
  }
  return res.status === 204 ? null : res.json();
}

/** The app name, from HEROKU_APP_NAME, safe to put in a path. */
export function appPath() {
  const app = process.env.HEROKU_APP_NAME;
  if (!app) throw new Error("HEROKU_APP_NAME is not set.");
  return `/apps/${encodeURIComponent(app)}`;
}
