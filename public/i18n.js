const DICT = {
  'zh-CN': {
    lanReadonly: 'LAN · 只读看板',
    loading: '加载中…',
    tabProgress: '任务进度',
    tabOverview: '用量概览',
    readonlyBadge: '只读',
    runningGroup: '运行中',
    recentGroup: '近期会话',
    noSessions: '暂无会话记录',
    connected: '实时同步',
    connecting: '连接中',
    reconnecting: '重连中…',
    themeAuto: '主题：跟随系统',
    themeLight: '主题：浅色',
    themeDark: '主题：深色',
    statusRunning: '运行中',
    statusCanceling: '正在取消',
    statusComplete: '已完成',
    statusStopped: '已停止',
    statusError: '出错',
    statusUnknown: '空闲',
    phaseThinking: '思考中',
    phaseTool: '调用工具',
    phaseWaiting: '等待响应',
    phaseSubagent: '子智能体执行中',
    phaseBackground: '后台任务运行中',
    phaseRetry: '重试中',
    phaseIdle: '就绪',
    tasksTitle: '任务步骤清单',
    noTasks: '当前会话未生成步骤清单',
    activityTitle: '近期工具活动',
    noActivity: '暂无工具调用记录',
    contextTitle: '上下文窗口拆解',
    contextUsed: '已占用',
    contextLimit: '窗口上限',
    contextInput: '新输入',
    contextCache: '缓存读取',
    contextOutput: '输出',
    telemetryTitle: '速度与延迟',
    tpsAvg: '平均速度',
    tpsPeak: '峰值速度',
    tpsLatest: '最新速度',
    ttftAvg: '平均 TTFT',
    ttftP50: 'P50 TTFT',
    ttftP90: 'P90 TTFT',
    cacheHit: '缓存命中率',
    totalTokens: '总 Token',
    requests: '请求数',
    errors: '错误数',
    estCost: '参考费用',
    turns: '轮次',
    elapsed: '耗时',
    quotaTitle: '实时模型额度',
    noQuota: '未检测到额度采样数据（quota-samples.json）',
    quotaRemaining: '剩余',
    quotaResetIn: '重置倒计时',
    quotaExpired: '周期已结束',
    quotaObserved: '周期观测',
    kpiRequests: '请求次数',
    kpiTokens: 'Token 总量',
    kpiCacheHit: '缓存命中率',
    kpiCost: '参考费用',
    cacheSaved: '缓存节省',
    successCount: '成功',
    errorCount: '失败',
    retryCount: '重试',
    trendTitle: '周期用量趋势',
    modelsTitle: '模型分布',
    projectsTitle: '项目分布',
    heatmapTitle: '53 周活动热力图',
    activeDays: '活跃天数',
    less: '少',
    more: '多',
    other: '其他',
    unassigned: '未关联项目',
    noData: '当前周期暂无数据',
    pricingStandard: '标准价',
    pricingPromo: '优惠价',
    ranges: {
      weeklyQuota: '周额度周期',
      today: '今天',
      '24h': '24 小时',
      yesterday: '昨天',
      week: '本周',
      month: '本月',
      '30d': '近 30 天',
      all: '全部'
    },
    groups: {
      commands: '命令',
      reads: '读取',
      edits: '编辑',
      searches: '搜索',
      other: '工具'
    }
  },
  'zh-TW': {
    lanReadonly: 'LAN · 唯讀看板',
    loading: '載入中…',
    tabProgress: '任務進度',
    tabOverview: '用量概覽',
    readonlyBadge: '唯讀',
    runningGroup: '執行中',
    recentGroup: '近期工作階段',
    noSessions: '暫無工作階段紀錄',
    connected: '即時同步',
    connecting: '連線中',
    reconnecting: '重新連線中…',
    themeAuto: '主題：跟隨系統',
    themeLight: '主題：淺色',
    themeDark: '主題：深色',
    statusRunning: '執行中',
    statusCanceling: '取消中',
    statusComplete: '已完成',
    statusStopped: '已停止',
    statusError: '錯誤',
    statusUnknown: '閒置',
    phaseThinking: '思考中',
    phaseTool: '呼叫工具',
    phaseWaiting: '等待回應',
    phaseSubagent: '子代理執行中',
    phaseBackground: '背景任務執行中',
    phaseRetry: '重試中',
    phaseIdle: '就緒',
    tasksTitle: '任務步驟清單',
    noTasks: '目前工作階段尚未建立步驟清單',
    activityTitle: '近期工具活動',
    noActivity: '暫無工具呼叫紀錄',
    contextTitle: '上下文視窗拆解',
    contextUsed: '已佔用',
    contextLimit: '視窗上限',
    contextInput: '新輸入',
    contextCache: '快取讀取',
    contextOutput: '輸出',
    telemetryTitle: '速度與延遲',
    tpsAvg: '平均速度',
    tpsPeak: '峰值速度',
    tpsLatest: '最新速度',
    ttftAvg: '平均 TTFT',
    ttftP50: 'P50 TTFT',
    ttftP90: 'P90 TTFT',
    cacheHit: '快取命中率',
    totalTokens: '總 Token',
    requests: '請求數',
    errors: '錯誤數',
    estCost: '參考費用',
    turns: '輪次',
    elapsed: '耗時',
    quotaTitle: '即時模型額度',
    noQuota: '未偵測到額度採樣資料（quota-samples.json）',
    quotaRemaining: '剩餘',
    quotaResetIn: '重置倒數',
    quotaExpired: '週期已結束',
    quotaObserved: '週期觀測',
    kpiRequests: '請求次數',
    kpiTokens: 'Token 總量',
    kpiCacheHit: '快取命中率',
    kpiCost: '參考費用',
    cacheSaved: '快取節省',
    successCount: '成功',
    errorCount: '失敗',
    retryCount: '重試',
    trendTitle: '週期用量趨勢',
    modelsTitle: '模型分佈',
    projectsTitle: '專案分佈',
    heatmapTitle: '53 週活動熱力圖',
    activeDays: '活躍天數',
    less: '少',
    more: '多',
    other: '其他',
    unassigned: '未關聯專案',
    noData: '目前週期暫無資料',
    pricingStandard: '標準價',
    pricingPromo: '優惠價',
    ranges: {
      weeklyQuota: '週額度週期',
      today: '今天',
      '24h': '24 小時',
      yesterday: '昨天',
      week: '本週',
      month: '本月',
      '30d': '近 30 天',
      all: '全部'
    },
    groups: {
      commands: '指令',
      reads: '讀取',
      edits: '編輯',
      searches: '搜尋',
      other: '工具'
    }
  },
  en: {
    lanReadonly: 'LAN · Read-Only',
    loading: 'Loading…',
    tabProgress: 'Progress',
    tabOverview: 'Overview',
    readonlyBadge: 'Read-Only',
    runningGroup: 'Running',
    recentGroup: 'Recent Chats',
    noSessions: 'No conversations found',
    connected: 'Live',
    connecting: 'Connecting',
    reconnecting: 'Reconnecting…',
    themeAuto: 'Theme: System',
    themeLight: 'Theme: Light',
    themeDark: 'Theme: Dark',
    statusRunning: 'Running',
    statusCanceling: 'Canceling',
    statusComplete: 'Complete',
    statusStopped: 'Stopped',
    statusError: 'Error',
    statusUnknown: 'Idle',
    phaseThinking: 'Thinking',
    phaseTool: 'Running Tool',
    phaseWaiting: 'Waiting',
    phaseSubagent: 'Subagent Active',
    phaseBackground: 'Background Task',
    phaseRetry: 'Retrying',
    phaseIdle: 'Ready',
    tasksTitle: 'Task Steps',
    noTasks: 'No task checklist in this session',
    activityTitle: 'Recent Tool Activity',
    noActivity: 'No recent tool calls',
    contextTitle: 'Context Window',
    contextUsed: 'Used',
    contextLimit: 'Limit',
    contextInput: 'Input',
    contextCache: 'Cache Read',
    contextOutput: 'Output',
    telemetryTitle: 'Speed & Latency',
    tpsAvg: 'Avg TPS',
    tpsPeak: 'Peak TPS',
    tpsLatest: 'Latest TPS',
    ttftAvg: 'Avg TTFT',
    ttftP50: 'P50 TTFT',
    ttftP90: 'P90 TTFT',
    cacheHit: 'Cache Hit',
    totalTokens: 'Total Tokens',
    requests: 'Requests',
    errors: 'Errors',
    estCost: 'Est. Cost',
    turns: 'Turns',
    elapsed: 'Elapsed',
    quotaTitle: 'Live Quota',
    noQuota: 'No quota samples found (quota-samples.json)',
    quotaRemaining: 'Remaining',
    quotaResetIn: 'Resets in',
    quotaExpired: 'Cycle ended',
    quotaObserved: 'Observed',
    kpiRequests: 'Requests',
    kpiTokens: 'Total Tokens',
    kpiCacheHit: 'Cache Hit Rate',
    kpiCost: 'Est. Cost',
    cacheSaved: 'Cache Saved',
    successCount: 'OK',
    errorCount: 'Errors',
    retryCount: 'Retries',
    trendTitle: 'Usage Trend',
    modelsTitle: 'Model Distribution',
    projectsTitle: 'Project Distribution',
    heatmapTitle: '53-Week Activity Heatmap',
    activeDays: 'Active Days',
    less: 'Less',
    more: 'More',
    other: 'Other',
    unassigned: 'Unassigned',
    noData: 'No data in this range',
    pricingStandard: 'Standard',
    pricingPromo: 'Promo',
    ranges: {
      weeklyQuota: 'Weekly Quota',
      today: 'Today',
      '24h': '24h',
      yesterday: 'Yesterday',
      week: 'This Week',
      month: 'This Month',
      '30d': 'Last 30d',
      all: 'All Time'
    },
    groups: {
      commands: 'Cmd',
      reads: 'Read',
      edits: 'Edit',
      searches: 'Search',
      other: 'Tool'
    }
  }
};

