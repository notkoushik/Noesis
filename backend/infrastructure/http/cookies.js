export function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader) return cookies;

  for (const rawPair of cookieHeader.split(';')) {
    const eqIdx = rawPair.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = rawPair.slice(0, eqIdx).trim();
    const val = rawPair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function getAuthCookieOptions(maxAgeMs) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {})
  };
}

export function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie('access_token', accessToken, getAuthCookieOptions(15 * 60 * 1000));
  res.cookie('refresh_token', refreshToken, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));
}

export function clearAuthCookies(res) {
  const baseOpts = getAuthCookieOptions();
  res.clearCookie('access_token', baseOpts);
  res.clearCookie('refresh_token', baseOpts);
}
