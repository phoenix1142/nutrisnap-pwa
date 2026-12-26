/**
 * Free Cloudflare Worker proxy for NutriSnap <-> Official Garmin Connect Personal API.
 * Deploy for $0 at https://dash.cloudflare.com -> Workers & Pages -> Create Worker -> paste & Deploy.
 */
export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }
    if (request.method !== 'POST') {
      return new Response('Use POST', { status: 405, headers: cors });
    }

    try {
      const { apiKey, startDate, endDate } = await request.json();
      if (!apiKey) {
        return Response.json({ message: 'Відсутній Garmin Personal API ключ' }, { status: 400, headers: cors });
      }

      const base = 'https://personal.connectapi.garmin.com';
      const tokenRes = await fetch(
        `${base}/personalapitoken-service/personal-api/personal-api-key/token`,
        {
          method: 'POST',
          headers: { Accept: '*/*', Authorization: `ApiKey ${apiKey}` },
        }
      );

      if (!tokenRes.ok) {
        return Response.json(
          { message: `Garmin відхилив Personal API ключ (${tokenRes.status})` },
          { status: tokenRes.status, headers: cors }
        );
      }

      const rawToken = (await tokenRes.text()).trim();
      let bearer = rawToken;
      if (rawToken.startsWith('{')) {
        const parsed = JSON.parse(rawToken);
        bearer = parsed.access_token || parsed.token || rawToken;
      }

      const headers = { Accept: 'application/json', Authorization: `Bearer ${bearer}` };
      const [actRes, sumRes] = await Promise.all([
        fetch(`${base}/activitylist-service/activities/search/activities?start=0&limit=30`, { headers }),
        fetch(
          `${base}/usersummary-service/v2/dailysummaries?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
          { headers }
        ),
      ]);

      const activities = actRes.ok ? await actRes.json() : [];
      const dailySummaries = sumRes.ok ? await sumRes.json() : [];

      return Response.json(
        { activities, dailySummaries, actStatus: actRes.status, sumStatus: sumRes.status },
        { headers: cors }
      );
    } catch (err) {
      return Response.json(
        { message: err instanceof Error ? err.message : 'Помилка проксі Garmin' },
        { status: 500, headers: cors }
      );
    }
  },
};