export function resolveLang(raw = 'zh-CN') {
  if (raw === 'zh-TW' || raw === 'zh-HK') return 'zh-TW';
  if (String(raw).toLowerCase().startsWith('zh')) return 'zh-CN';
  return 'en';
}

export function t(lang, key) {
  const pack = DICT[resolveLang(lang)] || DICT['zh-CN'];
  if (key.includes('.')) {
    const [a, b] = key.split('.');
    return pack[a]?.[b] ?? DICT.en[a]?.[b] ?? key;
  }
  return pack[key] ?? DICT.en[key] ?? key;
}

export function formatTokens(value, unit = 'compact', lang = 'zh-CN') {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return '0';
  const abs = Math.abs(n);
  if (unit === 'zh') {
    const isTw = resolveLang(lang) === 'zh-TW';
    if (abs >= 1e8) return `${(n / 1e8).toFixed(abs >= 1e9 ? 1 : 2)}${isTw ? '億' : '亿'}`;
    if (abs >= 1e4) return `${(n / 1e4).toFixed(abs >= 1e6 ? 1 : 2)}${isTw ? '萬' : '万'}`;
    return Math.round(n).toLocaleString('en-US');
  }
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(abs >= 1e4 ? 1 : 1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

export function formatMoney(usdValue, currency = 'USD', fxRates = {}, currencyMeta = {}) {
  if (usdValue == null || !Number.isFinite(Number(usdValue))) return '—';
  const meta = currencyMeta[currency] || currencyMeta.USD || { symbol: '$', decimals: 2, fallback: 1 };
  const rate = currency === 'USD' ? 1 : (Number(fxRates?.[currency]) || meta.fallback || 1);
  const amt = Number(usdValue) * rate;
  const abs = Math.abs(amt);
  const sign = amt < 0 ? '-' : '';
  const sym = meta.symbol || '$';
  if (meta.decimals === 0) {
    if (abs === 0) return `${sym}0`;
    if (abs >= 1) return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
    return `${sign}${sym}${abs.toFixed(2)}`;
  }
  return `${sign}${sym}${abs.toFixed(abs > 0 && abs < 0.01 ? 4 : 2)}`;
}

export function formatDuration(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return `${min}m ${remSec}s`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hr}h ${remMin}m`;
}

export function formatCountdown(ms) {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatRelativeTime(ms, lang = 'zh-CN') {
  if (!Number.isFinite(ms)) return '';
  const diff = Math.max(0, Date.now() - ms);
  const isEn = resolveLang(lang) === 'en';
  if (diff < 60000) return isEn ? 'just now' : '刚刚';
  const min = Math.floor(diff / 60000);
  if (min < 60) return isEn ? `${min}m ago` : `${min}分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isEn ? `${hr}h ago` : `${hr}小时前`;
  const day = Math.floor(hr / 24);
  return isEn ? `${day}d ago` : `${day}天前`;
}

export function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
