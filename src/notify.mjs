// Zero-dependency push notifier for task completion (Bark / ntfy / Feishu / DingTalk / WeCom / generic Webhook)

function detectChannel(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return 'none';
  try {
    const parsed = new URL(u);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('day.app') || parsed.pathname.toLowerCase().includes('/bark')) return 'bark';
    if (host.includes('ntfy.sh') || host.includes('ntfy.')) return 'ntfy';
    if (host.includes('open.feishu.cn') || host.includes('open.larksuite.com')) return 'feishu';
    if (host.includes('oapi.dingtalk.com')) return 'dingtalk';
    if (host.includes('qyapi.weixin.qq.com')) return 'wecom';
    return 'webhook';
  } catch {
    return 'invalid';
  }
}

export async function sendPushNotification(pushUrl, { title, body, kind = 'complete', conversationId = '' } = {}) {
  const url = String(pushUrl || '').trim();
  if (!url) return { ok: false, error: '未配置推送地址' };

  const channel = detectChannel(url);
  if (channel === 'invalid') return { ok: false, error: '推送 URL 格式无效' };

  const safeTitle = String(title || 'Antigravity Task').trim();
  const safeBody = String(body || '').trim() || safeTitle;

  try {
    let res;
    if (channel === 'bark') {
      const base = url.replace(/\/+$/, '');
      const endpoint = `${base}/${encodeURIComponent(safeTitle)}/${encodeURIComponent(safeBody)}?group=Powertools&sound=silence`;
      res = await fetch(endpoint, { method: 'GET', signal: AbortSignal.timeout(8000) });
    } else if (channel === 'ntfy') {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Title': safeTitle,
          'Priority': kind === 'error' ? 'high' : 'default',
          'Tags': kind === 'error' ? 'warning' : 'white_check_mark'
        },
        body: safeBody,
        signal: AbortSignal.timeout(8000)
      });
    } else if (channel === 'feishu') {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msg_type: 'text', content: { text: `${safeTitle}\n${safeBody}` } }),
        signal: AbortSignal.timeout(8000)
      });
    } else if (channel === 'dingtalk' || channel === 'wecom') {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgtype: 'text', text: { content: `${safeTitle}\n${safeBody}` } }),
        signal: AbortSignal.timeout(8000)
      });
    } else {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: kind === 'error' ? 'task_error' : 'task_complete',
          title: safeTitle,
          body: safeBody,
          conversationId,
          timestampMs: Date.now()
        }),
        signal: AbortSignal.timeout(8000)
      });
    }

    if (!res.ok) {
      return { ok: false, channel, status: res.status, error: `推送失败 (HTTP ${res.status})` };
    }
    return { ok: true, channel, status: res.status };
  } catch (err) {
    return { ok: false, channel, error: err?.message || '推送请求超时或网络异常' };
  }
}
