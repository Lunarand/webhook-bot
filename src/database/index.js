const fs = require('fs');
const path = require('path');
const config = require('../config');

class Database {
  constructor() {
    this.dataDir = path.dirname(config.DB_PATH);
    this.webhooksPath = config.DB_PATH;
    this.statsPath = config.STATS_PATH;
    this._ensureDataDir();
    this._initData();
  }

  _ensureDataDir() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  _initData() {
    if (!fs.existsSync(this.webhooksPath)) {
      this._saveWebhooks({});
    }
    if (!fs.existsSync(this.statsPath)) {
      this._saveStats({ totalSent: 0, totalFailed: 0, activeWebhooks: 0 });
    }
  }

  _loadWebhooks() {
    try {
      const data = fs.readFileSync(this.webhooksPath, 'utf8');
      return JSON.parse(data);
    } catch (e) {
      return {};
    }
  }

  _saveWebhooks(data) {
    fs.writeFileSync(this.webhooksPath, JSON.stringify(data, null, 2));
  }

  _loadStats() {
    try {
      const data = fs.readFileSync(this.statsPath, 'utf8');
      return JSON.parse(data);
    } catch (e) {
      return { totalSent: 0, totalFailed: 0, activeWebhooks: 0 };
    }
  }

  _saveStats(data) {
    fs.writeFileSync(this.statsPath, JSON.stringify(data, null, 2));
  }

  getUserWebhooks(chatId) {
    const all = this._loadWebhooks();
    return all[chatId] || [];
  }

  addWebhook(chatId, webhookUrl, name = '') {
    const all = this._loadWebhooks();
    if (!all[chatId]) {
      all[chatId] = [];
    }
    if (all[chatId].length >= config.MAX_WEBHOOKS_PER_USER) {
      return { success: false, error: 'Max webhooks reached' };
    }
    const id = Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
    all[chatId].push({
      id,
      url: webhookUrl,
      name: name || this._maskUrl(webhookUrl),
      active: true,
      createdAt: Date.now()
    });
    this._saveWebhooks(all);
    this._updateActiveCount();
    return { success: true, id };
  }

  removeWebhook(chatId, webhookId) {
    const all = this._loadWebhooks();
    if (!all[chatId]) return false;
    const idx = all[chatId].findIndex(w => w.id === webhookId);
    if (idx === -1) return false;
    all[chatId].splice(idx, 1);
    this._saveWebhooks(all);
    this._updateActiveCount();
    return true;
  }

  toggleWebhook(chatId, webhookId) {
    const all = this._loadWebhooks();
    if (!all[chatId]) return null;
    const wh = all[chatId].find(w => w.id === webhookId);
    if (!wh) return null;
    wh.active = !wh.active;
    this._saveWebhooks(all);
    this._updateActiveCount();
    return wh.active;
  }

  getWebhook(chatId, webhookId) {
    const all = this._loadWebhooks();
    if (!all[chatId]) return null;
    return all[chatId].find(w => w.id === webhookId) || null;
  }

  getActiveWebhooks(chatId) {
    const all = this._loadWebhooks();
    return (all[chatId] || []).filter(w => w.active);
  }

  _maskUrl(url) {
    try {
      const u = new URL(url);
      return u.hostname + '/...';
    } catch (e) {
      return 'webhook';
    }
  }

  _updateActiveCount() {
    const all = this._loadWebhooks();
    let activeCount = 0;
    Object.values(all).forEach(userWebhooks => {
      activeCount += userWebhooks.filter(w => w.active).length;
    });
    const stats = this._loadStats();
    stats.activeWebhooks = activeCount;
    this._saveStats(stats);
  }

  incrementSent() {
    const stats = this._loadStats();
    stats.totalSent++;
    this._saveStats(stats);
  }

  incrementFailed() {
    const stats = this._loadStats();
    stats.totalFailed++;
    this._saveStats(stats);
  }

  getStats() {
    return this._loadStats();
  }

  resetAll(chatId) {
    const all = this._loadWebhooks();
    if (chatId) {
      delete all[chatId];
      this._saveWebhooks(all);
    } else {
      this._saveWebhooks({});
    }
    this._updateActiveCount();
  }

  exportData(chatId) {
    const all = this._loadWebhooks();
    return chatId ? JSON.stringify(all[chatId] || [], null, 2) : JSON.stringify(all, null, 2);
  }

  importData(chatId, jsonStr) {
    try {
      const imported = JSON.parse(jsonStr);
      const all = this._loadWebhooks();
      if (!all[chatId]) all[chatId] = [];
      imported.forEach(w => {
        if (w.url && w.id) {
          all[chatId].push({
            id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
            url: w.url,
            name: w.name || this._maskUrl(w.url),
            active: w.active !== false,
            createdAt: Date.now()
          });
        }
      });
      this._saveWebhooks(all);
      this._updateActiveCount();
      return { success: true, count: imported.length };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
}

module.exports = new Database();