const axios = require('axios');
const config = require('../config');
const database = require('../database');

class WebhookService {
  constructor() {
    this.sending = false;
    this.pendingCount = 0;
    this.successCount = 0;
    this.failedCount = 0;
    this.lastMessage = '';
    this.callback = null;
  }

  setCallback(cb) {
    this.callback = cb;
  }

  async sendToWebhook(url, message, username = 'Webhook Sender Bot', avatarUrl = 'https://i.imgur.com/AfFp7pu.png') {
    try {
      await axios.post(url, {
        content: message,
        username: username,
        avatar_url: avatarUrl
      }, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000
      });
      database.incrementSent();
      return { success: true };
    } catch (error) {
      database.incrementFailed();
      return { success: false, error: error.message };
    }
  }

  async sendToMultiple(urls, message) {
    this.sending = true;
    this.pendingCount = urls.length;
    this.successCount = 0;
    this.failedCount = 0;
    this._updateStatus();

    const results = [];
    for (const url of urls) {
      const result = await this.sendToWebhook(url, message);
      results.push(result);
      if (result.success) {
        this.successCount++;
      } else {
        this.failedCount++;
      }
      this.pendingCount--;
      this._updateStatus();
      await this._delay(config.REQUEST_DELAY);
    }

    this.sending = false;
    this._updateStatus();
    return results;
  }

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _updateStatus() {
    if (this.callback) {
      const status = this.getStatus();
      this.callback(status);
    }
  }

  getStatus() {
    return {
      sending: this.sending,
      pending: this.pendingCount,
      success: this.successCount,
      failed: this.failedCount,
      message: this.lastMessage
    };
  }

  getFormattedStatus() {
    const s = this.getStatus();
    let text = '📤 Sending Status:\n\n';
    text += `✅ Success: ${s.success}\n`;
    text += `❌ Failed: ${s.failed}\n`;
    text += `⏳ Pending: ${s.pending}\n`;
    text += s.sending ? '\n🔄 Sending in progress...' : '\n✅ Idle';
    return text;
  }
}

module.exports = new WebhookService();