/**
 * Application principale TechCorp AI Chat
 */
(function () {
  const STORAGE_KEY = 'techcorp-chat-settings';
  const THEME_KEY = 'techcorp-theme';

  const elements = {
    messages: document.getElementById('messages'),
    welcome: document.getElementById('welcome'),
    chatForm: document.getElementById('chatForm'),
    userInput: document.getElementById('userInput'),
    btnSend: document.getElementById('btnSend'),
    btnNewChat: document.getElementById('btnNewChat'),
    btnSettings: document.getElementById('btnSettings'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    btnTestConnection: document.getElementById('btnTestConnection'),
    settingsModal: document.getElementById('settingsModal'),
    settingsForm: document.getElementById('settingsForm'),
    apiUrl: document.getElementById('apiUrl'),
    modelName: document.getElementById('modelName'),
    temperature: document.getElementById('temperature'),
    tempValue: document.getElementById('tempValue'),
    serverStatus: document.getElementById('serverStatus'),
    suggestions: document.getElementById('suggestions'),
    themeLight: document.getElementById('themeLight'),
    themeDark: document.getElementById('themeDark'),
  };

  let conversationHistory = [];
  let isGenerating = false;
  let abortController = null;

  const settings = loadSettings();
  const client = new OllamaClient(settings);

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return {
        baseUrl: saved?.baseUrl || '/api/ollama',
        model: saved?.model || 'phi3.5',
        temperature: saved?.temperature ?? 0.7,
      };
    } catch {
      return { baseUrl: '/api/ollama', model: 'phi3.5', temperature: 0.7 };
    }
  }

  function saveSettings() {
    const config = {
      baseUrl: elements.apiUrl.value.trim(),
      model: elements.modelName.value.trim(),
      temperature: parseFloat(elements.temperature.value),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    client.updateConfig(config);
    checkServerStatus();
  }

  function applySettingsToForm() {
    elements.apiUrl.value = settings.baseUrl;
    elements.modelName.value = settings.model;
    elements.temperature.value = settings.temperature;
    elements.tempValue.textContent = settings.temperature;
    updateRangeProgress();
  }

  function updateRangeProgress() {
    const el = elements.temperature;
    const min = parseFloat(el.min);
    const max = parseFloat(el.max);
    const val = parseFloat(el.value);
    const pct = ((val - min) / (max - min)) * 100;
    el.style.setProperty('--range-pct', `${pct}%`);
  }

  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function setTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    localStorage.setItem(THEME_KEY, theme);
    updateThemeButtons();
  }

  function updateThemeButtons() {
    const isDark = getTheme() === 'dark';
    elements.themeLight?.classList.toggle('active', !isDark);
    elements.themeDark?.classList.toggle('active', isDark);
  }

  async function checkServerStatus() {
    const statusEl = elements.serverStatus;
    statusEl.className = 'status checking';
    statusEl.querySelector('.status-text').textContent = 'Vérification...';

    const result = await client.checkConnection();

    if (result.connected) {
      statusEl.className = 'status connected';
      if (result.hasModel) {
        statusEl.querySelector('.status-text').textContent = `Connecté : ${result.model}`;
      } else {
        statusEl.querySelector('.status-text').textContent = `Connecté : modèle "${result.model}" absent`;
      }
    } else {
      statusEl.className = 'status disconnected';
      statusEl.querySelector('.status-text').textContent = 'Serveur inaccessible';
    }

    return result;
  }

  function hideWelcome() {
    if (elements.welcome) {
      elements.welcome.style.display = 'none';
    }
  }

  function createMessageElement(role, content = '') {
    const div = document.createElement('div');
    div.className = `message ${role}`;

    const label = document.createElement('div');
    label.className = 'message-label';
    label.textContent = role === 'user' ? 'Vous' : 'Assistant';

    const body = document.createElement('div');
    body.className = 'message-body';

    const contentEl = document.createElement('div');
    contentEl.className = 'message-content';
    contentEl.textContent = content;

    body.appendChild(contentEl);
    div.appendChild(label);
    div.appendChild(body);
    elements.messages.appendChild(div);
    scrollToBottom();

    return contentEl;
  }

  function scrollToBottom() {
    elements.messages.scrollTop = elements.messages.scrollHeight;
  }

  function setInputState(enabled) {
    elements.userInput.disabled = !enabled;
    elements.btnSend.disabled = !enabled || !elements.userInput.value.trim();
    isGenerating = !enabled;
  }

  function autoResizeTextarea() {
    const ta = elements.userInput;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 150) + 'px';
  }

  async function sendMessage(text) {
    if (!text.trim() || isGenerating) return;

    hideWelcome();
    createMessageElement('user', text.trim());
    conversationHistory.push({ role: 'user', content: text.trim() });

    elements.userInput.value = '';
    autoResizeTextarea();
    setInputState(false);

    const assistantContent = createMessageElement('assistant', '');
    assistantContent.classList.add('streaming');

    abortController = new AbortController();
    let fullResponse = '';

    try {
      await client.chatStream(
        conversationHistory,
        (token) => {
          fullResponse += token;
          assistantContent.textContent = fullResponse;
          scrollToBottom();
        },
        abortController.signal
      );

      assistantContent.classList.remove('streaming');

      if (fullResponse) {
        conversationHistory.push({ role: 'assistant', content: fullResponse });
      } else {
        assistantContent.textContent = 'Aucune réponse reçue du modèle.';
      }
    } catch (error) {
      assistantContent.classList.remove('streaming');

      if (error.name === 'AbortError') {
        assistantContent.textContent = fullResponse || 'Génération interrompue.';
        if (fullResponse) {
          conversationHistory.push({ role: 'assistant', content: fullResponse });
        }
      } else {
        const parent = assistantContent.closest('.message');
        if (parent) parent.classList.add('error');
        assistantContent.textContent = formatError(error);
      }
    } finally {
      abortController = null;
      setInputState(true);
      elements.userInput.focus();
    }
  }

  function formatError(error) {
    const msg = error.message || 'Erreur inconnue';

    if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
      return 'Impossible de joindre le serveur Ollama. Vérifiez qu\'il est démarré et que l\'URL est correcte dans les paramètres.';
    }
    if (msg.includes('404') || msg.includes('not found')) {
      return `Modèle introuvable. Lancez : ollama create phi3-financial -f ollama_server/Modelfile`;
    }
    return msg;
  }

  function resetChat() {
    if (isGenerating && abortController) {
      abortController.abort();
    }
    conversationHistory = [];
    elements.messages.innerHTML = '';
    elements.messages.appendChild(elements.welcome);
    elements.welcome.style.display = '';
    elements.userInput.value = '';
    autoResizeTextarea();
    setInputState(true);
  }

  // Event listeners
  elements.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(elements.userInput.value);
  });

  elements.userInput.addEventListener('input', () => {
    autoResizeTextarea();
    elements.btnSend.disabled = isGenerating || !elements.userInput.value.trim();
  });

  elements.userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && elements.userInput.value.trim()) {
        sendMessage(elements.userInput.value);
      }
    }
  });

  elements.btnNewChat.addEventListener('click', resetChat);

  elements.themeLight?.addEventListener('click', () => setTheme('light'));
  elements.themeDark?.addEventListener('click', () => setTheme('dark'));

  elements.btnSettings.addEventListener('click', () => {
    applySettingsToForm();
    updateThemeButtons();
    elements.settingsModal.showModal();
  });

  elements.btnCloseSettings.addEventListener('click', () => {
    elements.settingsModal.close();
  });

  elements.settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings();
    elements.settingsModal.close();
  });

  elements.temperature.addEventListener('input', () => {
    elements.tempValue.textContent = elements.temperature.value;
    updateRangeProgress();
  });

  elements.btnTestConnection.addEventListener('click', async () => {
    client.updateConfig({
      baseUrl: elements.apiUrl.value.trim(),
      model: elements.modelName.value.trim(),
      temperature: parseFloat(elements.temperature.value),
    });
    const result = await checkServerStatus();
    const msg = result.connected
      ? (result.hasModel ? 'Connexion OK, modèle trouvé !' : `Connecté mais modèle "${result.model}" absent. Modèles : ${result.models.join(', ')}`)
      : `Échec : ${result.error}`;
    alert(msg);
  });

  elements.suggestions.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-prompt]');
    if (li) {
      elements.userInput.value = li.dataset.prompt;
      autoResizeTextarea();
      elements.btnSend.disabled = false;
      elements.userInput.focus();
    }
  });

  // Init
  applySettingsToForm();
  updateThemeButtons();
  updateRangeProgress();
  checkServerStatus();
  setInterval(checkServerStatus, 30000);
})();
