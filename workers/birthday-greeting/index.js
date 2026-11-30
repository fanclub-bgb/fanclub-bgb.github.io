const apiOrigin = 'https://planthegame.ch';
const tenantId = 'e5a30adc-0ded-4511-a10c-17e9078a49bf';
const cacheTtlSeconds = 21600;

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

function withCors(response, origin) {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

function berlinDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isValidDate(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!parts) return false;

  const [, yearText, monthText, dayText] = parts;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function isMember(value) {
  return typeof value === 'object'
    && value !== null
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && (value.deletionTime === undefined || value.deletionTime === null || typeof value.deletionTime === 'string')
    && (value.dateOfBirth === undefined || value.dateOfBirth === null || typeof value.dateOfBirth === 'string')
    && (value.function === undefined || value.function === null || typeof value.function === 'string')
    && (value.dateOfEntry === undefined || value.dateOfEntry === null || typeof value.dateOfEntry === 'string');
}

function cleanText(value, fallback, maxLength) {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
}

function formatEntryDate(value) {
  if (!isValidDate(value)) return 'deinem Eintritt';

  const date = new Date(`${value}T00:00:00.000Z`);
  return `dem ${new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date)}`;
}

function createGreeting(member, today) {
  const name = cleanText(member.name, 'Geburtstagskind', 80);
  const role = cleanText(member.function ?? '', 'deiner wichtigen Funktion', 100);
  const tenure = formatEntryDate(member.dateOfEntry);
  const messages = [
    `Alles Gute zum Geburtstag, ${name}! Seit ${tenure} sorgst du als ${role} dafür, dass bei der Guerilla alles rundläuft. Heute hast du Dienstfrei – außer beim Kuchen- und Bierprobieren.`,
    `Happy Birthday, ${name}! Dein Einsatz als ${role} seit ${tenure} ist unbezahlbar. Heute gilt nur deine wichtigste Aufgabe: feiern und Nachschlag sichern.`,
    `Hoch sollst du leben, ${name}! Seit ${tenure} bringst du als ${role} die Guerilla nach vorne. Heute ist deine einzige Pflicht: feiern – die Bierkontrolle übernehmen wir.`
  ];
  const variant = Array.from(`${member.id}${today}`).reduce((sum, character) => sum + character.charCodeAt(0), 0) % messages.length;
  return messages[variant];
}

export default {
  async fetch(request, env, context) {
    const origin = request.headers.get('Origin');
    const allowedOrigins = (env.ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim());
    if (!origin || !allowedOrigins.includes(origin)) {
      return jsonResponse({ error: 'Origin not allowed.' }, 403);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }

    if (request.method !== 'GET' || new URL(request.url).pathname !== '/api/birthday') {
      return jsonResponse({ error: 'Not found.' }, 404, {
        'Access-Control-Allow-Origin': origin,
        'Vary': 'Origin'
      });
    }

    try {
      const clientIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.RATE_LIMITER.limit({ key: clientIp });
      if (!success) {
        return withCors(jsonResponse({ error: 'Zu viele Anfragen. Bitte später erneut versuchen.' }, 429), origin);
      }

      const today = berlinDate();
      const cacheKey = new Request(`https://birthday-greeting-cache.invalid/v2/${today}`);
      const cached = await caches.default.match(cacheKey);
      if (cached) return withCors(cached, origin);

      const membersResponse = await fetch(`${apiOrigin}/Member/${tenantId}`);
      if (!membersResponse.ok) {
        throw new Error(`Member-API antwortete mit HTTP ${membersResponse.status}.`);
      }

      const members = await membersResponse.json();
      if (!Array.isArray(members) || !members.every(isMember)) {
        throw new Error('Die Member-API hat ein unerwartetes Datenformat zurückgegeben.');
      }

      const greetings = members
        .filter((member) => member.deletionTime == null
          && isValidDate(member.dateOfBirth)
          && member.dateOfBirth.slice(5) === today.slice(5))
        .map((member) => ({
          name: cleanText(member.name, 'Geburtstagskind', 80),
          message: createGreeting(member, today)
        }));

      const response = jsonResponse({ greetings }, 200, {
        'Cache-Control': `public, max-age=300, s-maxage=${cacheTtlSeconds}`
      });
      context.waitUntil(caches.default.put(cacheKey, response.clone()));
      return withCors(response, origin);
    } catch (error) {
      console.error('Geburtstagsgrüße konnten nicht erstellt werden.', error);
      return withCors(jsonResponse({ error: 'Geburtstagsgrüße sind gerade nicht verfügbar.' }, 502), origin);
    }
  }
};
