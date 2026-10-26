/* =========================================================
   TomatoGuard AI - script.js
   Sections:
   1. Settings
   2. Page load par functions chalana
   3. Mobile menu
   4. Symptom Checker
   5. Score nikalne ka logic (matches) / Backend API
   6. Result page
   7. Disease Information page
   8. History (localStorage) + toast
   9. History page
   ========================================================= */


/* ================= 1. SETTINGS ================= */
const MIN_SYMPTOMS = 2;       // Kam se kam kitne symptoms select karne hain
const TOP_RESULTS = 3;        // Kitni top diseases dikhani hain
const GOOD_MATCH_LEVEL = 0.3; // Isse upar probability = "yeh symptom is disease mein common hai"
const USE_BACKEND_API = true; // The Flask API (app.py) must be running; set to false to use the demo scorer only
const PREDICTION_API_URL = "http://127.0.0.1:5000/api/predict";


/* ================= 2. PAGE LOAD ================= */
document.addEventListener("DOMContentLoaded", function () {
  setupMobileMenu();
  setupSymptomChecker();
  setupResultPage();
  setupDiseasesPage();
  setupHistoryPage();
});


/* ================= 3. MOBILE MENU ================= */
function setupMobileMenu() {
  const navToggle = document.getElementById("navToggle");
  const navMenu = document.getElementById("navMenu");

  if (!navToggle || !navMenu) return;

  navToggle.addEventListener("click", function () {
    const isOpen = navMenu.classList.toggle("open");
    navToggle.textContent = isOpen ? "✕" : "☰";
  });

  navMenu.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", function () {
      navMenu.classList.remove("open");
      navToggle.textContent = "☰";
    });
  });
}


