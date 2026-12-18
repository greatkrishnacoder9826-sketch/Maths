/* Interactive Math Explorer - Client-Side Controller */

(function () {
  const pageType = document.body.dataset.page;
  const gridEl = document.getElementById("mathGrid");
  const searchInput = document.getElementById("searchInput");
  const emptyState = document.getElementById("emptyState");
  const quizToggleBtn = document.getElementById("quizToggle");
  const toastEl = document.getElementById("toast");
  const filterButtons = document.querySelectorAll("[data-filter]");
  const viewButtons = document.querySelectorAll("[data-view]");

  let activeFilter = "all";
  let activeView = "both"; // used on fractions page
  let quizMode = false;
  let toastTimer = null;
  let fullDataset = [];

  const API_ROUTES = {
    cube_roots: "/api/cube-roots",
    squares: "/api/squares",
    square_roots: "/api/square-roots",
    tables: "/api/tables",
    fractions: "/api/fractions",
  };

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2100);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      showToast(`Copied: ${text}`);
    } catch {
      showToast(text);
    }
  }

  async function loadData() {
    const endpoint = API_ROUTES[pageType];
    try {
      if (window.location.protocol.startsWith("http") && endpoint) {
        const res = await fetch(endpoint, { cache: "no-store" });
        if (res.ok) {
          return await res.json();
        }
      }
    } catch {
      // Fallback to Python-generated static data.js
    }
    if (window.PYTHON_MATH_DATA && window.PYTHON_MATH_DATA[pageType]) {
      return window.PYTHON_MATH_DATA[pageType];
    }
    return [];
  }

  function cardHue(index, total, offset = 0) {
    return Math.round(((index / Math.max(total, 1)) * 310 + offset) % 360);
  }

  function createMathCard(options) {
    const {
      indexLabel,
      badgeText,
      expression,
      answer,
      subText,
      hue,
      isSpecial,
      copyPayload,
      delayMs,
    } = options;

    const card = document.createElement("article");
    card.className = `math-card${isSpecial ? " special" : ""}`;
    card.style.setProperty("--hue", String(hue));
    card.style.animationDelay = `${Math.min(delayMs, 380)}ms`;
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="card-top">
        <span class="card-index">${indexLabel}</span>
        ${badgeText ? `<span class="card-badge">${badgeText}</span>` : ""}
      </div>
      <div class="card-expr">${expression}</div>
      <div class="card-answer-box">
        <div class="card-answer">${answer}</div>
        ${subText ? `<div class="card-sub">${subText}</div>` : ""}
      </div>
    `;

    const handleActivate = () => {
      if (quizMode) {
        card.classList.toggle("revealed");
      } else {
        copyText(copyPayload);
      }
    };

    card.addEventListener("click", handleActivate);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleActivate();
      }
    });

    return card;
  }

  function createTableCard(tableObj, idx, total) {
    const hue = cardHue(idx, total, 260);
    const card = document.createElement("article");
    card.className = "table-card";
    card.style.setProperty("--hue", String(hue));
    card.style.animationDelay = `${Math.min(idx * 18, 360)}ms`;
    card.tabIndex = 0;

    const rowsHtml = tableObj.rows
      .map(
        (r) => `
      <div class="table-row">
        <span class="table-expr">${r.expression}</span>
        <span class="table-res">= ${r.result}</span>
      </div>`
      )
      .join("");

    card.innerHTML = `
      <div class="table-header">
        <span class="table-title">Table of ${tableObj.table_of}</span>
        <span class="card-badge">${tableObj.table_of} × 1..10</span>
      </div>
      <div class="table-rows">${rowsHtml}</div>
    `;

    const copyPayload = tableObj.rows
      .map((r) => `${r.expression} = ${r.result}`)
      .join(" | ");

    const handleActivate = () => {
      if (quizMode) {
        card.classList.toggle("revealed");
      } else {
        copyText(`Table of ${tableObj.table_of}: ${copyPayload}`);
      }
    };

    card.addEventListener("click", handleActivate);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleActivate();
      }
    });

    return card;
  }

  function filterItems(items) {
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();

    return items.filter((item) => {
      if (pageType === "cube_roots") {
        if (activeFilter === "exact" && !item.exact) return false;
        if (activeFilter === "decimal" && item.exact) return false;
        if (!q) return true;
        return (
          String(item.n) === q ||
          String(item.n).includes(q) ||
          item.expression.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q)
        );
      }

      if (pageType === "squares") {
        if (activeFilter === "even" && item.parity !== "Even") return false;
        if (activeFilter === "odd" && item.parity !== "Odd") return false;
        if (!q) return true;
        return (
          String(item.n).includes(q) ||
          String(item.answer).includes(q) ||
          item.expression.toLowerCase().includes(q)
        );
      }

      if (pageType === "square_roots") {
        if (activeFilter === "exact" && !item.exact) return false;
        if (activeFilter === "surd" && item.exact) return false;
        if (!q) return true;
        return (
          String(item.n).includes(q) ||
          item.expression.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q) ||
          item.radical.toLowerCase().includes(q)
        );
      }

      if (pageType === "tables") {
        const n = item.table_of;
        if (activeFilter === "1-10" && (n < 1 || n > 10)) return false;
        if (activeFilter === "11-20" && (n < 11 || n > 20)) return false;
        if (activeFilter === "21-30" && (n < 21 || n > 30)) return false;
        if (!q) return true;
        return (
          String(n) === q ||
          `table of ${n}`.includes(q) ||
          item.rows.some(
            (r) =>
              String(r.result).includes(q) ||
              r.expression.toLowerCase().includes(q)
          )
        );
      }

      if (pageType === "fractions") {
        if (activeFilter === "exact" && !item.terminating) return false;
        if (activeFilter === "repeating" && item.terminating) return false;
        if (!q) return true;
        return (
          item.fraction.toLowerCase().includes(q) ||
          String(item.denominator).includes(q) ||
          item.decimal.toLowerCase().includes(q) ||
          item.percentage.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }

  function render() {
    if (!gridEl) return;
    const filtered = filterItems(fullDataset);
    gridEl.innerHTML = "";

    if (emptyState) {
      emptyState.style.display = filtered.length === 0 ? "block" : "none";
    }

    const total = filtered.length;

    filtered.forEach((item, idx) => {
      if (pageType === "cube_roots") {
        const card = createMathCard({
          indexLabel: `#${item.n}`,
          badgeText: item.exact ? "Perfect Cube" : "Approx",
          expression: `∛${item.n}`,
          answer: `= ${item.answer}`,
          subText: item.exact
            ? `${item.answer}³ = ${item.n}`
            : `8-dec: ${item.precise}`,
          hue: cardHue(item.n, 50, 175),
          isSpecial: item.exact,
          copyPayload: `∛${item.n} = ${item.answer}`,
          delayMs: idx * 14,
        });
        gridEl.appendChild(card);
      } else if (pageType === "squares") {
        const card = createMathCard({
          indexLabel: `#${item.n}`,
          badgeText: item.parity,
          expression: `${item.n}²`,
          answer: `= ${item.answer}`,
          subText: `${item.n} × ${item.n} = ${item.answer}`,
          hue: cardHue(item.n, 50, 15),
          isSpecial: item.n % 10 === 0 || item.n === 25,
          copyPayload: `${item.n}² = ${item.answer}`,
          delayMs: idx * 14,
        });
        gridEl.appendChild(card);
      } else if (pageType === "square_roots") {
        const card = createMathCard({
          indexLabel: `#${item.n}`,
          badgeText: item.exact ? "Perfect Square" : item.radical,
          expression: `√${item.n}`,
          answer: `= ${item.answer}`,
          subText: item.exact
            ? `${item.answer}² = ${item.n}`
            : `Radical: ${item.radical}`,
          hue: cardHue(item.n, 20, 130),
          isSpecial: item.exact,
          copyPayload: `√${item.n} = ${item.answer}`,
          delayMs: idx * 20,
        });
        gridEl.appendChild(card);
      } else if (pageType === "tables") {
        gridEl.appendChild(createTableCard(item, idx, total));
      } else if (pageType === "fractions") {
        let primaryAnswer = `= ${item.decimal}`;
        let subInfo = `${item.percentage}`;
        if (activeView === "percent") {
          primaryAnswer = `= ${item.percentage}`;
          subInfo = `Decimal: ${item.decimal}`;
        } else if (activeView === "both") {
          primaryAnswer = `${item.decimal}`;
          subInfo = `Percent: ${item.percentage}`;
        }

        const card = createMathCard({
          indexLabel: `#${item.denominator}`,
          badgeText: item.terminating ? "Terminating" : "Repeating",
          expression: item.fraction,
          answer: primaryAnswer,
          subText: subInfo,
          hue: cardHue(item.denominator, 50, 35),
          isSpecial: item.terminating,
          copyPayload: `${item.fraction} = ${item.decimal} (${item.percentage})`,
          delayMs: idx * 14,
        });
        gridEl.appendChild(card);
      }
    });
  }

  function wireEvents() {
    if (searchInput) {
      searchInput.addEventListener("input", render);
    }

    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        filterButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.dataset.filter || "all";
        render();
      });
    });

    viewButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        viewButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeView = btn.dataset.view || "both";
        render();
      });
    });

    if (quizToggleBtn) {
      quizToggleBtn.addEventListener("click", () => {
        quizMode = !quizMode;
        document.body.classList.toggle("quiz-mode", quizMode);
        quizToggleBtn.classList.toggle("on", quizMode);
        quizToggleBtn.textContent = quizMode
          ? "Quiz Mode: ON (Tap cards to reveal)"
          : "Quiz Mode: Hide Answers";
        document
          .querySelectorAll(".revealed")
          .forEach((el) => el.classList.remove("revealed"));
      });
    }
  }

  async function init() {
    wireEvents();
    fullDataset = await loadData();
    render();
  }

  init();
})();
