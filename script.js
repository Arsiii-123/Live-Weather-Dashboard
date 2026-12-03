const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let unit = 'metric', data = null;
const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } }, del(k) { try { localStorage.removeItem(k) } catch (e) { } } };

/* ---------- icons (inline SVG, no external images) ---------- */
function icon(main, id, night) {
    const sun = '<g stroke="#ffd166" stroke-width="4" stroke-linecap="round"><circle cx="32" cy="32" r="11" fill="#ffd166"/><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M15 49l4-4M45 19l4-4"/></g>';
    const moon = '<path d="M40 10a22 22 0 1 0 14 38A18 18 0 0 1 40 10z" fill="#e8ecff"/>';
    const cloud = (c = '#fff', y = 0) => `<path d="M20 ${46 + y}h26a10 10 0 0 0 1-20 14 14 0 0 0-27-3 11.5 11.5 0 0 0 0 23z" fill="${c}"/>`;
    let g;
    if (main === 'Clear') g = night ? moon : sun;
    else if (main === 'Clouds') g = (id <= 802 && !night ? '<g transform="translate(-8,-10) scale(.7)">' + sun + '</g>' : '') + cloud('#e6edf3');
    else if (main === 'Rain' || main === 'Drizzle') g = cloud('#cfd9e2', -6) + '<g stroke="#8fd0ff" stroke-width="4" stroke-linecap="round"><path d="M24 50l-3 8M34 50l-3 8M44 50l-3 8"/></g>';
    else if (main === 'Thunderstorm') g = cloud('#aab3c5', -6) + '<path d="M35 42l-8 11h7l-3 9 11-13h-7z" fill="#ffd166"/>';
    else if (main === 'Snow') g = cloud('#e6edf3', -6) + '<g fill="#fff"><circle cx="24" cy="52" r="2.6"/><circle cx="34" cy="56" r="2.6"/><circle cx="44" cy="52" r="2.6"/></g>';
    else g = '<g stroke="#e3e9ee" stroke-width="4" stroke-linecap="round"><path d="M12 24h40M8 34h44M16 44h36M12 54h30"/></g>';
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${g}</svg>`;
}
const isNight = w => (w.icon || '').endsWith('n');
function sky(w) { const m = w.main, n = isNight(w); if (m === 'Thunderstorm') return 'storm'; if (m === 'Rain' || m === 'Drizzle') return 'rain'; if (m === 'Snow') return 'snow'; if (n) return 'night'; if (m === 'Clouds') return 'clouds'; if (m === 'Clear') return 'clear'; return 'mist' }

/* ---------- demo data (same shape as OpenWeatherMap JSON) ---------- */
const DEMO = { karachi: ['Karachi', 'PK', 18000, 31, 64, 5.1, 1008, ['Haze', 'Clear', 'Clear', 'Clouds', 'Clear']], london: ['London', 'GB', 0, 11, 81, 6.2, 1012, ['Rain', 'Clouds', 'Rain', 'Clouds', 'Clear']], tokyo: ['Tokyo', 'JP', 32400, 17, 55, 3.4, 1019, ['Clear', 'Clouds', 'Rain', 'Clear', 'Clear']], 'new york': ['New York', 'US', -18000, 7, 60, 7, 1021, ['Clouds', 'Clear', 'Snow', 'Clouds', 'Clear']], hyderabad: ['Hyderabad', 'PK', 18000, 30, 48, 3.9, 1010, ['Clear', 'Clear', 'Haze', 'Clear', 'Clouds']], dubai: ['Dubai', 'AE', 14400, 28, 58, 4.5, 1013, ['Clear', 'Clear', 'Clear', 'Haze', 'Clear']] };
const WID = { Clear: [800, 'clear sky'], Clouds: [803, 'broken clouds'], Rain: [501, 'moderate rain'], Thunderstorm: [211, 'thunderstorm'], Snow: [601, 'light snow'], Haze: [721, 'haze'] };
function demo(city) {
    const d = DEMO[city.toLowerCase().split(',')[0].trim()];
    if (!d) throw { type: 'notfound' };
    const [name, country, tz, t, h, w, p, pat] = d, now = Math.floor(Date.now() / 1000), W = (m, n) => [{ id: WID[m][0], main: m, description: WID[m][1], icon: (m === 'Clear' ? '01' : '03') + (n ? 'n' : 'd') }];
    const hr = ts => ((ts + tz) / 3600) % 24, night = ts => hr(ts) < 6 || hr(ts) >= 19;
    const cur = { name, sys: { country, sunrise: now - hr(now) * 3600 + 6 * 3600, sunset: now - hr(now) * 3600 + 18.5 * 3600 }, timezone: tz, dt: now, main: { temp: t, feels_like: t + (h > 60 ? 2 : -1), humidity: h, pressure: p }, weather: W(pat[0], night(now)), wind: { speed: w }, visibility: 10000 };
    const base = Math.ceil(now / 10800) * 10800, list = [];
    for (let i = 0; i < 40; i++) {
        const dt = base + i * 10800, day = Math.floor((dt + tz) / 86400) - Math.floor((now + tz) / 86400), m = pat[Math.min(Math.max(day, 0), 4)];
        list.push({ dt, main: { temp: t + 4 * Math.cos((hr(dt) - 15) / 12 * Math.PI) + Math.sin(day * 1.7) * 2 }, weather: W(m, night(dt)), pop: (m === 'Rain' || m === 'Snow') ? .7 : .1 })
    }
    return Promise.resolve({ cur, fc: { city: { timezone: tz }, list } });
}

/* ---------- API ---------- */
async function api(path, params) {
    const url = new URL('https://api.openweathermap.org/data/2.5/' + path);
    Object.entries({ ...params, units: 'metric', appid: store.get('owm_key') }).forEach(([k, v]) => url.searchParams.set(k, v));
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 10000);
    let res;
    try { res = await fetch(url, { signal: ctl.signal }) }
    catch (e) { throw { type: e.name === 'AbortError' ? 'timeout' : 'network' } }
    finally { clearTimeout(to) }
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw { type: res.status === 404 ? 'notfound' : res.status === 401 ? 'key' : res.status === 429 ? 'limit' : 'http', msg: b.message } }
    return res.json();
}
async function fetchWeather(q) {
    if (!store.get('owm_key')) return demo(q.q || 'karachi');
    const [cur, fc] = await Promise.all([api('weather', q), api('forecast', q)]);
    return { cur, fc };
}

/* ---------- UI ---------- */
function status(kind, title, msg) {
    const s = $('#status'); $('#out').hidden = kind === 'ok'; s.hidden = kind === 'ok'; $('#out').hidden = kind !== 'ok';
    if (kind === 'loading') s.innerHTML = '<div class="spin" aria-hidden="true"></div><h2>Fetching the latest weather…</h2>';
    else if (kind !== 'ok') s.innerHTML = `<h2>${title}</h2><p>${msg}</p>`;
}
const ERR = {
    notfound: ['City not found', 'Check the spelling and try again, for example “Lahore” or “Paris, FR”.'],
    network: ['You seem to be offline', 'We couldn’t reach the weather service. Check your internet connection and try again.'],
    timeout: ['That took too long', 'The weather service didn’t respond in time. Please try again.'],
    key: ['API key problem', 'OpenWeatherMap rejected the key. Check it, or wait a little if it was just created.'],
    limit: ['Too many requests', 'You’ve hit the free plan limit. Wait a minute and try again.'],
    http: ['Something went wrong', 'The weather service returned an error. Please try again later.']
};
async function load(q, label) {
    status('loading');
    try {
        data = await fetchWeather(q);
        render(); addRecent(data.cur.name);
        $('#city').value = '';
    } catch (e) { const [t, m] = ERR[e.type] || ERR.http; status('err', t, m) }
}
const T = c => unit === 'metric' ? Math.round(c) + '°' : Math.round(c * 9 / 5 + 32) + '°';
const WS = m => unit === 'metric' ? Math.round(m * 3.6) + ' km/h' : Math.round(m * 2.237) + ' mph';
const VS = m => unit === 'metric' ? Math.min(m / 1000, 10).toFixed(0) + (m >= 10000 ? '+' : '') + ' km' : Math.min(m / 1609, 6).toFixed(1) + ' mi';
const clock = (ts, tz, o) => new Date((ts + tz) * 1000).toLocaleString('en-US', { timeZone: 'UTC', ...o });
function render() {
    const { cur: c, fc } = data, tz = c.timezone, w = c.weather[0];
    document.body.dataset.sky = sky(w);
    $('#cur').innerHTML = `<h2>${esc(c.name)}, ${esc(c.sys.country)}</h2><div class="when">${clock(Date.now() / 1000, tz, { weekday: 'long', hour: 'numeric', minute: '2-digit' })} local time</div>
    <div class="big">${icon(w.main, w.id, isNight(w))}<div class="temp">${T(c.main.temp)}</div></div>
    <div class="desc">${esc(w.description)}</div><div class="feels">Feels like ${T(c.main.feels_like)}</div>`;
    $('#stats').innerHTML = [
        ['Humidity', c.main.humidity + '%', `<div class="bar"><i style="width:${c.main.humidity}%"></i></div>`],
        ['Wind', WS(c.wind.speed), ''], ['Pressure', c.main.pressure + ' hPa', ''], ['Visibility', VS(c.visibility ?? 10000), ''],
        ['Sunrise', clock(c.sys.sunrise, tz, { hour: 'numeric', minute: '2-digit' }), ''], ['Sunset', clock(c.sys.sunset, tz, { hour: 'numeric', minute: '2-digit' }), '']
    ].map(([k, v, x]) => `<div class="panel stat"><small>${k}</small><b>${v}</b>${x}</div>`).join('');
    const days = {};
    fc.list.forEach(e => { const k = new Date((e.dt + fc.city.timezone) * 1000).toISOString().slice(0, 10); (days[k] = days[k] || []).push(e) });
    $('#fc').innerHTML = Object.keys(days).slice(0, 5).map((k, i) => {
        const a = days[k], t = a.map(e => e.main.temp), mid = a.reduce((b, e) => Math.abs(((e.dt + fc.city.timezone) / 3600) % 24 - 12) < Math.abs(((b.dt + fc.city.timezone) / 3600) % 24 - 12) ? e : b), mw = mid.weather[0], pop = Math.round(Math.max(...a.map(e => e.pop || 0)) * 100), dt = new Date(k + 'T12:00:00Z');
        return `<div class="panel day"><b>${i === 0 ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</b><small>${dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</small>${icon(mw.main, mw.id, false)}<span class="hl">${T(Math.max(...t))} <span>${T(Math.min(...t))}</span></span><span class="pop">${esc(mw.main)} · ${pop}% rain</span></div>`
    }).join('');
    status('ok');
}
function banner() { const b = $('#banner'), demoOn = !store.get('owm_key'); b.hidden = !demoOn; b.textContent = demoOn ? 'Demo mode: showing sample data for Karachi, London, Tokyo, New York, Hyderabad and Dubai. Add your OpenWeatherMap API key above for live weather in any city.' : '' }
function recent() { let r = []; try { r = JSON.parse(store.get('recent') || '[]') } catch (e) { } return r }
function addRecent(n) { const r = [n, ...recent().filter(x => x !== n)].slice(0, 5); store.set('recent', JSON.stringify(r)); drawRecent() }
function drawRecent() { $('#recent').innerHTML = recent().map(n => `<button type="button" class="chip" data-c="${esc(n)}">${esc(n)}</button>`).join('') }

$('#form').addEventListener('submit', e => { e.preventDefault(); const v = $('#city').value.trim(); if (!v) { status('err', 'Enter a city name', 'Type a city above to see its weather.'); return } load({ q: v }) });
$('#recent').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) load({ q: b.dataset.c }) });
$('#geo').onclick = () => {
    if (!navigator.geolocation) { status('err', 'Location not supported', 'Your browser can’t share your location. Search for a city instead.'); return }
    if (!store.get('owm_key')) { status('err', 'Live key needed', 'My location needs a live OpenWeatherMap key. Add one above, or search a demo city.'); return }
    status('loading'); navigator.geolocation.getCurrentPosition(p => load({ lat: p.coords.latitude, lon: p.coords.longitude }), () => status('err', 'Location blocked', 'Allow location access in your browser, or search for a city instead.'), { timeout: 10000 });
};
function setUnit(u) { unit = u; $('#uc').setAttribute('aria-pressed', u === 'metric'); $('#uf').setAttribute('aria-pressed', u === 'imperial'); if (data) render() }
$('#uc').onclick = () => setUnit('metric'); $('#uf').onclick = () => setUnit('imperial');
$('#savekey').onclick = () => { const k = $('#key').value.trim(); if (!k) return; store.set('owm_key', k); $('#key').value = ''; banner(); $('#keybox').open = false; status('err', 'Key saved', 'Search for any city to get live weather.') };
$('#clearkey').onclick = () => { store.del('owm_key'); banner(); status('err', 'Key removed', 'Back to demo mode. Search a demo city.') };

banner(); drawRecent();
load({ q: 'Karachi' });