/* ================= 4. SYMPTOM CHECKER ================= */
function setupSymptomChecker() {
  const groupsBox = document.getElementById("symptomGroups");
  const selectedCount = document.getElementById("selectedCount");
  const errorBox = document.getElementById("symptomError");
  const checkBtn = document.getElementById("checkBtn");
  const resetBtn = document.getElementById("resetBtn");
  const resultsEmpty = document.getElementById("resultsEmpty");
  const resultsContent = document.getElementById("resultsContent");
  const resultList = document.getElementById("resultList");

  if (!groupsBox) return;

  if (typeof SYMPTOMS === "undefined") {
    groupsBox.innerHTML =
      '<p class="symptom-groups__loading">Could not load symptom data. Please check that data.js is linked before script.js.</p>';
    return;
  }

  buildSymptomCheckboxes();

  checkBtn.addEventListener("click", checkSymptoms);
  resetBtn.addEventListener("click", resetChecker);

  function buildSymptomCheckboxes() {
    groupsBox.innerHTML = "";

    const groups = {};
    SYMPTOMS.forEach(function (symptom) {
      if (!groups[symptom.group]) {
        groups[symptom.group] = [];
      }
      groups[symptom.group].push(symptom);
    });

    Object.keys(groups).forEach(function (groupName) {
      const groupDiv = document.createElement("div");
      groupDiv.className = "symptom-group";

      const title = document.createElement("h3");
      title.className = "symptom-group__title";
      title.textContent = groupName;
      groupDiv.appendChild(title);

      const optionsDiv = document.createElement("div");
      optionsDiv.className = "symptom-group__options";

      groups[groupName].forEach(function (symptom) {
        const label = document.createElement("label");
        label.className = "symptom-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = symptom.id;

        const text = document.createElement("span");
        text.textContent = symptom.label;

        checkbox.addEventListener("change", function () {
          label.classList.toggle("selected", checkbox.checked);
          updateCount();
          hideError();
        });

        label.appendChild(checkbox);
        label.appendChild(text);
        optionsDiv.appendChild(label);
      });

      groupDiv.appendChild(optionsDiv);
      groupsBox.appendChild(groupDiv);
    });
  }

  function getSelectedIds() {
    const checked = groupsBox.querySelectorAll("input[type='checkbox']:checked");
    return Array.from(checked).map(function (box) {
      return box.value;
    });
  }

  function updateCount() {
    selectedCount.textContent = getSelectedIds().length;
  }

  async function checkSymptoms() {
    const selectedIds = getSelectedIds();

    if (selectedIds.length < MIN_SYMPTOMS) {
      showError("Please select at least " + MIN_SYMPTOMS + " symptoms to get a result.");
      return;
    }

    hideError();

    let matches;
    if (USE_BACKEND_API) {
      try {
        const response = await fetch(PREDICTION_API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symptoms: selectedIds })
        });
        const data = await response.json();
        if (!response.ok || data.success === false || !Array.isArray(data.matches) || data.matches.length === 0) {
          showError(data && data.error ? data.error : "The prediction service returned an invalid response.");
          return;
        }
        matches = data.matches;
      } catch (error) {
        // Server not reachable: use the demo scorer and tell the user
        matches = calculateMatches(selectedIds);
        showToast("Prediction service unavailable. Showing demo results instead.");
        console.warn("Prediction API request failed:", error);
      }
    } else {
      matches = calculateMatches(selectedIds);
    }

    showResults(matches, selectedIds.length);
    saveLastResult(selectedIds, matches);
    addToHistory(selectedIds, matches);
  }

  function showResults(matches, selectedTotal) {
    resultList.innerHTML = "";

    matches.slice(0, TOP_RESULTS).forEach(function (match, index) {
      const card = document.createElement("div");
      card.className = "match-card" + (index === 0 ? " match-card--top" : "");

      const top = document.createElement("div");
      top.className = "match-card__top";

      const rank = document.createElement("span");
      rank.className = "match-card__rank";
      rank.textContent = index === 0 ? "Top Match" : "#" + (index + 1);

      const name = document.createElement("h3");
      name.className = "match-card__name";
      name.textContent = match.name;

      const percent = document.createElement("span");
      percent.className = "match-card__percent";
      percent.textContent = Number(match.percent).toFixed(1) + "%";

      top.appendChild(rank);
      top.appendChild(name);
      top.appendChild(percent);

      const progress = document.createElement("div");
      progress.className = "progress";
      const bar = document.createElement("div");
      bar.className = "progress__bar";
      bar.style.width = match.percent + "%";
      progress.appendChild(bar);

      const note = document.createElement("p");
      note.className = "match-card__note";
      note.textContent =
        (typeof match.matchedCount === "number" ? match.matchedCount : selectedTotal) + " of your " + selectedTotal + " selected symptoms match " + match.name + ".";

      card.appendChild(top);
      card.appendChild(progress);
      card.appendChild(note);
      resultList.appendChild(card);
    });

    const reportLink = document.createElement("a");
    reportLink.href = "result.html";
    reportLink.className = "btn btn--primary btn--full";
    reportLink.style.marginTop = "6px";
    reportLink.textContent = "View Full Report";
    resultList.appendChild(reportLink);

    resultsEmpty.hidden = true;
    resultsContent.hidden = false;

    if (window.innerWidth <= 992) {
      resultsContent.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function resetChecker() {
    groupsBox.querySelectorAll("input[type='checkbox']").forEach(function (box) {
      box.checked = false;
      box.parentElement.classList.remove("selected");
    });

    updateCount();
    hideError();
    resultList.innerHTML = "";
    resultsContent.hidden = true;
    resultsEmpty.hidden = false;
  }

  function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = false;
  }

  function hideError() {
    errorBox.textContent = "";
    errorBox.hidden = true;
  }

  function saveLastResult(selectedIds, matches) {
    const data = {
      date: new Date().toISOString(),
      selectedSymptoms: selectedIds,
      matches: matches.slice(0, TOP_RESULTS)
    };
    try {
      localStorage.setItem("tomatoguard_last_result", JSON.stringify(data));
    } catch (error) {
      console.warn("Could not save to localStorage:", error);
    }
  }
}


