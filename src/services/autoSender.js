const webhookService = require('./webhook');
const database = require('../database');

class AutoSender {
  constructor() {
    this.running = false;
    this.message = '';
    this.customName = '';
    this.customAvatar = '';
    this.selectedWebhooks = [];
    this.delayMs = 1000;
    this.intervalId = null;
    this.totalSent = 0;
    this.totalFailed = 0;
    this.callback = null;
  }

  setCallback(cb) {
    this.callback = cb;
  }

  start(chatId, webhooks, message, delayMs = 1000, customName = '', customAvatar = '') {
    if (this.running) return { success: false, error: 'Already running' };

    const activeWebhooks = webhooks.filter(w => w.active);
    if (activeWebhooks.length === 0) {
      return { success: false, error: 'No active webhooks' };
    }

    this.running = true;
    this.message = message;
    this.customName = customName || 'Webhook Sender Bot';
    this.customAvatar = customAvatar || 'https://i.imgur.com/AfFp7pu.png';
    this.selectedWebhooks = activeWebhooks;
    this.delayMs = Math.max(5, Math.min(1000, delayMs));
    this.totalSent = 0;
    this.totalFailed = 0;

    this.intervalId = setInterval(async () => {
      await this._sendRound();
    }, this.delayMs);

    this._updateStatus();
    return { success: true, webhooks: activeWebhooks.length, delay: this.delayMs };
  }

  async _sendRound() {
    if (!this.running) return;

    const urls = this.selectedWebhooks.map(w => w.url);

    for (let i = 0; i < urls.length; i++) {
      const result = await webhookService.sendToWebhook(urls[i], this.message, this.customName, this.customAvatar);
      if (result.success) {
        this.totalSent++;
      } else {
        this.totalFailed++;
      }
      this._updateStatus();
      await this._delay(10);
    }
  }

  stop() {
    if (!this.running) return { success: false };
    this.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this._updateStatus();
    return { success: true, totalSent: this.totalSent, totalFailed: this.totalFailed };
  }

  setDelay(delayMs) {
    if (this.running) {
this.delayMs = Math.max(5, Math.min(1000, delayMs));
      clearInterval(this.intervalId);
      this.intervalId = setInterval(async () => {
        await this._sendRound();
      }, this.delayMs);
      return { success: true, delay: this.delayMs };
    }
    return { success: false, error: 'Auto sender not running' };
  }

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _updateStatus() {
    if (this.callback) {
      this.callback(this.getStatus());
    }
  }

  getStatus() {
    return {
      running: this.running,
      message: this.message,
      webhooks: this.selectedWebhooks.length,
      delay: this.delayMs,
      totalSent: this.totalSent,
      totalFailed: this.totalFailed
    };
  }

  getFormattedStatus() {
    const s = this.getStatus();
    let text = '⚡ Auto Sender Status:\n\n';
    text += s.running ? '🟢 Running' : '🔴 Stopped\n';
    if (s.running) {
      text += `\n📝 Message: ${s.message.substring(0, 30)}${s.message.length > 30 ? '...' : ''}\n`;
      text += `🔗 Webhooks: ${s.webhooks}\n`;
      text += `⏱️ Delay: ${s.delay}ms\n`;
      text += `📤 Sent: ${s.totalSent}\n`;
      text += `❌ Failed: ${s.totalFailed}`;
    }
    return text;
  }

  isRunning() {
    return this.running;
  }

  getDelay() {
    return this.delayMs;
  }
}

module.exports = new AutoSender();