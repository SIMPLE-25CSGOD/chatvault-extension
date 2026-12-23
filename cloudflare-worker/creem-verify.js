// Free Cloudflare Worker proxy for secure Creem.io License Key verification.
// Deploy at https://dash.cloudflare.com -> Workers & Pages -> Create Worker.
// Add secret environment variable: CREEM_API_KEY = your Creem API key.
// Never place CREEM_API_KEY inside the Chrome extension client code!

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ valid: false, error: 'Method not allowed' }), {
        status: 405,
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    try {
      const { licenseKey, instanceName } = await request.json()
      if (!licenseKey || typeof licenseKey !== 'string') {
        return new Response(JSON.stringify({ valid: false, error: 'Missing license key' }), {
          status: 400,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }

      const creemRes = await fetch('https://api.creem.io/v1/licenses/activate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.CREEM_API_KEY,
        },
        body: JSON.stringify({
          key: licenseKey.trim(),
          instance_name: instanceName || 'ChatVault Chrome Extension',
        }),
      })

      const data = await creemRes.json().catch(() => ({}))
      const valid = creemRes.ok && (data.status === 'active' || data.valid === true || Boolean(data.instance))

      return new Response(
        JSON.stringify({
          valid,
          status: data.status || null,
          error: valid ? null : data.message || data.error || 'Invalid or already maxed license key.',
        }),
        {
          status: valid ? 200 : 400,
          headers: { ...cors, 'Content-Type': 'application/json' },
        },
      )
    } catch (err) {
      return new Response(JSON.stringify({ valid: false, error: 'Verification service error' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }
  },
}
