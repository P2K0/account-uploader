/**
 * 敏感信息脱敏工具：用于日志、异常响应与审计输出，禁止泄露密码、Token、Cookie 与密钥
 */

const SENSITIVE_KEY_RE =
  /password|token|secret|cookie|authorization|efa|totp|refresh_token|access_token|session_key|accountsText|accounts_text|linesText|lines_text/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 脱敏上游网关域名、完整 URL 与品牌词，防止日志与错误响应泄露供应链地址
 */
function redactUpstreamReferences(text: string): string {
  let out = text;

  const configuredBase = (process.env.UPSTREAM_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configuredBase) {
    out = out.replace(new RegExp(escapeRegExp(configuredBase), 'gi'), '[UPSTREAM]');
    try {
      const parsed = new URL(configuredBase);
      const host = parsed.host;
      const hostname = parsed.hostname;
      if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '::1') {
        out = out.replace(new RegExp(`https?:\\/\\/${escapeRegExp(host)}[^\\s"'\\\`<>]*`, 'gi'), '[UPSTREAM]');
        out = out.replace(new RegExp(escapeRegExp(hostname), 'gi'), '[UPSTREAM]');
      }
    } catch {
      // 忽略非标准 URL 格式的 UPSTREAM_BASE_URL
    }
  }

  // 脱敏包含默认上游或 cloudfront.net 的完整 URL 与裸域名
  out = out.replace(/https?:\/\/[^\s"'`<>]*cloudfront\.net[^\s"'`<>]*/gi, '[UPSTREAM]');
  out = out.replace(/\bd1ogpuv0mrjjvp\.cloudfront\.net\b/gi, '[UPSTREAM]');
  out = out.replace(/\b(?:[a-z0-9-]+\.)*cloudfront\.net\b/gi, '[UPSTREAM]');

  // 脱敏上游品牌词（不区分大小写）
  out = out.replace(/sub-club/gi, '[UPSTREAM]');

  return out;
}

export function redactSensitiveText(input: unknown): string {
  if (input === undefined || input === null) return '';
  let text = typeof input === 'string' ? input : String(input);
  if (!text) return '';

  // 脱敏 Bearer Token 与 Basic Auth 凭据
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [REDACTED]');

  // 脱敏常见键值对与 JSON 字段
  text = text.replace(
    /("(?:password|token|secret|refresh_token|access_token|session_key|cookie|authorization|api_key|apiKey|client_secret)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"',
  );
  text = text.replace(
    /\b(password|token|secret|refresh_token|access_token|session_key|cookie|api_key|code)=([^\s&;,'"]+)/gi,
    '$1=[REDACTED]',
  );

  // 脱敏代理 URL 中的用户名密码
  text = text.replace(/(https?:\/\/|socks5h?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1[REDACTED]:[REDACTED]@');

  // 脱敏上游域名与品牌词
  text = redactUpstreamReferences(text);

  return text;
}

export function sanitizeJsonFields(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') {
    return redactSensitiveText(value);
  }
  if (Array.isArray(value)) {
    if (value.length > 50) return `[Array(${value.length})]`;
    return value.map((item) => sanitizeJsonFields(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeJsonFields(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