/* ================= 5. SCORE NIKALNE KA LOGIC (CLIENT FALLBACK) ================= */
function calculateMatches(selectedIds) {
  if (typeof DISEASE_PROFILES === "undefined") return [];

  const scored = DISEASE_PROFILES.map(function (disease) {
    let logScore = 0;
    let matchedCount = 0;

    selectedIds.forEach(function (id) {
      const rawProb = (disease.p && disease.p[id]) ? disease.p[id] : 0.01;
      const probability = Math.max(rawProb, 0.001); // Prevents Math.log(0) or NaN

      logScore += Math.log(probability);
      if (probability >= GOOD_MATCH_LEVEL) {
        matchedCount++;
      }
    });

    return { name: disease.name, logScore: logScore, matchedCount: matchedCount };
  });

  const maxLog = Math.max.apply(null, scored.map(function (item) { return item.logScore; }));
  let total = 0;
  scored.forEach(function (item) {
    item.weight = Math.exp(item.logScore - maxLog);
    total += item.weight;
  });
  scored.forEach(function (item) {
    item.percent = total > 0 ? (item.weight / total) * 100 : 0;
  });

  scored.sort(function (a, b) {
    return b.percent - a.percent;
  });

  return scored;
}


/* ================= 6. RESULT PAGE ================= */
function setupResultPage() {
  const resultCard = document.getElementById("resultCard");
  const noResult = document.getElementById("noResult");

  if (!resultCard || !noResult) return;

  const saved = getLastResult();

  if (!saved || typeof DISEASE_INFO === "undefined" || typeof SYMPTOMS === "undefined") {
    resultCard.hidden = true;
    noResult.hidden = false;
    return;
  }

  showResultOnPage(saved);

  const printBtn = document.getElementById("printBtn");
  if (printBtn) {
    printBtn.addEventListener("click", function () {
      window.print();
    });
  }
}

function getLastResult() {
  try {
    const raw = localStorage.getItem("tomatoguard_last_result");
    if (!raw) return null;

    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.matches) || data.matches.length === 0) {
      return null;
    }
    return data;
  } catch (error) {
    return null;
  }
}

