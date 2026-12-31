import { CloudWatchClient, PutMetricDataCommand } from '@aws-sdk/client-cloudwatch';

const cw = new CloudWatchClient({ region: process.env.AWS_REGION || 'ap-south-1' });
const BASE_URL = (process.env.TARGET_BASE_URL || 'https://rollnight.duckdns.org').replace(/\/$/, '');

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, json };
  } finally {
    clearTimeout(timer);
  }
}

export async function handler() {
  const start = Date.now();
  let success = 0;
  let latencyMs = 0;
  let activeRooms = 0;
  let connectedSockets = 0;
  let status = 0;

  try {
    const health = await fetchJson(`${BASE_URL}/api/health`);
    latencyMs = Date.now() - start;
    status = health.status;
    if (health.ok && health.json?.ok === true && Number(health.json?.gamesCount) >= 8) {
      success = 1;
    }
    const metrics = await fetchJson(`${BASE_URL}/api/metrics`).catch(() => null);
    if (metrics?.ok && metrics.json?.ok === true) {
      activeRooms = Number(metrics.json.activeRooms ?? 0);
      connectedSockets = Number(metrics.json.connectedSockets ?? 0);
    }
  } catch (err) {
    latencyMs = Date.now() - start;
    console.error(JSON.stringify({ event: 'canary_error', error: String(err), latencyMs }));
  }

  const metricData = [
    { MetricName: 'CanarySuccess', Value: success, Unit: 'Count' },
    { MetricName: 'CanaryLatencyMs', Value: latencyMs, Unit: 'Milliseconds' },
    { MetricName: 'ActiveRooms', Value: activeRooms, Unit: 'Count' },
    { MetricName: 'ConnectedSockets', Value: connectedSockets, Unit: 'Count' },
  ];

  await cw.send(
    new PutMetricDataCommand({
      Namespace: 'MeepleTable',
      MetricData: metricData,
    }),
  );

  const summary = { event: 'canary_check', success, status, latencyMs, activeRooms, connectedSockets };
  console.log(JSON.stringify(summary));
  return { statusCode: success === 1 ? 200 : 503, body: JSON.stringify(summary) };
}
