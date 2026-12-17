export const metrics = {
  httpRequestsTotal: 0,
  httpErrorsTotal: 0,
  checkoutSuccessTotal: 0,
  checkoutConflictTotal: 0,
  webhookDeduplicatedTotal: 0,
  aiRequestsTotal: 0,
  aiFallbackTotal: 0,
  aiBlockedTotal: 0,
  aiTokensTotal: 0,
  aiEstimatedCostUsd: 0,
  aiLatencySumMs: 0,

  toPrometheus(): string {
    const avgAiLatency = this.aiRequestsTotal > 0 ? this.aiLatencySumMs / this.aiRequestsTotal : 0;
    return [
      `# HELP marketsphere_http_requests_total Total HTTP requests`,
      `# TYPE marketsphere_http_requests_total counter`,
      `marketsphere_http_requests_total ${this.httpRequestsTotal}`,
      `marketsphere_http_errors_total ${this.httpErrorsTotal}`,
      `marketsphere_checkout_success_total ${this.checkoutSuccessTotal}`,
      `marketsphere_checkout_conflict_total ${this.checkoutConflictTotal}`,
      `marketsphere_webhook_deduplicated_total ${this.webhookDeduplicatedTotal}`,
      `marketsphere_ai_requests_total ${this.aiRequestsTotal}`,
      `marketsphere_ai_fallback_total ${this.aiFallbackTotal}`,
      `marketsphere_ai_blocked_total ${this.aiBlockedTotal}`,
      `marketsphere_ai_tokens_total ${this.aiTokensTotal}`,
      `marketsphere_ai_estimated_cost_usd ${this.aiEstimatedCostUsd.toFixed(6)}`,
      `marketsphere_ai_latency_avg_ms ${avgAiLatency.toFixed(2)}`,
    ].join('\n');
  },
};