function showResultOnPage(result) {
  const top = result.matches[0];
  const info = DISEASE_INFO[top.name];

  const safeInfo = info || {
    status: "disease",
    statusLabel: "Result",
    description: "No extra information is available for this result yet.",
    symptoms: [],
    causes: [],
    prevention: [],
    care: []
  };

  const isHealthy = safeInfo.status === "healthy";

  document.getElementById("diseaseName").textContent = top.name;

  const badge = document.getElementById("statusBadge");
  badge.textContent = safeInfo.statusLabel;
  badge.classList.toggle("status-badge--healthy", isHealthy);
  badge.classList.toggle("status-badge--pest", safeInfo.status === "pest");

  document.getElementById("confidenceValue").textContent = Number(top.percent).toFixed(1) + "%";
  document.getElementById("confidenceBar").style.width = top.percent + "%";

  document.getElementById("diseaseDescription").textContent = safeInfo.description;

  const dateText = new Date(result.date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  document.getElementById("analysisDate").textContent = dateText;

  const selectedLabels = (result.selectedSymptoms || []).map(function (id) {
    const found = SYMPTOMS.find(function (symptom) {
      return symptom.id === id;
    });
    return found ? found.label : id;
  });
  fillList("selectedSymptoms", selectedLabels);

  fillOtherMatches(result.matches.slice(1));

  fillList("symptomsList", safeInfo.symptoms);
  fillList("causesList", safeInfo.causes);
  fillList("preventionList", safeInfo.prevention);
  fillList("careList", safeInfo.care);
}

function fillList(elementId, items) {
  const list = document.getElementById(elementId);
  if (!list) return;
  list.innerHTML = "";

  (items || []).forEach(function (text) {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  });
}

function fillOtherMatches(matches) {
  const box = document.getElementById("otherMatches");
  if (!box) return;
  box.innerHTML = "";

  (matches || []).forEach(function (match) {
    const row = document.createElement("div");
    row.className = "other-match";

    const name = document.createElement("span");
    name.className = "other-match__name";
    name.textContent = match.name;

    const percent = document.createElement("span");
    percent.className = "other-match__percent";
    percent.textContent = Number(match.percent).toFixed(1) + "%";

    row.appendChild(name);
    row.appendChild(percent);
    box.appendChild(row);
  });
}


/* ================= 7. DISEASE INFORMATION PAGE ================= */
function setupDiseasesPage() {
  const grid = document.getElementById("diseaseGrid");
  const filterBar = document.getElementById("filterBar");
  const modal = document.getElementById("diseaseModal");

  if (!grid || !filterBar || !modal) return;

  if (typeof DISEASE_INFO === "undefined") {
    grid.innerHTML =
      '<p class="disease-grid__loading">Could not load disease data. Please check that data.js is linked before script.js.</p>';
    return;
  }

  const modalBox = modal.querySelector(".modal__box");
  const closeBtn = document.getElementById("modalClose");
  const overlay = document.getElementById("modalOverlay");

  const ICONS = { disease: "🍂", pest: "🕷️", healthy: "🌿" };
  const TAG_NAMES = { disease: "Disease", pest: "Pest", healthy: "Healthy" };

  let lastClickedCard = null;

  renderCards("all");

  filterBar.addEventListener("click", function (event) {
    const button = event.target.closest(".filter-btn");
    if (!button) return;

    filterBar.querySelectorAll(".filter-btn").forEach(function (item) {
      item.classList.remove("active");
    });
    button.classList.add("active");

    renderCards(button.dataset.filter);
  });

  closeBtn.addEventListener("click", closeModal);
  overlay.addEventListener("click", closeModal);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !modal.hidden) {
      closeModal();
    }
  });

  function renderCards(filter) {
    grid.innerHTML = "";

    const names = Object.keys(DISEASE_INFO).filter(function (name) {
      return filter === "all" || DISEASE_INFO[name].status === filter;
    });

    if (names.length === 0) {
      grid.innerHTML = '<p class="disease-grid__empty">No items found.</p>';
      return;
    }

    names.forEach(function (name) {
      const info = DISEASE_INFO[name];

      const card = document.createElement("button");
      card.type = "button";
      card.className = "disease-card";

      const icon = document.createElement("div");
      icon.className = "disease-card__icon";
      icon.textContent = ICONS[info.status] || "🍅";

      const tag = document.createElement("span");
      tag.className = "tag tag--" + info.status;
      tag.textContent = TAG_NAMES[info.status] || "Info";

      const title = document.createElement("h3");
      title.className = "disease-card__name";
      title.textContent = name;

      const desc = document.createElement("p");
      desc.className = "disease-card__desc";
      desc.textContent = info.description;

      const link = document.createElement("span");
      link.className = "disease-card__link";
      link.textContent = "View Details →";

      card.appendChild(icon);
      card.appendChild(tag);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(link);

      card.addEventListener("click", function () {
        openModal(name, card);
      });

      grid.appendChild(card);
    });
  }

  function openModal(name, card) {
    const info = DISEASE_INFO[name];
    lastClickedCard = card;

    document.getElementById("modalTitle").textContent = name;
    document.getElementById("modalDescription").textContent = info.description;

    const status = document.getElementById("modalStatus");
    status.textContent = info.statusLabel;
    status.classList.toggle("status-badge--healthy", info.status === "healthy");
    status.classList.toggle("status-badge--pest", info.status === "pest");

    fillList("modalSymptoms", info.symptoms);
    fillList("modalCauses", info.causes);
    fillList("modalPrevention", info.prevention);
    fillList("modalCare", info.care);

    modal.hidden = false;
    document.body.classList.add("modal-open");
    modalBox.scrollTop = 0;
    closeBtn.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("modal-open");

    if (lastClickedCard) {
      lastClickedCard.focus();
    }
  }
}


/* ================= 8. HISTORY (localStorage) ================= */
const HISTORY_KEY = "tomatoguard_history";
const MAX_HISTORY = 50;

function getHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];

    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];
  }
}

function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
  } catch (error) {
    showToast("Storage quota full or unavailable.");
  }
}

function addToHistory(selectedIds, matches) {
  const top = matches[0];
  const info = typeof DISEASE_INFO !== "undefined" ? DISEASE_INFO[top.name] : null;

  const list = getHistory();
  list.unshift({
    id: Date.now(),
    date: new Date().toISOString(),
    result: top.name,
    percent: top.percent,
    symptomCount: selectedIds.length,
    status: info ? info.status : "disease"
  });
  saveHistory(list);
}

