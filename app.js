(() => {
  const STORAGE_KEY = "miras_families_v1";
  const DISCOVERED_KEY = "miras_discovered_cards_v1";
  const THEME_KEY = "miras_theme_v1";

  // ==================== STATE ====================
  let families = loadFamilies();
  let currentUser = null; // { fullName, familyCode, birthYear }
  let selectedMemberId = null;

  // Ses Kaydı State
  let mediaRecorder = null;
  let audioChunks = [];
  let recordedAudioDataUrl = null;
  let recordTimerInterval = null;
  let recordSeconds = 0;

  // Bayrak Oyunu State
  const QUIZ_TOTAL_QUESTIONS = 10;
  let gameCards = [];
  let flippedCards = [];
  let matchedPairs = 0;
  let totalPairs = 8;
  let moves = 0;
  let score = 0;
  let gameSeconds = 0;
  let gameTimerInterval = null;
  let isBoardLocked = false;
  let quizQuestions = [];
  let quizIndex = 0;
  let quizCorrect = 0;
  let quizAnswered = false;

  // Kültür Kartları State
  let activeCategory = "Tümü";
  let searchQuery = "";
  let discoveredCards = new Set(JSON.parse(localStorage.getItem(DISCOVERED_KEY) || "[]"));
  let selectedTurkishVoice = null;
  let availableTurkishVoices = [];

  // Podcast State
  let uploadedPodcasts = [];
  let activePodcastFilter = "Tümü";
  let podcastSearchQuery = "";

  // ==================== INIT ====================
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initFontScale();
    initSidebar();
    initTurkishVoices();
    initNavigation();
    initFamilyModule();
    initFlagGame();
    initCultureCards();
    initPodcastsModule();
    initFlashcardsModule();
    initSayingsModule();
    initQuotesModule();
    initDailyNotification();
    renderDailySpotlight();
    updateHomeStats();
  });

  function initSidebar() {
    const toggleBtn = document.getElementById("btn-sidebar-toggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        if (window.innerWidth <= 820) {
          document.body.classList.toggle("sidebar-open");
        } else {
          document.body.classList.toggle("sidebar-collapsed");
        }
      });
    }
    document.querySelectorAll(".sidebar-nav .nav-btn, .sidebar-header .brand").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (window.innerWidth <= 820) {
          document.body.classList.remove("sidebar-open");
        }
      });
    });
  }

  function initFontScale() {
    const FONT_KEY = "kulturk_font_scale_v1";
    let scale = parseFloat(localStorage.getItem(FONT_KEY) || "1");
    const applyScale = () => {
      document.documentElement.style.fontSize = `${Math.round(scale * 16)}px`;
    };
    applyScale();

    const incBtn = document.getElementById("btn-font-inc");
    const decBtn = document.getElementById("btn-font-dec");
    if (incBtn) {
      incBtn.addEventListener("click", () => {
        scale = Math.min(1.35, +(scale + 0.08).toFixed(2));
        localStorage.setItem(FONT_KEY, String(scale));
        applyScale();
      });
    }
    if (decBtn) {
      decBtn.addEventListener("click", () => {
        scale = Math.max(0.85, +(scale - 0.08).toFixed(2));
        localStorage.setItem(FONT_KEY, String(scale));
        applyScale();
      });
    }
  }

  function renderDailySpotlight() {
    const quoteEl = document.getElementById("spotlight-quote");
    const sourceEl = document.getElementById("spotlight-source");
    if (!quoteEl || !sourceEl) return;

    const quotes = typeof OLD_TURKISH_QUOTES !== "undefined" ? OLD_TURKISH_QUOTES : [];
    const sayings = typeof PROVERBS_AND_SAYINGS !== "undefined" ? PROVERBS_AND_SAYINGS : [];
    const pool = [
      ...quotes.map((q) => ({ text: q.meaning, source: `${q.source} (${q.era})` })),
      ...sayings.map((s) => ({ text: s.text, source: `${s.type} — ${s.meaning}` })),
    ];
    if (!pool.length) return;

    const dayIndex = Math.floor(Date.now() / 86400000) % pool.length;
    const item = pool[dayIndex];
    quoteEl.textContent = `“${item.text}”`;
    sourceEl.textContent = item.source;
  }

  function initTheme() {
    const btn = document.getElementById("btn-theme-toggle");
    const savedTheme = localStorage.getItem(THEME_KEY) || "light";
    applyTheme(savedTheme, btn);

    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next, btn);
      localStorage.setItem(THEME_KEY, next);
    });
  }

  function applyTheme(theme, btn) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      if (btn) btn.textContent = "☀️";
    } else {
      document.documentElement.removeAttribute("data-theme");
      if (btn) btn.textContent = "🌙";
    }
  }

  function loadFamilies() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return structuredClone(DEFAULT_FAMILIES);
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_FAMILIES));
    return structuredClone(DEFAULT_FAMILIES);
  }

  function getCloudBaseUrl() {
    if (typeof FIREBASE_DB_URL === "string" && FIREBASE_DB_URL.trim().startsWith("http")) {
      return FIREBASE_DB_URL.trim().replace(/\/+$/, "");
    }
    return "";
  }

  async function fetchFamilyFromCloud(familyCode) {
    const base = getCloudBaseUrl();
    if (!base) return null;
    try {
      const res = await fetch(`${base}/families/${encodeURIComponent(familyCode)}.json`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function syncFamilyToCloud(familyCode) {
    const base = getCloudBaseUrl();
    if (!base || !families[familyCode]) return;
    try {
      await fetch(`${base}/families/${encodeURIComponent(familyCode)}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(families[familyCode]),
      });
    } catch {
      // Çevrimdışı durumda localStorage ile devam eder
    }
  }

  function saveFamilies(changedCode = null) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(families));
    if (changedCode) {
      syncFamilyToCloud(changedCode);
    } else if (currentUser && currentUser.familyCode) {
      syncFamilyToCloud(currentUser.familyCode);
    }
    updateHomeStats();
  }

  function updateHomeStats() {
    let totalStories = 0;
    let totalMembers = 0;
    Object.values(families).forEach((fam) => {
      totalStories += fam.stories.length;
      totalMembers += fam.members.length;
    });
    const storiesEl = document.getElementById("stat-stories");
    const membersEl = document.getElementById("stat-members");
    const flagsEl = document.getElementById("stat-flags");
    const cardsEl = document.getElementById("stat-cards");
    const podcastsEl = document.getElementById("stat-podcasts");
    if (storiesEl) storiesEl.textContent = totalStories;
    if (membersEl) membersEl.textContent = totalMembers;
    if (flagsEl) flagsEl.textContent = TURKISH_FLAGS.length;
    if (cardsEl) cardsEl.textContent = CULTURE_WORKS.length;
    if (podcastsEl) podcastsEl.textContent = DEFAULT_PODCASTS.length + uploadedPodcasts.length;
  }

  // ==================== NAVIGATION ====================
  function initNavigation() {
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-tab");
        switchTab(target);
      });
    });
  }

  function switchTab(tabId) {
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabId}`);
    });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== MODÜL 1: ATA SESLERİ & AİLE AĞACI ====================
  function initFamilyModule() {
    // Alt sekmeler (Ağaç vs Kayıt)
    document.querySelectorAll("[data-family-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sub = btn.getAttribute("data-family-sub");
        document.querySelectorAll("[data-family-sub]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("family-sub-tree").classList.toggle("active", sub === "tree");
        document.getElementById("family-sub-record").classList.toggle("active", sub === "record");
      });
    });

    // Kimlik formu ile giriş
    document.getElementById("identity-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const fullName = document.getElementById("user-fullname").value.trim();
      const familyCode = document.getElementById("user-family-code").value.trim().toUpperCase();
      const birthYear = parseInt(document.getElementById("user-birthyear").value, 10);
      if (!fullName || !familyCode) return;
      loginToFamily(fullName, familyCode, birthYear);
    });

    // Çıkış
    document.getElementById("btn-logout-family").addEventListener("click", () => {
      currentUser = null;
      selectedMemberId = null;
      document.getElementById("identity-gate").classList.remove("hidden");
      document.getElementById("family-tree-workspace").classList.add("hidden");
    });

    // Yeni üye ekleme formunu aç/kapat
    const addForm = document.getElementById("add-member-form");
    document.getElementById("btn-add-member-toggle").addEventListener("click", () => {
      addForm.classList.toggle("hidden");
    });
    document.getElementById("btn-cancel-member").addEventListener("click", () => {
      addForm.classList.add("hidden");
    });

    addForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!currentUser) return;
      const fam = families[currentUser.familyCode];
      const newMember = {
        id: "m-" + Date.now(),
        name: document.getElementById("new-member-name").value.trim(),
        role: document.getElementById("new-member-role").value,
        birthYear: parseInt(document.getElementById("new-member-year").value, 10),
        city: document.getElementById("new-member-city").value.trim(),
      };
      fam.members.push(newMember);
      saveFamilies();
      addForm.reset();
      addForm.classList.add("hidden");
      renderFamilyTree();
      populateAuthorSelect();
    });

    // Ses kayıt kontrolleri
    initVoiceRecorder();
    populateAuthorSelect();
  }

  async function loginToFamily(fullName, familyCode, birthYear) {
    const cloudData = await fetchFamilyFromCloud(familyCode);
    if (cloudData && Array.isArray(cloudData.members)) {
      families[familyCode] = {
        familyName: cloudData.familyName || `${familyCode} Aile Ağacı`,
        members: cloudData.members || [],
        stories: cloudData.stories || [],
      };
    }

    if (!families[familyCode]) {
      families[familyCode] = {
        familyName: `${familyCode} Aile Ağacı`,
        members: [
          {
            id: "m-" + Date.now(),
            name: fullName,
            role: "Genç Kuşak (Ben / Kardeş / Kuzen)",
            birthYear: birthYear || 2000,
            city: "Türkiye",
          },
        ],
        stories: [],
      };
      saveFamilies(familyCode);
    } else {
      // Kullanıcı ailede yoksa otomatik ekle
      const exists = families[familyCode].members.some(
        (m) => m.name.toLowerCase() === fullName.toLowerCase()
      );
      if (!exists) {
        families[familyCode].members.push({
          id: "m-" + Date.now(),
          name: fullName,
          role: birthYear <= 1960 ? "Büyükler (Dede / Nine)" : birthYear <= 1985 ? "Ebeveynler (Anne / Baba / Amca / Teyze)" : "Genç Kuşak (Ben / Kardeş / Kuzen)",
          birthYear: birthYear || 2000,
          city: "Türkiye",
        });
        saveFamilies(familyCode);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(families));
      }
    }

    currentUser = { fullName, familyCode, birthYear };
    document.getElementById("identity-gate").classList.add("hidden");
    document.getElementById("family-tree-workspace").classList.remove("hidden");
    document.getElementById("welcome-member-name").textContent = `Hoş geldin, ${fullName}`;
    document.getElementById("welcome-family-meta").textContent = `Aile Kodu: ${familyCode} • ${families[familyCode].familyName}`;
    document.getElementById("story-family-code").value = familyCode;

    populateAuthorSelect();
    renderFamilyTree();
  }

  function renderFamilyTree() {
    if (!currentUser) return;
    const fam = families[currentUser.familyCode];
    const container = document.getElementById("family-tree-nodes");
    container.innerHTML = "";

    const generations = [
      "Büyükler (Dede / Nine)",
      "Ebeveynler (Anne / Baba / Amca / Teyze)",
      "Genç Kuşak (Ben / Kardeş / Kuzen)",
    ];

    generations.forEach((gen) => {
      const members = fam.members.filter((m) => m.role === gen);
      if (members.length === 0) return;

      const groupDiv = document.createElement("div");
      groupDiv.className = "generation-group";
      groupDiv.innerHTML = `<div class="generation-title">${gen}</div>`;

      const nodesGrid = document.createElement("div");
      nodesGrid.className = "member-nodes";

      members.forEach((member) => {
        const storyCount = fam.stories.filter((s) => s.memberId === member.id).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `member-node ${storyCount > 0 ? "has-stories" : ""} ${
          selectedMemberId === member.id ? "selected" : ""
        }`;
        btn.innerHTML = `
          <strong>${escapeHtml(member.name)}</strong>
          <small>${member.birthYear} • ${escapeHtml(member.city)}</small>
          <span class="story-count-pill">🎙️ ${storyCount} Hikaye</span>
        `;
        btn.addEventListener("click", () => {
          selectedMemberId = member.id;
          renderFamilyTree();
          renderMemberStories(member);
        });
        nodesGrid.appendChild(btn);
      });

      groupDiv.appendChild(nodesGrid);
      container.appendChild(groupDiv);
    });
  }

  function renderMemberStories(member) {
    const fam = families[currentUser.familyCode];
    const stories = fam.stories.filter((s) => s.memberId === member.id);
    const panel = document.getElementById("selected-member-stories");

    if (stories.length === 0) {
      panel.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">🎙️</span>
          <h4>${escapeHtml(member.name)} henüz sesli hikaye eklememiş</h4>
          <p>"Sesli Hikaye Kaydet" sekmesinden bu aile bireyi için ilk sesli anıyı kaydedebilirsiniz.</p>
        </div>
      `;
      return;
    }

    panel.innerHTML = `
      <div style="margin-bottom: 1rem;">
        <span class="badge badge-gold">${escapeHtml(member.role)}</span>
        <h3 style="margin-top:0.4rem;">${escapeHtml(member.name)} — Anıları</h3>
      </div>
    `;

    stories.forEach((story) => {
      const item = document.createElement("div");
      item.className = "story-item";

      let audioHtml = "";
      if (story.audioDataUrl) {
        audioHtml = `<audio controls src="${story.audioDataUrl}"></audio>`;
      } else if (story.isDemoAudio) {
        audioHtml = `
          <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm btn-tts-story">🔊 Sesli Anlatımı Dinle</button>
            <small style="color:var(--ink-muted);">Örnek aile seslendirmesi</small>
          </div>
        `;
      }

      item.innerHTML = `
        <div class="story-item-header">
          <h4>${escapeHtml(story.title)}</h4>
          <span class="badge badge-turquoise">${escapeHtml(story.category)}</span>
        </div>
        <small style="color:var(--ink-muted);">Tarih: ${escapeHtml(story.createdAt)}</small>
        <p>${escapeHtml(story.summary || story.demoText || "")}</p>
        ${audioHtml}
      `;

      const ttsBtn = item.querySelector(".btn-tts-story");
      if (ttsBtn) {
        const isGrandpa = member.name.toLowerCase().includes("dede") || member.name.toLowerCase().includes("hasan");
        const genderHint = isGrandpa ? "male" : "female";
        ttsBtn.addEventListener("click", () => speakTurkish(story.demoText || story.title, genderHint));
      }

      panel.appendChild(item);
    });
  }

  function populateAuthorSelect() {
    const select = document.getElementById("story-author-select");
    const code = currentUser ? currentUser.familyCode : null;
    const fam = (code && families[code]) || Object.values(families)[0];
    select.innerHTML = "";
    if (!fam || !fam.members.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Aşağıya yeni isim yazın";
      select.appendChild(opt);
      return;
    }
    fam.members.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = `${m.name} (${m.birthYear})`;
      select.appendChild(opt);
    });
  }

  function initVoiceRecorder() {
    const startBtn = document.getElementById("btn-start-record");
    const stopBtn = document.getElementById("btn-stop-record");
    const statusBadge = document.getElementById("recorder-status-badge");
    const timerEl = document.getElementById("recorder-timer");
    const previewBox = document.getElementById("recorded-preview-box");
    const audioPreview = document.getElementById("recorded-audio-preview");

    startBtn.addEventListener("click", async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
          const blob = new Blob(audioChunks, { type: "audio/webm" });
          const reader = new FileReader();
          reader.onloadend = () => {
            recordedAudioDataUrl = reader.result;
            audioPreview.src = recordedAudioDataUrl;
            previewBox.classList.remove("hidden");
          };
          reader.readAsDataURL(blob);
          stream.getTracks().forEach((t) => t.stop());
        };

        mediaRecorder.start();
        recordSeconds = 0;
        timerEl.textContent = "00:00";
        statusBadge.textContent = "🔴 Kaydediliyor... Konuşabilirsiniz";
        statusBadge.classList.add("recording");
        startBtn.classList.add("hidden");
        stopBtn.classList.remove("hidden");

        recordTimerInterval = setInterval(() => {
          recordSeconds++;
          timerEl.textContent = formatTime(recordSeconds);
        }, 1000);
      } catch {
        alert("Mikrofona erişilemedi. Tarayıcı izni verin veya 'Mikrofonsuz Demo Ses Oluştur' butonunu kullanın.");
      }
    });

    stopBtn.addEventListener("click", () => {
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
      }
      clearInterval(recordTimerInterval);
      statusBadge.textContent = "✅ Kayıt Tamamlandı";
      statusBadge.classList.remove("recording");
      stopBtn.classList.add("hidden");
      startBtn.classList.remove("hidden");
    });

    // Mikrofonsuz demo ses oluşturucu (WAV)
    document.getElementById("btn-use-demo-audio").addEventListener("click", () => {
      recordedAudioDataUrl = createDemoWavDataUrl();
      audioPreview.src = recordedAudioDataUrl;
      previewBox.classList.remove("hidden");
      statusBadge.textContent = "🎵 Demo Ses Hazır";
    });

    // Hikayeyi kaydetme formu
    document.getElementById("save-story-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!recordedAudioDataUrl) {
        alert("Lütfen önce sesinizi kaydedin veya 'Mikrofonsuz Demo Ses Oluştur' butonuna basın.");
        return;
      }

      const famCode = document.getElementById("story-family-code").value.trim().toUpperCase() || "YILMAZ-KUTAHYA";
      if (!families[famCode]) {
        families[famCode] = { familyName: `${famCode} Aile Ağacı`, members: [], stories: [] };
      }
      const fam = families[famCode];

      const customAuthor = document.getElementById("story-custom-author").value.trim();
      let memberId = document.getElementById("story-author-select").value;

      if (customAuthor) {
        const newMember = {
          id: "m-" + Date.now(),
          name: customAuthor,
          role: "Büyükler (Dede / Nine)",
          birthYear: 1950,
          city: "Anadolu",
        };
        fam.members.push(newMember);
        memberId = newMember.id;
      }

      const newStory = {
        id: "s-" + Date.now(),
        memberId,
        title: document.getElementById("story-title").value.trim(),
        category: document.getElementById("story-category").value,
        summary: document.getElementById("story-summary").value.trim(),
        createdAt: new Date().toLocaleDateString("tr-TR"),
        audioDataUrl: recordedAudioDataUrl,
      };

      fam.stories.unshift(newStory);
      saveFamilies(famCode);

      // Sıfırla ve bilgilendir
      recordedAudioDataUrl = null;
      previewBox.classList.add("hidden");
      document.getElementById("save-story-form").reset();
      document.getElementById("story-family-code").value = famCode;
      populateAuthorSelect();
      if (currentUser && currentUser.familyCode === famCode) {
        renderFamilyTree();
      }
      alert("Harika! Sesli hikayeniz aile ağacına başarıyla kaydedildi.");
    });
  }

  // ==================== MODÜL 2: TÜRK BAYRAKLARI EŞLEŞTİRME ====================
  function initFlagGame() {
    document.getElementById("btn-restart-game").addEventListener("click", startFlagGame);
    document.getElementById("flag-game-mode").addEventListener("change", startFlagGame);
    document.getElementById("flag-difficulty").addEventListener("change", startFlagGame);
    startFlagGame();
  }

  function startFlagGame() {
    clearInterval(gameTimerInterval);
    const mode = document.getElementById("flag-game-mode").value;
    const isQuiz = mode === "quiz-find-flag" || mode === "quiz-find-name";
    const difficultyEl = document.getElementById("flag-difficulty");
    const boardEl = document.getElementById("flag-board");
    const quizEl = document.getElementById("flag-quiz-area");

    difficultyEl.classList.toggle("hidden", isQuiz);
    boardEl.classList.toggle("hidden", isQuiz);
    quizEl.classList.toggle("hidden", !isQuiz);

    document.getElementById("flag-fact-banner").classList.add("hidden");
    gameSeconds = 0;
    document.getElementById("game-timer").textContent = formatTime(gameSeconds);

    if (isQuiz) {
      startFlagQuiz(mode);
      return;
    }

    document.getElementById("hud-label-moves").textContent = "Hamle";
    document.getElementById("hud-label-matches").textContent = "Eşleşen";

    totalPairs = parseInt(difficultyEl.value, 10);
    matchedPairs = 0;
    moves = 0;
    score = 0;
    flippedCards = [];
    isBoardLocked = false;

    updateGameHud();

    const selectedFlags = shuffle([...TURKISH_FLAGS]).slice(0, totalPairs);
    gameCards = [];

    selectedFlags.forEach((flag) => {
      if (mode === "memory") {
        // 1. Kart: Sadece Bayrak, 2. Kart: Devlet Adı & Dönem
        gameCards.push({ pairId: flag.id, type: "flag", flag });
        gameCards.push({ pairId: flag.id, type: "name", flag });
      } else {
        // İkili klasik eşleştirme
        gameCards.push({ pairId: flag.id, type: "both", flag });
        gameCards.push({ pairId: flag.id, type: "both", flag });
      }
    });

    gameCards = shuffle(gameCards);
    renderFlagBoard();

    gameTimerInterval = setInterval(() => {
      gameSeconds++;
      document.getElementById("game-timer").textContent = formatTime(gameSeconds);
    }, 1000);
  }

  function startFlagQuiz(mode) {
    const total = Math.min(QUIZ_TOTAL_QUESTIONS, TURKISH_FLAGS.length);
    quizQuestions = shuffle([...TURKISH_FLAGS]).slice(0, total);
    quizIndex = 0;
    quizCorrect = 0;
    quizAnswered = false;
    score = 0;

    document.getElementById("hud-label-moves").textContent = "Soru";
    document.getElementById("hud-label-matches").textContent = "Doğru";

    renderQuizQuestion(mode);

    gameTimerInterval = setInterval(() => {
      gameSeconds++;
      document.getElementById("game-timer").textContent = formatTime(gameSeconds);
    }, 1000);
  }

  function updateQuizHud() {
    document.getElementById("game-moves").textContent = `${quizIndex + 1} / ${quizQuestions.length}`;
    document.getElementById("game-matches").textContent = `${quizCorrect}`;
    document.getElementById("game-score").textContent = score;
  }

  function renderQuizQuestion(mode) {
    quizAnswered = false;
    document.getElementById("flag-fact-banner").classList.add("hidden");
    updateQuizHud();

    const target = quizQuestions[quizIndex];
    const distractors = shuffle(TURKISH_FLAGS.filter((f) => f.id !== target.id)).slice(0, 3);
    const options = shuffle([target, ...distractors]);
    const quizArea = document.getElementById("flag-quiz-area");

    const promptHtml =
      mode === "quiz-find-flag"
        ? `
          <span class="quiz-prompt-label">Aşağıdaki devletin bayrağını seçin:</span>
          <h3 class="quiz-question-title">${escapeHtml(target.name)}</h3>
          <span class="badge">${escapeHtml(target.era)}</span>
        `
        : `
          <span class="quiz-prompt-label">Bu bayrak hangi Türk devletine aittir?</span>
          <div class="quiz-question-flag">${target.svg}</div>
        `;

    const optionsHtml = options
      .map((opt) => {
        if (mode === "quiz-find-flag") {
          return `
            <button type="button" class="quiz-option-card quiz-option-flag" data-flag-id="${escapeHtml(opt.id)}">
              <div class="quiz-flag-svg">${opt.svg}</div>
            </button>
          `;
        }
        return `
          <button type="button" class="quiz-option-card quiz-option-name" data-flag-id="${escapeHtml(opt.id)}">
            <span class="quiz-option-title">${escapeHtml(opt.name)}</span>
            <span class="quiz-option-era">${escapeHtml(opt.era)}</span>
          </button>
        `;
      })
      .join("");

    const nextLabel = quizIndex + 1 < quizQuestions.length ? "Sonraki Soru →" : "Sonucu Gör →";

    quizArea.innerHTML = `
      <div class="quiz-question-card">
        <div class="quiz-progress-meta">Soru ${quizIndex + 1} / ${quizQuestions.length}</div>
        ${promptHtml}
      </div>
      <div class="quiz-options-grid ${mode === "quiz-find-flag" ? "quiz-options-flags" : "quiz-options-names"}">
        ${optionsHtml}
      </div>
      <div id="quiz-feedback-bar" class="quiz-feedback-bar hidden">
        <span id="quiz-feedback-text" class="quiz-feedback-text"></span>
        <button type="button" class="btn btn-primary btn-sm" id="btn-next-question">${nextLabel}</button>
      </div>
    `;

    quizArea.querySelectorAll(".quiz-option-card").forEach((btn) => {
      btn.addEventListener("click", () => onQuizOptionClick(btn.getAttribute("data-flag-id"), target, mode));
    });

    document.getElementById("btn-next-question").addEventListener("click", () => {
      if (quizIndex + 1 < quizQuestions.length) {
        quizIndex++;
        renderQuizQuestion(mode);
      } else {
        renderQuizSummary(mode);
      }
    });
  }

  function onQuizOptionClick(selectedId, target, mode) {
    if (quizAnswered) return;
    quizAnswered = true;

    const isCorrect = selectedId === target.id;
    const quizArea = document.getElementById("flag-quiz-area");

    quizArea.querySelectorAll(".quiz-option-card").forEach((btn) => {
      const id = btn.getAttribute("data-flag-id");
      btn.disabled = true;
      if (id === target.id) {
        btn.classList.add("correct");
      } else if (id === selectedId && !isCorrect) {
        btn.classList.add("wrong");
      }
    });

    if (isCorrect) {
      quizCorrect++;
      score += 100;
    } else {
      score = Math.max(0, score - 15);
    }

    updateQuizHud();
    showFlagFact(target);

    const feedbackBar = document.getElementById("quiz-feedback-bar");
    const feedbackText = document.getElementById("quiz-feedback-text");
    feedbackText.textContent = isCorrect
      ? "✅ Doğru! +100 puan"
      : `❌ Yanlış! Doğru cevap: ${target.name}`;
    feedbackText.classList.toggle("is-correct", isCorrect);
    feedbackText.classList.toggle("is-wrong", !isCorrect);
    feedbackBar.classList.remove("hidden");
  }

  function renderQuizSummary(mode) {
    clearInterval(gameTimerInterval);
    document.getElementById("flag-fact-banner").classList.add("hidden");

    const total = quizQuestions.length;
    const accuracy = total > 0 ? Math.round((quizCorrect / total) * 100) : 0;
    const otherMode = mode === "quiz-find-flag" ? "quiz-find-name" : "quiz-find-flag";
    const otherModeLabel =
      otherMode === "quiz-find-flag" ? "İsme Göre Bayrak Bul" : "Bayrağa Göre Devlet Bul";

    const quizArea = document.getElementById("flag-quiz-area");
    quizArea.innerHTML = `
      <div class="quiz-summary-card">
        <div class="quiz-summary-emblem">🏆</div>
        <h3>Tur Tamamlandı!</h3>
        <p class="quiz-summary-subtitle">
          ${mode === "quiz-find-flag" ? "Test: İsme Göre Bayrak Bul" : "Test: Bayrağa Göre Devlet Bul"}
        </p>
        <div class="quiz-summary-stats">
          <div class="quiz-stat-item">
            <span>Doğru</span>
            <strong>${quizCorrect} / ${total}</strong>
          </div>
          <div class="quiz-stat-item">
            <span>Başarı</span>
            <strong>%${accuracy}</strong>
          </div>
          <div class="quiz-stat-item">
            <span>Süre</span>
            <strong>${formatTime(gameSeconds)}</strong>
          </div>
          <div class="quiz-stat-item">
            <span>Toplam Puan</span>
            <strong>${score}</strong>
          </div>
        </div>
        <div class="quiz-summary-actions">
          <button type="button" class="btn btn-primary" id="btn-quiz-replay">🔄 Tekrar Oyna</button>
          <button type="button" class="btn btn-outline" id="btn-quiz-switch">⇄ ${otherModeLabel}</button>
        </div>
      </div>
    `;

    document.getElementById("btn-quiz-replay").addEventListener("click", startFlagGame);
    document.getElementById("btn-quiz-switch").addEventListener("click", () => {
      document.getElementById("flag-game-mode").value = otherMode;
      startFlagGame();
    });
  }

  function renderFlagBoard() {
    const board = document.getElementById("flag-board");
    board.innerHTML = "";

    gameCards.forEach((cardData, idx) => {
      const card = document.createElement("div");
      card.className = "flag-card";
      card.dataset.index = idx;

      let backContent = "";
      if (cardData.type === "flag") {
        backContent = `
          <div class="flag-svg-wrap">${cardData.flag.svg}</div>
          <span class="flag-era-label">Bu bayrak hangi devletin?</span>
        `;
      } else if (cardData.type === "name") {
        backContent = `
          <span class="flag-label">${escapeHtml(cardData.flag.name)}</span>
          <span class="flag-era-label">${escapeHtml(cardData.flag.era)}</span>
        `;
      } else {
        backContent = `
          <div class="flag-svg-wrap">${cardData.flag.svg}</div>
          <span class="flag-label">${escapeHtml(cardData.flag.name)}</span>
        `;
      }

      card.innerHTML = `
        <div class="flag-card-inner">
          <div class="flag-face flag-front">
            <span>☪</span>
            <small>KÜLTÜRK</small>
          </div>
          <div class="flag-face flag-back">
            ${backContent}
          </div>
        </div>
      `;

      card.addEventListener("click", () => onFlagCardClick(card, cardData));
      board.appendChild(card);
    });
  }

  function onFlagCardClick(cardEl, cardData) {
    if (isBoardLocked) return;
    if (cardEl.classList.contains("flipped") || cardEl.classList.contains("matched")) return;

    cardEl.classList.add("flipped");
    flippedCards.push({ cardEl, cardData });

    if (flippedCards.length === 2) {
      moves++;
      isBoardLocked = true;
      const [first, second] = flippedCards;

      if (first.cardData.pairId === second.cardData.pairId) {
        first.cardEl.classList.add("matched");
        second.cardEl.classList.add("matched");
        matchedPairs++;
        score += 100;
        showFlagFact(first.cardData.flag);
        flippedCards = [];
        isBoardLocked = false;

        if (matchedPairs === totalPairs) {
          clearInterval(gameTimerInterval);
          score += Math.max(0, 300 - gameSeconds * 2);
          setTimeout(() => {
            alert(`Tebrikler! Tüm ${totalPairs} Türk bayrağını ${moves} hamlede eşleştirdiniz! Puanınız: ${score}`);
          }, 400);
        }
      } else {
        score = Math.max(0, score - 10);
        setTimeout(() => {
          first.cardEl.classList.remove("flipped");
          second.cardEl.classList.remove("flipped");
          flippedCards = [];
          isBoardLocked = false;
        }, 850);
      }
      updateGameHud();
    }
  }

  function updateGameHud() {
    document.getElementById("game-moves").textContent = moves;
    document.getElementById("game-matches").textContent = `${matchedPairs} / ${totalPairs}`;
    document.getElementById("game-score").textContent = score;
  }

  function showFlagFact(flag) {
    const banner = document.getElementById("flag-fact-banner");
    document.getElementById("fact-flag-preview").innerHTML = flag.svg;
    document.getElementById("fact-era").textContent = flag.era;
    document.getElementById("fact-title").textContent = flag.name;
    document.getElementById("fact-desc").textContent = flag.desc;
    banner.classList.remove("hidden");
  }

  // ==================== MODÜL 3: KÜLTÜR ESERLERİ KARTLARI ====================
  function initCultureCards() {
    document.querySelectorAll("#card-categories .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#card-categories .pill-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeCategory = btn.getAttribute("data-cat");
        renderCultureCards();
      });
    });

    document.getElementById("card-search").addEventListener("input", (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderCultureCards();
    });

    renderCultureCards();
    updateDiscoveredCount();
  }

  function renderCultureCards() {
    const grid = document.getElementById("culture-cards-grid");
    grid.innerHTML = "";

    const filtered = CULTURE_WORKS.filter((item) => {
      const catMatch = activeCategory === "Tümü" || item.category === activeCategory;
      const textMatch =
        !searchQuery ||
        item.title.toLowerCase().includes(searchQuery) ||
        item.creator.toLowerCase().includes(searchQuery) ||
        item.era.toLowerCase().includes(searchQuery);
      return catMatch && textMatch;
    });

    filtered.forEach((work) => {
      const card = document.createElement("article");
      card.className = "culture-card";

      card.innerHTML = `
        <div class="culture-card-inner">
          <div class="culture-face culture-front">
            <div class="culture-image-box">
              <img src="${work.image}" alt="${escapeHtml(work.title)}" loading="lazy" />
              <div class="culture-img-fallback hidden">${work.emblem}</div>
              <span class="culture-cat-tag">${escapeHtml(work.category)}</span>
            </div>
            <div class="culture-front-body">
              <div>
                <h3>${escapeHtml(work.title)}</h3>
                <p class="culture-meta">${escapeHtml(work.creator)} • ${escapeHtml(work.era)}</p>
              </div>
              <div class="flip-hint">Hikayesini Gör ↻</div>
            </div>
          </div>

          <div class="culture-face culture-back">
            <div>
              <h4>${escapeHtml(work.title)}</h4>
              <p class="culture-story-text">${escapeHtml(work.story)}</p>
              <div class="culture-importance">
                <strong>Kültürel Önemi:</strong> ${escapeHtml(work.importance)}
              </div>
            </div>
            <div class="culture-back-actions">
              <button type="button" class="btn btn-secondary btn-sm btn-speak-card">🔊 Sesli Dinle</button>
              <span style="font-size:0.8rem; color:var(--teal); font-weight:700;">Ön Yüz ↺</span>
            </div>
          </div>
        </div>
      `;

      const imgEl = card.querySelector("img");
      const fallbackEl = card.querySelector(".culture-img-fallback");
      imgEl.addEventListener("error", () => {
        imgEl.classList.add("hidden");
        fallbackEl.classList.remove("hidden");
      });

      const speakBtn = card.querySelector(".btn-speak-card");
      speakBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        speakTurkish(`${work.title}. ${work.story} Kültürel önemi: ${work.importance}`);
      });

      card.addEventListener("click", () => {
        card.classList.toggle("flipped");
        if (!discoveredCards.has(work.id)) {
          discoveredCards.add(work.id);
          localStorage.setItem(DISCOVERED_KEY, JSON.stringify([...discoveredCards]));
          updateDiscoveredCount();
          const badge = card.querySelector(".badge-gold");
          if (badge) badge.textContent = "✓ Keşfedildi";
        }
      });

      grid.appendChild(card);
    });
  }

  function updateDiscoveredCount() {
    document.getElementById("cards-discovered-count").textContent = `${discoveredCards.size} / ${CULTURE_WORKS.length}`;
  }

  // ==================== MODÜL 4: PODCASTLER ====================
  function openPodcastDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB desteklenmiyor"));
        return;
      }
      const req = indexedDB.open("miras_podcasts_db", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("podcasts")) {
          db.createObjectStore("podcasts", { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadUploadedPodcasts() {
    try {
      const db = await openPodcastDb();
      return await new Promise((resolve) => {
        const tx = db.transaction("podcasts", "readonly");
        const req = tx.objectStore("podcasts").getAll();
        req.onsuccess = () => {
          const items = (req.result || []).map((item) => ({
            ...item,
            src: item.blob ? URL.createObjectURL(item.blob) : item.src,
            isUploaded: true,
          }));
          resolve(items);
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  async function savePodcastToDb(podcastRecord) {
    try {
      const db = await openPodcastDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("podcasts", "readwrite");
        tx.objectStore("podcasts").put(podcastRecord);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // IndexedDB kullanılamazsa oturum içi ObjectURL ile devam et
    }
  }

  async function initPodcastsModule() {
    uploadedPodcasts = await loadUploadedPodcasts();
    updateHomeStats();

    const uploadForm = document.getElementById("podcast-upload-form");
    document.getElementById("btn-toggle-podcast-form").addEventListener("click", () => {
      uploadForm.classList.toggle("hidden");
    });
    document.getElementById("btn-cancel-podcast").addEventListener("click", () => {
      uploadForm.classList.add("hidden");
    });

    document.querySelectorAll("#podcast-filters .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#podcast-filters .pill-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activePodcastFilter = btn.getAttribute("data-pcat");
        renderPodcasts();
      });
    });

    document.getElementById("podcast-search").addEventListener("input", (e) => {
      podcastSearchQuery = e.target.value.trim().toLowerCase();
      renderPodcasts();
    });

    uploadForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById("podcast-file");
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;

      const author = document.getElementById("podcast-author").value.trim();
      let className = document.getElementById("podcast-class").value.trim() || "Topluluk";
      if (className.replace(/[-\s]/g, "").toUpperCase() === "10E") {
        className = "Topluluk";
      }
      const title = document.getElementById("podcast-title").value.trim();
      const desc = document.getElementById("podcast-desc").value.trim();
      const ext = (file.name.split(".").pop() || "SES").toUpperCase();

      const record = {
        id: "pod-up-" + Date.now(),
        author,
        title,
        className,
        format: ext,
        desc: desc || `${author} (${className}) tarafından paylaşılan podcast.`,
        blob: file,
        isUploaded: true,
      };

      await savePodcastToDb(record);
      uploadedPodcasts.unshift({
        ...record,
        src: URL.createObjectURL(file),
      });

      uploadForm.reset();
      uploadForm.classList.add("hidden");
      updateHomeStats();
      renderPodcasts();
    });

    renderPodcasts();
  }

  function renderPodcasts() {
    const grid = document.getElementById("podcasts-grid");
    if (!grid) return;
    grid.innerHTML = "";

    const allPodcasts = [...uploadedPodcasts, ...DEFAULT_PODCASTS];
    const filtered = allPodcasts.filter((pod) => {
      const catMatch =
        activePodcastFilter === "Tümü" ||
        (activePodcastFilter === "Yüklenenler" && pod.isUploaded) ||
        pod.className.toLowerCase() === activePodcastFilter.toLowerCase();

      const textMatch =
        !podcastSearchQuery ||
        pod.author.toLowerCase().includes(podcastSearchQuery) ||
        pod.title.toLowerCase().includes(podcastSearchQuery) ||
        pod.className.toLowerCase().includes(podcastSearchQuery);

      return catMatch && textMatch;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="card empty-state" style="grid-column: 1 / -1;">
          <span class="empty-icon">🎧</span>
          <h4>Podcast bulunamadı</h4>
          <p>Arama kriterlerinizi değiştirin veya yeni bir podcast yükleyin.</p>
        </div>
      `;
      return;
    }

    filtered.forEach((pod) => {
      const card = document.createElement("article");
      card.className = pod.featured ? "podcast-card podcast-card-featured" : "podcast-card";
      card.innerHTML = `
        <div class="podcast-card-header">
          <div class="podcast-avatar" aria-hidden="true">${pod.featured ? "⭐" : "🎙️"}</div>
          <div class="podcast-meta-info">
            <h3 title="${escapeHtml(pod.title)}">${escapeHtml(pod.title)}</h3>
            <small>${escapeHtml(pod.author)}</small>
          </div>
        </div>
        <div class="podcast-badges">
          ${pod.featured ? '<span class="badge badge-featured">Öne Çıkan</span>' : ""}
          <span class="badge">${escapeHtml(pod.className)}</span>
          <span class="badge">${escapeHtml(pod.format)}</span>
          ${pod.isUploaded ? '<span class="badge">Yeni Yükleme</span>' : ""}
        </div>
        <p class="podcast-desc">${escapeHtml(pod.desc)}</p>
        <audio controls preload="metadata" src="${pod.src}"></audio>
      `;

      const audioEl = card.querySelector("audio");
      audioEl.addEventListener("play", () => {
        grid.querySelectorAll("audio").forEach((other) => {
          if (other !== audioEl && !other.paused) other.pause();
        });
      });

      grid.appendChild(card);
    });
  }

  // ==================== HELPERS ====================
  function scoreTurkishVoice(voice) {
    const name = (voice.name || "").toLowerCase();
    const lang = (voice.lang || "").toLowerCase();
    if (!lang.startsWith("tr")) return -1;

    let points = 10;
    if (name.includes("natural") || name.includes("neural") || name.includes("online")) points += 100;
    if (name.includes("emel") || name.includes("ahmet")) points += 40;
    if (name.includes("google")) points += 35;
    if (name.includes("yelda")) points += 30;
    if (lang === "tr-tr") points += 10;
    return points;
  }

  function initTurkishVoices() {
    if (!("speechSynthesis" in window)) return;

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      availableTurkishVoices = voices
        .filter((v) => (v.lang || "").toLowerCase().startsWith("tr"))
        .sort((a, b) => scoreTurkishVoice(b) - scoreTurkishVoice(a));

      const select = document.getElementById("tts-voice-select");
      if (!select) return;

      select.innerHTML = "";
      if (availableTurkishVoices.length === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Varsayılan Türkçe Ses";
        select.appendChild(opt);
        selectedTurkishVoice = null;
        return;
      }

      availableTurkishVoices.forEach((v, idx) => {
        const opt = document.createElement("option");
        opt.value = String(idx);
        const cleanName = v.name.replace("Microsoft ", "").replace(" - Turkish (Turkey)", "");
        opt.textContent = idx === 0 ? `⭐ ${cleanName}` : cleanName;
        select.appendChild(opt);
      });

      selectedTurkishVoice = availableTurkishVoices[0];
      select.onchange = () => {
        const idx = parseInt(select.value, 10);
        if (!Number.isNaN(idx) && availableTurkishVoices[idx]) {
          selectedTurkishVoice = availableTurkishVoices[idx];
        }
      };
    };

    loadVoices();
    if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  function pickVoiceForGender(preferredGender) {
    if (!availableTurkishVoices.length) return selectedTurkishVoice;
    if (preferredGender === "male") {
      const maleVoice = availableTurkishVoices.find((v) => {
        const n = v.name.toLowerCase();
        return n.includes("ahmet") || n.includes("tolga") || n.includes("kerem") || n.includes("mehmet");
      });
      if (maleVoice) return maleVoice;
    }
    if (preferredGender === "female") {
      const femaleVoice = availableTurkishVoices.find((v) => {
        const n = v.name.toLowerCase();
        return n.includes("emel") || n.includes("yelda") || n.includes("ayşe") || n.includes("filiz");
      });
      if (femaleVoice) return femaleVoice;
    }
    return selectedTurkishVoice;
  }

  function speakTurkish(text, preferredGender = null) {
    if (!("speechSynthesis" in window)) {
      alert("Tarayıcınız sesli okuma özelliğini desteklemiyor.");
      return;
    }

    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const chosenVoice = preferredGender ? pickVoiceForGender(preferredGender) : selectedTurkishVoice;

    // Uzun metinleri cümlelere bölerek daha doğal ve kesintisiz okuma sağla
    const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
    sentences.forEach((sentence) => {
      const trimmed = sentence.trim();
      if (!trimmed) return;
      const utter = new SpeechSynthesisUtterance(trimmed);
      utter.lang = "tr-TR";
      if (chosenVoice) {
        utter.voice = chosenVoice;
      }
      utter.rate = preferredGender === "male" ? 0.92 : 0.96;
      utter.pitch = preferredGender === "male" ? 0.88 : 1.02;
      window.speechSynthesis.speak(utter);
    });
  }

  function createDemoWavDataUrl() {
    const sampleRate = 8000;
    const durationSec = 2;
    const numSamples = sampleRate * durationSec;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples * 2, true);

    const notes = [293.66, 329.63, 392.0, 440.0, 392.0, 329.63];
    const segLen = numSamples / notes.length;
    for (let i = 0; i < numSamples; i++) {
      const noteIdx = Math.min(notes.length - 1, Math.floor(i / segLen));
      const localPos = (i % segLen) / segLen;
      const envelope = Math.sin(Math.PI * localPos);
      const freq = notes[noteIdx];
      const sample = Math.sin((2 * Math.PI * freq * i) / sampleRate) * envelope * 0.22 * 32767;
      view.setInt16(44 + i * 2, sample, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return "data:audio/wav;base64," + btoa(binary);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== 5. FLASCARD (ÖZTÜRKÇE KELİMELER) ====================
  const FC_KNOWN_KEY = "kulturk_fc_known_v1";
  let fcDeck = [];
  let fcIndex = 0;
  let fcKnown = new Set(JSON.parse(localStorage.getItem(FC_KNOWN_KEY) || "[]"));
  let fcGridFilter = "all";
  let fcSearchQuery = "";

  function initFlashcardsModule() {
    const words = typeof FLASHCARDS_WORDS !== "undefined" ? FLASHCARDS_WORDS : [];
    fcDeck = [...words];

    const studyBtn = document.getElementById("btn-fc-study-mode");
    const gridBtn = document.getElementById("btn-fc-grid-mode");
    const studyView = document.getElementById("fc-study-view");
    const gridView = document.getElementById("fc-grid-view");

    if (studyBtn && gridBtn && studyView && gridView) {
      studyBtn.addEventListener("click", () => {
        studyBtn.classList.add("active");
        gridBtn.classList.remove("active");
        studyView.classList.remove("hidden");
        gridView.classList.add("hidden");
        renderSingleFlashcard();
      });

      gridBtn.addEventListener("click", () => {
        gridBtn.classList.add("active");
        studyBtn.classList.remove("active");
        gridView.classList.remove("hidden");
        studyView.classList.add("hidden");
        renderFlashcardsGrid();
      });
    }

    const prevBtn = document.getElementById("fc-prev");
    const nextBtn = document.getElementById("fc-next");
    const shuffleBtn = document.getElementById("fc-shuffle");
    const markBtn = document.getElementById("fc-mark-known");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (!fcDeck.length) return;
        fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
        renderSingleFlashcard();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (!fcDeck.length) return;
        fcIndex = (fcIndex + 1) % fcDeck.length;
        renderSingleFlashcard();
      });
    }

    if (shuffleBtn) {
      shuffleBtn.addEventListener("click", () => {
        fcDeck = shuffle([...fcDeck]);
        fcIndex = 0;
        renderSingleFlashcard();
      });
    }

    if (markBtn) {
      markBtn.addEventListener("click", () => {
        const item = fcDeck[fcIndex];
        if (!item) return;
        const id = item.id || item.foreign;
        if (fcKnown.has(id)) {
          fcKnown.delete(id);
        } else {
          fcKnown.add(id);
        }
        localStorage.setItem(FC_KNOWN_KEY, JSON.stringify([...fcKnown]));
        renderSingleFlashcard();
      });
    }

    const filterBox = document.getElementById("fc-grid-filters");
    if (filterBox) {
      filterBox.querySelectorAll(".pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          filterBox.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          fcGridFilter = btn.dataset.fcfilter || "all";
          renderFlashcardsGrid();
        });
      });
    }

    const searchInput = document.getElementById("fc-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        fcSearchQuery = e.target.value.trim().toLowerCase();
        renderFlashcardsGrid();
      });
    }

    renderSingleFlashcard();
    renderFlashcardsGrid();
  }

  function renderSingleFlashcard() {
    const stage = document.getElementById("fc-single-stage");
    const progressText = document.getElementById("fc-progress-text");
    const masteredEl = document.getElementById("fc-mastered-count");
    const progressFill = document.getElementById("fc-progress-fill");
    const markBtn = document.getElementById("fc-mark-known");
    if (!stage) return;

    if (!fcDeck.length) {
      stage.innerHTML = `<p class="muted">Henüz kelime kartı eklenmemiş.</p>`;
      return;
    }

    const item = fcDeck[fcIndex];
    const id = item.id || item.foreign;
    const isKnown = fcKnown.has(id);
    const foreign = item.foreign || item.word || "";
    const ozturkce = item.ozturkce || item.turkish || "";
    const example = item.example || "";

    if (progressText) progressText.textContent = `${fcIndex + 1} / ${fcDeck.length}`;
    if (masteredEl) masteredEl.textContent = `Öğrenilen: ${fcKnown.size} / ${fcDeck.length}`;
    if (progressFill) progressFill.style.width = `${Math.round(((fcIndex + 1) / fcDeck.length) * 100)}%`;
    if (markBtn) markBtn.textContent = isKnown ? "🔄 Tekrar Et" : "✅ Öğrendim";

    stage.innerHTML = "";
    const card = document.createElement("div");
    card.className = "culture-card";
    card.innerHTML = `
      <div class="culture-card-inner">
        <div class="culture-face culture-front" style="justify-content:center;align-items:center;text-align:center;padding:1.5rem;">
          ${isKnown ? '<span class="fc-known-badge">✓ Öğrenildi</span>' : ""}
          <span class="badge">Yabancı Kökenli</span>
          <h3>${escapeHtml(foreign)}</h3>
          <span class="flip-hint">Öztürkçe karşılığı için dokun ↻</span>
        </div>
        <div class="culture-face culture-back" style="justify-content:center;align-items:center;text-align:center;padding:1.5rem;">
          <span class="badge">Öztürkçe Karşılığı</span>
          <h3>${escapeHtml(ozturkce)}</h3>
          ${example ? `<p class="muted" style="margin:0.4rem 0 0.85rem;">“${escapeHtml(example)}”</p>` : ""}
          <button type="button" class="btn btn-secondary btn-sm btn-fc-speak">🔊 Sesli Dinle</button>
        </div>
      </div>
    `;

    card.querySelector(".btn-fc-speak").addEventListener("click", (e) => {
      e.stopPropagation();
      speakTurkish(`${ozturkce}. ${example}`);
    });
    card.addEventListener("click", () => card.classList.toggle("flipped"));
    stage.appendChild(card);
  }

  function renderFlashcardsGrid() {
    const grid = document.getElementById("flashcards-grid");
    if (!grid) return;
    const words = typeof FLASHCARDS_WORDS !== "undefined" ? FLASHCARDS_WORDS : [];
    grid.innerHTML = "";

    const filtered = words.filter((item) => {
      const id = item.id || item.foreign;
      const isKnown = fcKnown.has(id);
      const filterOk =
        fcGridFilter === "all" ||
        (fcGridFilter === "known" && isKnown) ||
        (fcGridFilter === "todo" && !isKnown);
      const foreign = (item.foreign || item.word || "").toLowerCase();
      const ozturkce = (item.ozturkce || item.turkish || "").toLowerCase();
      const searchOk = !fcSearchQuery || foreign.includes(fcSearchQuery) || ozturkce.includes(fcSearchQuery);
      return filterOk && searchOk;
    });

    if (!filtered.length) {
      grid.innerHTML = `<p class="muted">Eşleşen kelime kartı bulunamadı.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const id = item.id || item.foreign;
      const isKnown = fcKnown.has(id);
      const card = document.createElement("div");
      card.className = "culture-card";
      const foreign = item.foreign || item.word || "";
      const ozturkce = item.ozturkce || item.turkish || "";
      const example = item.example || "";

      card.innerHTML = `
        <div class="culture-card-inner">
          <div class="culture-face culture-front" style="justify-content:center;align-items:center;text-align:center;padding:1.25rem;">
            ${isKnown ? '<span class="fc-known-badge">✓ Öğrenildi</span>' : ""}
            <span class="culture-era">Yabancı Kökenli</span>
            <h3>${escapeHtml(foreign)}</h3>
            <span class="flip-hint">Öztürkçe karşılığı için çevir ↻</span>
          </div>
          <div class="culture-face culture-back" style="justify-content:center;align-items:center;text-align:center;padding:1.25rem;">
            <span class="culture-era">Öztürkçe Karşılığı</span>
            <h3>${escapeHtml(ozturkce)}</h3>
            ${example ? `<p class="muted" style="margin-top:0.5rem;">“${escapeHtml(example)}”</p>` : ""}
          </div>
        </div>
      `;
      card.addEventListener("click", () => card.classList.toggle("flipped"));
      grid.appendChild(card);
    });
  }

  // ==================== 6. DEYİM & ATASÖZÜ ====================
  let activeSayingCategory = "Tümü";
  let sayingSearchQuery = "";

  function initSayingsModule() {
    const filterContainer = document.getElementById("saying-filters");
    const searchInput = document.getElementById("saying-search");

    if (filterContainer) {
      filterContainer.querySelectorAll(".pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          filterContainer.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          activeSayingCategory = btn.dataset.scat || "Tümü";
          renderSayings();
        });
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        sayingSearchQuery = e.target.value.trim().toLowerCase();
        renderSayings();
      });
    }

    renderSayings();
  }

  function renderSayings() {
    const grid = document.getElementById("sayings-grid");
    if (!grid) return;
    const list = typeof PROVERBS_AND_SAYINGS !== "undefined" ? PROVERBS_AND_SAYINGS : [];
    grid.innerHTML = "";

    const getCat = (item) => item.type || item.category || "Söz";

    const filtered = list.filter((item) => {
      const cat = getCat(item);
      const catMatch = activeSayingCategory === "Tümü" || cat === activeSayingCategory;
      const text = `${item.text || ""} ${item.meaning || ""} ${item.author || ""} ${cat}`.toLowerCase();
      const searchMatch = !sayingSearchQuery || text.includes(sayingSearchQuery);
      return catMatch && searchMatch;
    });

    if (!filtered.length) {
      grid.innerHTML = `<p class="muted">Eşleşen deyim, atasözü veya aforizma bulunamadı.</p>`;
      return;
    }

    const categories = activeSayingCategory === "Tümü"
      ? ["Deyim", "Atasözü", "Aforizma"]
      : [activeSayingCategory];

    const labels = {
      Deyim: "💬 Deyimler",
      Atasözü: "🌿 Atasözleri",
      Aforizma: "✨ Aforizmalar",
    };

    categories.forEach((catName) => {
      const items = filtered.filter((item) => getCat(item) === catName);
      if (!items.length) return;

      const sectionHeader = document.createElement("div");
      sectionHeader.style.cssText = "grid-column: 1 / -1; display:flex; align-items:center; justify-content:space-between; border-bottom: 2px solid var(--border); padding-bottom: 0.4rem; margin-top: 0.5rem;";
      sectionHeader.innerHTML = `
        <h3 style="margin:0; color:var(--teal-dark);">${labels[catName] || escapeHtml(catName)}</h3>
        <span class="badge">${items.length} adet</span>
      `;
      grid.appendChild(sectionHeader);

      items.forEach((item) => {
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
          <span class="badge">${escapeHtml(getCat(item))}</span>
          <h3 style="margin: 0.5rem 0 0.35rem;">${escapeHtml(item.text || "")}</h3>
          <p class="muted" style="margin:0;">${escapeHtml(item.meaning || "")}</p>
          ${item.author ? `<small class="muted" style="display:block;margin-top:0.45rem;">— ${escapeHtml(item.author)}</small>` : ""}
        `;
        grid.appendChild(card);
      });
    });
  }

  // ==================== 7. ESKİ METİNLER ====================
  function initQuotesModule() {
    const grid = document.getElementById("quotes-grid");
    if (!grid) return;
    const quotes = typeof OLD_TURKISH_QUOTES !== "undefined" ? OLD_TURKISH_QUOTES : [];
    grid.innerHTML = "";

    if (!quotes.length) {
      grid.innerHTML = `<p class="muted">Henüz eski metin alıntısı eklenmemiş.</p>`;
      return;
    }

    quotes.forEach((item) => {
      const card = document.createElement("article");
      card.className = "card";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.4rem;">
          <strong>${escapeHtml(item.source || "")}</strong>
          <span class="culture-era">${escapeHtml(item.era || "")}</span>
        </div>
        <blockquote style="margin:0.5rem 0;padding-left:0.75rem;border-left:3px solid var(--primary, #8B0000);font-style:italic;">
          ${escapeHtml(item.original || "")}
        </blockquote>
        <p class="muted" style="margin-top:0.5rem;"><strong>Günümüz Türkçesi:</strong> ${escapeHtml(item.meaning || item.modern || "")}</p>
      `;
      grid.appendChild(card);
    });
  }

  // ==================== 8. GÜNLÜK KÜLTÜR BİLDİRİMİ ====================
  const NOTIF_DATE_KEY = "kulturk_last_notif_date";

  function initDailyNotification() {
    const navBtn = document.getElementById("btn-daily-notif");
    const enableBtn = document.getElementById("btn-enable-notif");
    const testBtn = document.getElementById("btn-test-notif");
    const statusEl = document.getElementById("notif-status");

    const updateStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    const pickDailyMessage = () => {
      const sayings = typeof PROVERBS_AND_SAYINGS !== "undefined" ? PROVERBS_AND_SAYINGS : [];
      if (sayings.length) {
        const pick = sayings[Math.floor(Math.random() * sayings.length)];
        return `${pick.text} — ${pick.meaning}`;
      }
      return "Türk Kültürünün Yaşatılması ve Nesilden Nesile Aktarılması.";
    };

    const sendCultureNotification = (title) => {
      if (!("Notification" in window)) {
        updateStatus("Tarayıcınız bildirimleri desteklemiyor.");
        return;
      }
      if (Notification.permission === "granted") {
        new Notification(title, {
          body: pickDailyMessage(),
        });
        updateStatus("Günlük kültür bildirimi gönderildi.");
      } else {
        updateStatus("Bildirim göndermek için lütfen izin verin.");
      }
    };

    const requestAndCheckDaily = async () => {
      if (!("Notification" in window)) {
        updateStatus("Tarayıcınız bildirimleri desteklemiyor.");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        const today = new Date().toISOString().slice(0, 10);
        localStorage.setItem(NOTIF_DATE_KEY, today);
        sendCultureNotification("KÜLTÜRK — Günün Kültür Bildirimi");
      } else {
        updateStatus("Bildirim izni reddedildi.");
      }
    };

    if (navBtn) navBtn.addEventListener("click", requestAndCheckDaily);
    if (enableBtn) enableBtn.addEventListener("click", requestAndCheckDaily);
    if (testBtn) testBtn.addEventListener("click", async () => {
      if ("Notification" in window && Notification.permission !== "granted") {
        await Notification.requestPermission();
      }
      sendCultureNotification("KÜLTÜRK — Test Bildirimi");
    });

    if ("Notification" in window && Notification.permission === "granted") {
      const today = new Date().toISOString().slice(0, 10);
      const lastDate = localStorage.getItem(NOTIF_DATE_KEY);
      if (lastDate !== today) {
        localStorage.setItem(NOTIF_DATE_KEY, today);
        sendCultureNotification("KÜLTÜRK — Günün Kültür Bildirimi");
      } else {
        updateStatus("Günlük kültür bildirimi bugün için aktif.");
      }
    }
  }
})();
