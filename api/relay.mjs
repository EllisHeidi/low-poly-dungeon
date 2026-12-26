// Runs on Vercel, not in the browser. It tells the game which relay (TURN server) to use when two networks cannot
// connect directly. The login is kept in the Vercel project settings, so that it is not in the public code:
//   RELAY_SERVER    for example relay1.expressturn.com:3478 (more than one: put a comma in between)
//   RELAY_USERNAME
//   RELAY_PASSWORD
// The names TURN_URL, TURN_USERNAME and TURN_PASSWORD work too.
export function relays(env) {
  const server = env.RELAY_SERVER || env.TURN_URL || '',
    username = (env.RELAY_USERNAME || env.TURN_USERNAME || '').trim(),
    credential = (env.RELAY_PASSWORD || env.TURN_PASSWORD || '').trim(),
    servers = server
      .split(',')
      .map((s) =>
        s
          .trim()
          .replace(/^turns?:(\/\/)?/, '')
          .replace(/\?.*$/, ''),
      )
      .filter(Boolean)
      .map((s) => (/:\d+$/.test(s) ? s : s + ':3478'));
  if (!servers.length || !username || !credential) return [];
  return [
    {
      urls: servers.flatMap((s) => [`turn:${s}?transport=udp`, `turn:${s}?transport=tcp`]),
      username,
      credential,
    },
  ];
}
export default {
  fetch(request) {
    // only for the game itself, not for other websites
    if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response('Not here', { status: 403 });
    return Response.json(relays(process.env), { headers: { 'cache-control': 'no-store' } });
  },
};