function showToast(message) {
  let toast = document.getElementById("toast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(function () {
    toast.classList.remove("show");
  }, 2500);
}


/* ================= 9. HISTORY PAGE ================= */
function setupHistoryPage() {
  const body = document.getElementById("historyBody");
  const content = document.getElementById("historyContent");
  const emptyBox = document.getElementById("historyEmpty");
  const clearBtn = document.getElementById("clearHistoryBtn");
  const demoBtn = document.getElementById("addDemoBtn");

  if (!body || !content || !emptyBox) return;

  const STATUS_TEXT = { disease: "Detected", pest: "Pest", healthy: "Healthy" };

  renderHistory();

  clearBtn.addEventListener("click", function () {
    if (getHistory().length === 0) {
      showToast("History is already empty.");
      return;
    }

    if (confirm("Are you sure you want to clear all history?")) {
      saveHistory([]);
      renderHistory();
      showToast("History cleared.");
    }
  });

  demoBtn.addEventListener("click", function () {
    const list = getHistory();

    const alreadyAdded = list.some(function (item) {
      return item.demo === true;
    });
    if (alreadyAdded) {
      showToast("Demo records are already added.");
      return;
    }

    saveHistory(list.concat(createDemoRecords()));
    renderHistory();
    showToast("Demo records added.");
  });

  function renderHistory() {
    const list = getHistory().sort(function (a, b) {
      return new Date(b.date) - new Date(a.date);
    });

    updateStats(list);

    if (list.length === 0) {
      content.hidden = true;
      emptyBox.hidden = false;
      return;
    }

    content.hidden = false;
    emptyBox.hidden = true;
    body.innerHTML = "";

    list.forEach(function (item, index) {
      body.appendChild(createRow(item, index + 1));
    });
  }

  function createRow(item, number) {
    const row = document.createElement("tr");

    row.appendChild(createCell(number));
    row.appendChild(createCell(formatDate(item.date)));

    const nameCell = createCell(item.result);
    nameCell.className = "history-table__name";
    row.appendChild(nameCell);

    const percentCell = createCell(Number(item.percent).toFixed(1) + "%");
    percentCell.className = "history-table__percent";
    row.appendChild(percentCell);

    row.appendChild(createCell(item.symptomCount));

    const statusCell = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "status-pill status-pill--" + (item.status === "disease" ? "detected" : item.status);
    pill.textContent = STATUS_TEXT[item.status] || "Detected";
    statusCell.appendChild(pill);
    row.appendChild(statusCell);

    return row;
  }

  function createCell(text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    return cell;
  }

  function formatDate(isoString) {
    return new Date(isoString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function updateStats(list) {
    const healthyCount = list.filter(function (item) {
      return item.status === "healthy";
    }).length;

    document.getElementById("statTotal").textContent = list.length;
    document.getElementById("statHealthy").textContent = healthyCount;
    document.getElementById("statDiseases").textContent = list.length - healthyCount;
  }

  function createDemoRecords() {
    const samples = [
      { result: "Early Blight",    percent: 96.8, symptomCount: 4, status: "disease", daysAgo: 2 },
      { result: "Healthy",         percent: 98.2, symptomCount: 2, status: "healthy", daysAgo: 3 },
      { result: "Late Blight",     percent: 91.4, symptomCount: 5, status: "disease", daysAgo: 5 },
      { result: "Spider Mites",    percent: 99.1, symptomCount: 3, status: "pest",    daysAgo: 7 },
      { result: "Bacterial Spot",  percent: 84.6, symptomCount: 4, status: "disease", daysAgo: 9 }
    ];

    return samples.map(function (sample, index) {
      const date = new Date();
      date.setDate(date.getDate() - sample.daysAgo);

      return {
        id: Date.now() + index,
        date: date.toISOString(),
        result: sample.result,
        percent: sample.percent,
        symptomCount: sample.symptomCount,
        status: sample.status,
        demo: true
      };
    });
  }
}