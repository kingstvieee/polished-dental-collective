export async function apiRequest<T>(base: string, path: string, token: string, body?: unknown): Promise<T> {
  if (!base.startsWith('https://') || !path.startsWith('/') || path.startsWith('//')) {
    throw Error('CYNDENTÉ service is unavailable');
  }
  const response = await fetch(base.replace(/\/$/, '') + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error ?? 'Request failed');
  return data;
}

export type Request = <T>(path: string, body?: unknown) => Promise<T>;
