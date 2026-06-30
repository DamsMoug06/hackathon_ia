/**
 * Client API Ollama TechCorp AI Chat
 * Gère la communication avec le serveur d'inférence Ollama.
 */
class OllamaClient {
  static SYSTEM_PROMPT = `Tu es un assistant financier spécialisé pour les analystes de TechCorp Industries.
Tu réponds toujours en français, de manière claire et professionnelle.
Tu fournis des informations précises sur la finance, les investissements, la budgétisation, le trading et l'économie.`;

  constructor(config = {}) {
    this.baseUrl = config.baseUrl || 'http://localhost:11434';
    this.model = config.model || 'phi3.5';
    this.temperature = config.temperature ?? 0.7;
  }

  updateConfig(config) {
    if (config.baseUrl !== undefined) this.baseUrl = config.baseUrl.replace(/\/$/, '');
    if (config.model !== undefined) this.model = config.model;
    if (config.temperature !== undefined) this.temperature = config.temperature;
  }

  get apiBase() {
    if (this.baseUrl.startsWith('/')) {
      return this.baseUrl;
    }
    return this.baseUrl;
  }

  async checkConnection() {
    try {
      const url = this._resolveUrl('/api/tags');
      const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return { connected: false, error: `HTTP ${response.status}` };

      const data = await response.json();
      const models = (data.models || []).map((m) => m.name);
      const hasModel = models.some(
        (name) => name === this.model || name.startsWith(`${this.model}:`)
      );

      return {
        connected: true,
        models,
        hasModel,
        model: this.model,
      };
    } catch (error) {
      return { connected: false, error: error.message };
    }
  }

  /**
   * Envoie un message et streame la réponse token par token.
   * @param {Array<{role: string, content: string}>} messages
   * @param {function(string): void} onToken - callback appelé à chaque token
   * @param {AbortSignal} [signal]
   */
  async chatStream(messages, onToken, signal) {
    const url = this._resolveUrl('/api/chat');
    const hasSystem = messages.some((m) => m.role === 'system');
    const fullMessages = hasSystem
      ? messages
      : [{ role: 'system', content: OllamaClient.SYSTEM_PROMPT }, ...messages];

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: fullMessages,
        stream: true,
        options: { temperature: this.temperature },
      }),
      signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Erreur Ollama (${response.status}): ${text || response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        try {
          const chunk = JSON.parse(trimmed);
          if (chunk.message?.content) {
            onToken(chunk.message.content);
          }
          if (chunk.error) {
            throw new Error(chunk.error);
          }
        } catch (e) {
          if (e.message && !e.message.includes('JSON')) throw e;
        }
      }
    }
  }

  _resolveUrl(path) {
    if (this.baseUrl.startsWith('/')) {
      return `${this.baseUrl}${path}`;
    }
    return `${this.baseUrl}${path}`;
  }
}

window.OllamaClient = OllamaClient;
