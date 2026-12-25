(() => {
  const header = document.querySelector(".ods-header");
  const menuBtn = header?.querySelector(".ods-header__menu-button");
  const panel = header?.querySelector(".ods-header__panel");
  const backdrop = header?.querySelector(".ods-header__backdrop");

  const closeIconMarkup = `<svg class="ods-header__close-icon" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false"><path d="M1.414 1.414L18.586 18.586" stroke="currentColor" stroke-width="2"></path><path d="M18.586 1.414L1.414 18.586" stroke="currentColor" stroke-width="2"></path></svg>`;
  const barsIconMarkup = `<span class="ods-header__bars" aria-hidden="true"><span class="ods-header__bar-line"></span><span class="ods-header__bar-line"></span><span class="ods-header__bar-line"></span></span>`;
  const HEART_ICON = `<svg class="site-bookmark-toggle__icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="site-bookmark-toggle__heart" d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>`;

  if (header && menuBtn && panel) {
    let isOpen = false;

    const placeBackdrop = () => {
      if (!backdrop || !isOpen) return;
      backdrop.style.top = `${panel.getBoundingClientRect().bottom}px`;
    };

    const setMenuOpen = (nextOpen, restoreFocus = false) => {
      isOpen = nextOpen;
      header.classList.toggle("ods-header--open", isOpen);
      menuBtn.setAttribute("aria-expanded", String(isOpen));
      menuBtn.setAttribute("aria-label", isOpen ? "メニューを閉じる" : "メニューを開く");
      menuBtn.innerHTML = isOpen ? closeIconMarkup : barsIconMarkup;
      document.body.style.overflow = isOpen ? "hidden" : "";
      if (isOpen) {
        requestAnimationFrame(placeBackdrop);
      } else if (restoreFocus) {
        menuBtn.focus();
      }
    };

    menuBtn.addEventListener("click", () => setMenuOpen(!isOpen, isOpen));
    backdrop?.addEventListener("click", () => setMenuOpen(false, true));
    panel.addEventListener("click", (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("a[href]")) {
        setMenuOpen(false, false);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (isOpen && event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false, true);
      }
    });
    window.addEventListener("resize", () => {
      if (isOpen && window.matchMedia("(width >= 769px)").matches) {
        setMenuOpen(false, false);
      } else {
        placeBackdrop();
      }
    });
  }

  const BOOKMARKS_KEY = "dev-pulse-bookmarks-v1";
  const ARTICLE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
  const memoryIds = [];
  let storageAvailable = null;

  const canUseLocalStorage = () => {
    if (storageAvailable !== null) return storageAvailable;
    try {
      const storage = window.localStorage;
      const probe = "__devPulseBookmarksProbe";
      storage.setItem(probe, "1");
      storage.removeItem(probe);
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    return storageAvailable;
  };

  const normalizeIds = (rawList) => {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const out = [];
    for (const item of rawList) {
      if (typeof item === "string" && ARTICLE_ID_RE.test(item) && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  };

  const readBookmarkIds = () => {
    if (!canUseLocalStorage()) return [...memoryIds];
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      if (!raw) return [];
      return normalizeIds(JSON.parse(raw));
    } catch {
      return [];
    }
  };

  const writeBookmarkIds = (ids) => {
    const next = normalizeIds(ids);
    if (!canUseLocalStorage()) {
      memoryIds.splice(0, memoryIds.length, ...next);
      return next;
    }
    try {
      window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
    } catch {
      memoryIds.splice(0, memoryIds.length, ...next);
    }
    return next;
  };

  const isSaved = (id) => readBookmarkIds().includes(id);

  const toggleBookmarkId = (id) => {
    if (!ARTICLE_ID_RE.test(id)) return false;
    const current = readBookmarkIds();
    const exists = current.includes(id);
    const next = exists ? current.filter((x) => x !== id) : [...current, id];
    writeBookmarkIds(next);
    return !exists;
  };

  const updateCountIndicators = () => {
    const count = readBookmarkIds().length;
    document.querySelectorAll("[data-bookmark-count]").forEach((el) => {
      if (count > 0) {
        el.hidden = false;
        el.textContent = String(count);
        el.setAttribute("aria-label", `お気に入り ${count}件`);
      } else {
        el.hidden = true;
        el.textContent = "";
        el.removeAttribute("aria-label");
      }
    });
  };

  const bookmarksPageHref = () => {
    const headerLink = document.querySelector('.ods-header__link[href$="bookmarks.html"]');
    const href = headerLink?.getAttribute("href");
    return href || "./bookmarks.html";
  };

  let toastTimer = null;
  let toastEl = null;
  let syncBackToTopToastOffset = () => {};
  let refreshCardReveal = () => {};

  const ensureToast = () => {
    if (toastEl instanceof HTMLElement) return toastEl;
    toastEl = document.createElement("div");
    toastEl.className = "site-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    toastEl.setAttribute("aria-atomic", "true");
    toastEl.hidden = true;
    document.body.appendChild(toastEl);
    return toastEl;
  };

  const hideToast = () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl instanceof HTMLElement) {
      toastEl.classList.remove("is-visible");
      toastEl.hidden = true;
      toastEl.replaceChildren();
    }
    syncBackToTopToastOffset();
  };

  const showToast = ({ message, showLink = false }) => {
    const el = ensureToast();
    el.replaceChildren();

    const inner = document.createElement("div");
    inner.className = "site-toast__inner";

    const text = document.createElement("p");
    text.className = "site-toast__message";
    text.textContent = message;
    inner.appendChild(text);

    const actions = document.createElement("div");
    actions.className = "site-toast__actions";

    if (showLink) {
      const link = document.createElement("a");
      link.className = "ods-link site-toast__link";
      link.href = bookmarksPageHref();
      link.textContent = "一覧を見る";
      actions.appendChild(link);
    }

    const closeBtn = document.createElement("button");
    closeBtn.className = "site-toast__close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "通知を閉じる");
    closeBtn.textContent = "閉じる";
    closeBtn.addEventListener("click", hideToast);
    actions.appendChild(closeBtn);

    inner.appendChild(actions);
    el.appendChild(inner);
    el.hidden = false;
    el.classList.remove("is-visible");
    void el.offsetWidth;
    requestAnimationFrame(() => {
      el.classList.add("is-visible");
      syncBackToTopToastOffset();
    });

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      hideToast();
    }, 4000);
  };

  const syncToggleButton = (btn) => {
    const id = btn.getAttribute("data-bookmark-toggle");
    if (!id) return;
    const saved = isSaved(id);
    const label = saved ? "お気に入りから外す" : "お気に入りに追加";
    btn.setAttribute("aria-pressed", saved ? "true" : "false");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  };

  const syncAllToggles = () => {
    document.querySelectorAll("[data-bookmark-toggle]").forEach(syncToggleButton);
  };

  const esc = (str) =>
    String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");

  const bookmarksRoot = document.querySelector("[data-bookmarks-root]");

  const renderBookmarksPage = async () => {
    if (!(bookmarksRoot instanceof HTMLElement)) return;
    const statusEl = bookmarksRoot.querySelector("[data-bookmarks-status]");
    const emptyEl = bookmarksRoot.querySelector("[data-bookmarks-empty]");
    const listEl = bookmarksRoot.querySelector("[data-bookmarks-list]");
    const articlesSrc = bookmarksRoot.getAttribute("data-articles-src") || "./data/articles.json";

    const showStatus = (message) => {
      if (statusEl instanceof HTMLElement) {
        statusEl.hidden = false;
        statusEl.textContent = message;
      }
      if (emptyEl instanceof HTMLElement) emptyEl.hidden = true;
      if (listEl instanceof HTMLElement) {
        listEl.hidden = true;
        listEl.replaceChildren();
      }
    };

    showStatus("お気に入りを読み込んでいます。");

    let articles = [];
    try {
      const res = await fetch(articlesSrc, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      articles = Array.isArray(json?.articles) ? json.articles : [];
    } catch {
      showStatus("お気に入りの一覧を読み込めませんでした。時間をおいて再度お試しください。");
      return;
    }

    const byId = new Map();
    for (const article of articles) {
      if (article && typeof article.id === "string" && ARTICLE_ID_RE.test(article.id)) {
        byId.set(article.id, article);
      }
    }

    const savedIds = readBookmarkIds();
    const matched = savedIds.map((id) => byId.get(id)).filter(Boolean);
    matched.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));

    if (statusEl instanceof HTMLElement) statusEl.hidden = true;

    if (matched.length === 0) {
      if (listEl instanceof HTMLElement) {
        listEl.hidden = true;
        listEl.replaceChildren();
      }
      if (emptyEl instanceof HTMLElement) emptyEl.hidden = false;
      return;
    }

    if (emptyEl instanceof HTMLElement) emptyEl.hidden = true;
    if (!(listEl instanceof HTMLElement)) return;
    listEl.hidden = false;
    listEl.replaceChildren();

    for (const article of matched) {
      const li = document.createElement("li");
      const card = document.createElement("article");
      card.className = "ods-card site-bookmark-card";
      card.setAttribute("data-article-id", article.id);

      const head = document.createElement("div");
      head.className = "site-article-card__head";

      const meta = document.createElement("p");
      meta.className = "site-bookmark-card__meta";
      meta.textContent = article.date ? `${article.date}号` : "";

      const bookmarkBtn = document.createElement("button");
      bookmarkBtn.className = "site-bookmark-toggle";
      bookmarkBtn.type = "button";
      bookmarkBtn.setAttribute("data-bookmark-toggle", article.id);
      bookmarkBtn.innerHTML = HEART_ICON;
      syncToggleButton(bookmarkBtn);
      head.append(meta, bookmarkBtn);

      const title = document.createElement("h2");
      title.className = "ods-heading ods-heading--3";
      const link = document.createElement("a");
      link.className = "ods-link";
      link.href = typeof article.url === "string" && article.url ? article.url : `./issues/${article.date}.html#article-${article.id}`;
      link.textContent = article.title ?? "";
      title.appendChild(link);

      const summary = document.createElement("p");
      summary.className = "site-bookmark-card__summary";
      summary.textContent = article.summary ?? "";

      card.append(head, title, summary);

      const tags = document.createElement("p");
      tags.className = "site-category-tags";
      if (article.pillar && article.pillarLabel) {
        const tag = document.createElement("a");
        tag.className = "site-category-tag";
        tag.href = `./articles.html?category=${encodeURIComponent(article.pillar)}`;
        tag.textContent = article.pillarLabel;
        tags.appendChild(tag);
      }
      if (article.subcategoryId && article.subcategoryLabel) {
        const tag = document.createElement("a");
        tag.className = "site-category-tag";
        tag.href = `./articles.html?category=${encodeURIComponent(article.subcategoryId)}`;
        tag.textContent = article.subcategoryLabel;
        tags.appendChild(tag);
      }
      if (tags.childNodes.length) card.appendChild(tags);

      li.appendChild(card);
      listEl.appendChild(li);
    }
  };

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const toggleBtn = target.closest("[data-bookmark-toggle]");
    if (toggleBtn instanceof HTMLButtonElement) {
      const id = toggleBtn.getAttribute("data-bookmark-toggle");
      if (!id) return;
      const nextSaved = toggleBookmarkId(id);
      syncAllToggles();
      updateCountIndicators();
      showToast({
        message: nextSaved ? "お気に入りに追加しました" : "お気に入りから外しました",
        showLink: nextSaved,
      });
      if (bookmarksRoot) renderBookmarksPage().then(() => refreshCardReveal());
      return;
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== BOOKMARKS_KEY) return;
    syncAllToggles();
    updateCountIndicators();
    if (bookmarksRoot) renderBookmarksPage().then(() => refreshCardReveal());
  });

  const articlesRoot = document.querySelector("[data-articles-root]");

  const articlesPageHref = (categoryId, query = "") => {
    const params = new URLSearchParams();
    const q = String(query ?? "");
    if (q.trim()) {
      params.set("q", q);
    } else if (categoryId) {
      params.set("category", categoryId);
    }
    const qs = params.toString();
    return qs ? `articles.html?${qs}` : "articles.html";
  };

  const normalizeSearchText = (value) => String(value ?? "").normalize("NFKC").toLowerCase();

  const splitSearchTerms = (query) =>
    normalizeSearchText(query)
      .split(/[\s\u3000]+/u)
      .filter(Boolean);

  const queryForUrl = (query) => {
    const value = String(query ?? "");
    return value.trim() ? value : "";
  };

  const isSearchActive = (query) => splitSearchTerms(query).length > 0;

  const renderArticlesPage = () => {
    if (!(articlesRoot instanceof HTMLElement)) return;
    const filtersEl = articlesRoot.querySelector("[data-articles-filters]");
    const countEl = articlesRoot.querySelector("[data-articles-count]");
    const statusEl = articlesRoot.querySelector("[data-articles-status]");
    const listEl = articlesRoot.querySelector("[data-articles-list]");
    const loadMoreBtn = articlesRoot.querySelector("[data-articles-load-more]");
    const loadMoreWrap = articlesRoot.querySelector("[data-articles-load-more-wrap]");
    const searchForm = articlesRoot.querySelector("[data-articles-search]");
    const searchInput = articlesRoot.querySelector("[data-articles-search-input]");
    const searchClearBtn = articlesRoot.querySelector("[data-articles-search-clear]");
    const emptyEl = articlesRoot.querySelector("[data-articles-empty]");
    const emptyClearBtn = articlesRoot.querySelector("[data-articles-empty-clear]");
    const ARTICLES_PAGE_SIZE = 24;
    let visibleLimit = ARTICLES_PAGE_SIZE;
    let selectedCategory = "";
    let searchQuery = "";

    const items = () =>
      listEl instanceof HTMLElement
        ? [...listEl.querySelectorAll("[data-article-item]")].filter((el) => el instanceof HTMLElement)
        : [];

    const validIds = new Set();
    if (filtersEl instanceof HTMLElement) {
      filtersEl.querySelectorAll("[data-category-filter]").forEach((btn) => {
        const id = btn.getAttribute("data-category-filter") || "";
        if (id) validIds.add(id);
      });
    }

    const setLoadMoreVisible = (visible, remaining = 0) => {
      if (loadMoreBtn instanceof HTMLButtonElement) {
        loadMoreBtn.hidden = !visible;
        if (visible) loadMoreBtn.textContent = `もっと見る（残り ${remaining} 件）`;
      }
      if (loadMoreWrap instanceof HTMLElement) loadMoreWrap.hidden = !visible;
    };

    const applyArticlesPaging = (matchedItems) => {
      matchedItems.forEach((li, index) => {
        li.hidden = index >= visibleLimit;
      });
      const remaining = Math.max(0, matchedItems.length - visibleLimit);
      setLoadMoreVisible(remaining > 0, remaining);
    };

    const showStatus = (message) => {
      if (statusEl instanceof HTMLElement) {
        statusEl.hidden = false;
        statusEl.textContent = message;
      }
    };

    const readRequestedCategory = () => {
      const raw = new URLSearchParams(location.search).get("category");
      if (raw === null || raw === "") return { id: "", unknown: false };
      if (validIds.has(raw)) return { id: raw, unknown: false };
      return { id: "", unknown: true, raw };
    };

    const readRequestedQuery = () => new URLSearchParams(location.search).get("q") ?? "";

    const itemMatchesQuery = (item, terms) => {
      if (terms.length === 0) return true;
      const haystack = normalizeSearchText(item.getAttribute("data-search") || item.textContent || "");
      return terms.every((term) => haystack.includes(term));
    };

    const syncSearchClearButton = () => {
      if (!(searchClearBtn instanceof HTMLButtonElement) || !(searchInput instanceof HTMLInputElement)) return;
      searchClearBtn.hidden = searchInput.value.length === 0;
    };

    const setEmptyStateVisible = (visible) => {
      if (emptyEl instanceof HTMLElement) emptyEl.hidden = !visible;
    };

    const revealFilteredCards = () => {
      refreshCardReveal();
      requestAnimationFrame(() => {
        refreshCardReveal();
        const viewportH = window.innerHeight || 0;
        document.querySelectorAll(".site-article-card, .article-card").forEach((card) => {
          if (!(card instanceof HTMLElement)) return;
          if (card.closest("[hidden]")) return;
          if (!card.classList.contains("is-card-pending")) return;
          const rect = card.getBoundingClientRect();
          if (rect.bottom > 0 && rect.top < viewportH) {
            card.classList.remove("is-card-pending", "is-card-revealing");
            card.style.removeProperty("opacity");
            card.style.removeProperty("transform");
          }
        });
      });
    };

    const syncSearchChrome = (searching) => {
      articlesRoot.classList.toggle("is-searching", searching);
      if (filtersEl instanceof HTMLElement) filtersEl.hidden = searching;
      if (emptyClearBtn instanceof HTMLButtonElement) {
        emptyClearBtn.textContent = searching ? "検索をクリア" : "条件をクリア";
      }
    };

    const applyFilter = (categoryId, { unknown = false, unknownRaw = "", query = searchQuery } = {}) => {
      visibleLimit = ARTICLES_PAGE_SIZE;
      const selected = categoryId && validIds.has(categoryId) ? categoryId : "";
      selectedCategory = selected;
      searchQuery = String(query ?? "");
      const terms = splitSearchTerms(searchQuery);
      const searching = terms.length > 0;
      syncSearchChrome(searching);
      if (filtersEl instanceof HTMLElement) {
        filtersEl.querySelectorAll("[data-category-filter]").forEach((btn) => {
          if (!(btn instanceof HTMLButtonElement)) return;
          const id = btn.getAttribute("data-category-filter") || "";
          btn.setAttribute("aria-pressed", id === selected ? "true" : "false");
        });
      }

      const allItems = items();
      const matched = [];
      for (const item of allItems) {
        const pillar = item.getAttribute("data-pillar") || "";
        const subcategory = item.getAttribute("data-subcategory") || "";
        const categoryOk = searching || !selected || pillar === selected || subcategory === selected;
        const queryOk = itemMatchesQuery(item, terms);
        if (categoryOk && queryOk) {
          matched.push(item);
        } else {
          item.hidden = true;
        }
      }

      if (countEl instanceof HTMLElement) {
        countEl.textContent = `${matched.length}件の記事`;
      }

      const hasActiveFilters = Boolean(selected) || searching;
      if (unknown && !searching) {
        showStatus(`指定されたカテゴリ「${unknownRaw}」は見つからなかったため、すべての記事を表示しています。`);
        setEmptyStateVisible(false);
      } else if (matched.length === 0 && hasActiveFilters) {
        if (statusEl instanceof HTMLElement) {
          statusEl.hidden = true;
          statusEl.textContent = "";
        }
        setEmptyStateVisible(true);
      } else if (matched.length === 0) {
        showStatus("公開中の記事はありません。");
        setEmptyStateVisible(false);
      } else if (statusEl instanceof HTMLElement) {
        statusEl.hidden = true;
        statusEl.textContent = "";
        setEmptyStateVisible(false);
      } else {
        setEmptyStateVisible(false);
      }

      if (!(listEl instanceof HTMLElement)) {
        setLoadMoreVisible(false);
        return;
      }
      listEl.hidden = matched.length === 0 && hasActiveFilters;
      applyArticlesPaging(matched);
      revealFilteredCards();
    };

    const writeArticlesUrl = (categoryId, query, mode) => {
      const next = articlesPageHref(categoryId, queryForUrl(query));
      const current = `${location.pathname.split("/").pop() || "articles.html"}${location.search}`;
      if (current !== next) {
        const state = { category: categoryId || "", q: queryForUrl(query) };
        if (mode === "replace") history.replaceState(state, "", next);
        else history.pushState(state, "", next);
      }
    };

    const applySearchQuery = (query, { syncInput = false } = {}) => {
      searchQuery = String(query ?? "");
      if (syncInput && searchInput instanceof HTMLInputElement) searchInput.value = searchQuery;
      syncSearchClearButton();
    };

    const syncFromLocation = (mode = "none") => {
      const requested = readRequestedCategory();
      const requestedQuery = readRequestedQuery();
      applySearchQuery(requestedQuery, { syncInput: true });
      applyFilter(requested.id, {
        unknown: requested.unknown,
        unknownRaw: requested.raw || "",
        query: requestedQuery,
      });
      if (mode !== "none") {
        const nextCategory = requested.unknown ? "" : requested.id;
        writeArticlesUrl(nextCategory, requestedQuery, "replace");
      }
    };

    if (searchForm instanceof HTMLFormElement) {
      searchForm.hidden = false;
      searchForm.addEventListener("submit", (event) => {
        event.preventDefault();
      });
    }

    if (searchInput instanceof HTMLInputElement) {
      searchInput.addEventListener("input", () => {
        applySearchQuery(searchInput.value);
        writeArticlesUrl(selectedCategory, searchQuery, "replace");
        applyFilter(selectedCategory, { query: searchQuery });
      });
    }

    if (searchClearBtn instanceof HTMLButtonElement) {
      searchClearBtn.addEventListener("click", () => {
        applySearchQuery("", { syncInput: true });
        writeArticlesUrl(selectedCategory, "", "replace");
        applyFilter(selectedCategory, { query: "" });
        if (searchInput instanceof HTMLInputElement) searchInput.focus();
      });
    }

    if (emptyClearBtn instanceof HTMLButtonElement) {
      emptyClearBtn.addEventListener("click", () => {
        const searching = isSearchActive(searchQuery);
        applySearchQuery("", { syncInput: true });
        if (searching) {
          writeArticlesUrl(selectedCategory, "", "replace");
          applyFilter(selectedCategory, { query: "" });
        } else {
          writeArticlesUrl("", "", "replace");
          applyFilter("", { query: "" });
        }
        if (searchInput instanceof HTMLInputElement) searchInput.focus();
      });
    }

    if (filtersEl instanceof HTMLElement) {
      filtersEl.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest("[data-category-filter]");
        if (!(btn instanceof HTMLButtonElement)) return;
        const id = btn.getAttribute("data-category-filter") || "";
        writeArticlesUrl(id, searchQuery, "push");
        applyFilter(id, { query: searchQuery });
      });
    }

    if (loadMoreBtn instanceof HTMLButtonElement) {
      loadMoreBtn.addEventListener("click", () => {
        visibleLimit += ARTICLES_PAGE_SIZE;
        const terms = splitSearchTerms(searchQuery);
        const searching = terms.length > 0;
        const matched = items().filter((item) => {
          const pillar = item.getAttribute("data-pillar") || "";
          const subcategory = item.getAttribute("data-subcategory") || "";
          const categoryOk = searching || !selectedCategory || pillar === selectedCategory || subcategory === selectedCategory;
          return categoryOk && itemMatchesQuery(item, terms);
        });
        applyArticlesPaging(matched);
        revealFilteredCards();
      });
    }

    window.addEventListener("popstate", () => {
      if (!articlesRoot.isConnected) return;
      syncFromLocation("none");
    });

    syncFromLocation("replace");
  };

  const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const backToTopBtn = document.querySelector("[data-back-to-top]");
  const BACK_TO_TOP_THRESHOLD = 400;

  const setBackToTopVisible = (visible) => {
    if (!(backToTopBtn instanceof HTMLButtonElement)) return;
    if (visible) {
      backToTopBtn.hidden = false;
      backToTopBtn.inert = false;
    } else {
      if (document.activeElement === backToTopBtn) {
        const skip = document.querySelector(".site-skip-link");
        if (skip instanceof HTMLElement) skip.focus();
      }
      backToTopBtn.hidden = true;
      backToTopBtn.inert = true;
    }
  };

  syncBackToTopToastOffset = () => {
    if (!(backToTopBtn instanceof HTMLButtonElement)) return;
    const toastVisible = toastEl instanceof HTMLElement && !toastEl.hidden;
    backToTopBtn.classList.toggle("site-back-to-top--toast", toastVisible);
    if (toastVisible) {
      const height = Math.ceil(toastEl.getBoundingClientRect().height);
      backToTopBtn.style.setProperty("--site-toast-offset", `${height}px`);
    } else {
      backToTopBtn.style.removeProperty("--site-toast-offset");
    }
  };

  const updateBackToTop = () => {
    setBackToTopVisible(window.scrollY >= BACK_TO_TOP_THRESHOLD);
    syncBackToTopToastOffset();
  };

  if (backToTopBtn instanceof HTMLButtonElement) {
    backToTopBtn.addEventListener("click", () => {
      const reduce = prefersReducedMotion();
      window.scrollTo({ top: 0, left: 0, behavior: reduce ? "auto" : "smooth" });
      const main = document.getElementById("main");
      if (main instanceof HTMLElement) {
        if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
        main.focus({ preventScroll: true });
      }
    });
    window.addEventListener("scroll", updateBackToTop, { passive: true });
    window.addEventListener("resize", syncBackToTopToastOffset);
    updateBackToTop();
  }

  const CARD_SELECTOR = ".article-card, .site-article-card, .site-bookmark-card, .ods-list__date-item";
  let cardRevealObserver = null;
  let cardRevealSafetyTimer = null;
  const revealedCards = new WeakSet();

  const collectCards = () =>
    [...document.querySelectorAll(CARD_SELECTOR)].filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.closest("[hidden]")) return false;
      return true;
    });

  const canUseCardReveal = () => typeof IntersectionObserver === "function" && !prefersReducedMotion();

  const clearCardRevealState = (card) => {
    card.classList.remove("is-card-pending", "is-card-revealing");
    card.style.removeProperty("opacity");
    card.style.removeProperty("transform");
  };

  const showCardsImmediately = (cards) => {
    document.documentElement.classList.remove("js-card-reveal");
    for (const card of cards) {
      clearCardRevealState(card);
      revealedCards.add(card);
    }
    document.querySelectorAll(".is-card-pending, .is-card-revealing").forEach((el) => {
      if (el instanceof HTMLElement) clearCardRevealState(el);
    });
  };

  const disconnectCardReveal = () => {
    if (cardRevealObserver) {
      cardRevealObserver.disconnect();
      cardRevealObserver = null;
    }
    if (cardRevealSafetyTimer) {
      clearTimeout(cardRevealSafetyTimer);
      cardRevealSafetyTimer = null;
    }
  };

  const revealCard = (card) => {
    if (!(card instanceof HTMLElement)) return;
    revealedCards.add(card);
    card.classList.remove("is-card-pending");
    card.classList.add("is-card-revealing");
    const finish = () => {
      card.classList.remove("is-card-revealing");
      card.removeEventListener("transitionend", onEnd);
    };
    const onEnd = (event) => {
      if (event.target !== card) return;
      if (event.propertyName && event.propertyName !== "opacity" && event.propertyName !== "transform") return;
      finish();
    };
    card.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, 500);
  };

  const revealStuckVisibleCards = () => {
    const viewportH = window.innerHeight || 0;
    for (const card of collectCards()) {
      if (!card.classList.contains("is-card-pending")) continue;
      const rect = card.getBoundingClientRect();
      const inView = rect.bottom > 0 && rect.top < viewportH;
      if (!inView) continue;
      if (cardRevealObserver) cardRevealObserver.unobserve(card);
      revealCard(card);
    }
  };

  refreshCardReveal = () => {
    disconnectCardReveal();
    const cards = collectCards();

    if (!canUseCardReveal() || cards.length === 0) {
      showCardsImmediately(cards);
      return;
    }

    document.documentElement.classList.add("js-card-reveal");

    const viewportH = window.innerHeight || 0;
    const deferred = [];
    for (const card of cards) {
      if (revealedCards.has(card)) {
        clearCardRevealState(card);
        continue;
      }
      const top = card.getBoundingClientRect().top;
      if (top < viewportH * 1.08) {
        revealedCards.add(card);
        clearCardRevealState(card);
      } else {
        card.classList.remove("is-card-revealing");
        card.classList.add("is-card-pending");
        deferred.push(card);
      }
    }

    if (deferred.length === 0) return;

    cardRevealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          if (!(card instanceof HTMLElement)) continue;
          cardRevealObserver?.unobserve(card);
          revealCard(card);
        }
      },
      { root: null, rootMargin: "0px 0px -5% 0px", threshold: 0 }
    );
    for (const card of deferred) cardRevealObserver.observe(card);

    cardRevealSafetyTimer = window.setTimeout(revealStuckVisibleCards, 900);
  };

  window.addEventListener(
    "scroll",
    () => {
      revealStuckVisibleCards();
    },
    { passive: true }
  );

  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => {
    refreshCardReveal();
  });

  const tablist = document.querySelector(".trend-tabs__list");
  if (tablist) {
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      }
      if (focus) tab.focus();
      refreshCardReveal();
    };
    for (const tab of tabs) {
      tab.addEventListener("click", () => select(tab, false));
      tab.addEventListener("keydown", (e) => {
        const i = tabs.indexOf(tab);
        let next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === "Home") next = tabs[0];
        if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(next, true);
        }
      });
    }
  }

  syncAllToggles();
  updateCountIndicators();
  if (bookmarksRoot) {
    renderBookmarksPage().then(() => refreshCardReveal());
  } else if (articlesRoot) {
    renderArticlesPage();
    refreshCardReveal();
  } else {
    refreshCardReveal();
  }
})();
