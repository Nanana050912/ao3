// === 配置：在这里填入Supabase 项目信息 ===
// 注意：前端只能使用 anon key，不要使用 service role key！
const SUPABASE_URL = "https://eozxirbonzcpxykczoqv.supabase.co"; 
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvenhpcmJvbnpjcHh5a2N6b3F2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM0MjUzNjIsImV4cCI6MjA3OTAwMTM2Mn0.VQhzGza1RyY0frVlOO2L2Otmo4EBFoR4CwGhWk1HYjM";
const FAVORITE_STORAGE_KEY = "ao3_favorites";
const FAVORITES_TABLE = "favorites";

if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY === "YOUR_PUBLIC_ANON_KEY_HERE") {
  console.warn("请在 app.js 中配置 SUPABASE_ANON_KEY（匿名密钥）");
}

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// === 页面切换 ===
const pages = {
  home: document.getElementById("page-home"),
  list: document.getElementById("page-list"),
  favorites: document.getElementById("page-favorites"),
  about: document.getElementById("page-about"),
};

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const page = btn.dataset.page;
    Object.values(pages).forEach((p) => p.classList.remove("active"));
    pages[page].classList.add("active");
  });
});

// === DOM 引用 ===
const homeFandomsEl = document.getElementById("home-fandoms");
const homeCpsEl = document.getElementById("home-cps");
const homeWorksEl = document.getElementById("home-works");
const listWorksEl = document.getElementById("list-works");
const favoritesListEl = document.getElementById("favorites-list");
const filterFandomEl = document.getElementById("filter-fandom");
const filterKeywordEl = document.getElementById("filter-keyword");
const filterApplyBtn = document.getElementById("filter-apply");
const filterSortEl = document.getElementById("filter-sort");
const filterTagsEl = document.getElementById("filter-tags");

// 详情弹窗
const detailModal = document.getElementById("detail-modal");
const detailCloseBtn = document.getElementById("detail-close");
const detailTitleEl = document.getElementById("detail-title");
const detailAuthorEl = document.getElementById("detail-author");
const detailMetaEl = document.getElementById("detail-meta");
const detailExtraEl = document.getElementById("detail-extra");
const detailTagsEl = document.getElementById("detail-tags");
const detailSummaryEl = document.getElementById("detail-summary");
const detailAo3LinkEl = document.getElementById("detail-ao3-link");
const detailFavoriteBtn = document.getElementById("detail-favorite");
const detailExportBtn = document.getElementById("detail-export");

let currentWork = null;
const favoriteIds = new Set(loadFavoriteIdsFromStorage());

detailCloseBtn.addEventListener("click", () => {
  detailModal.classList.add("hidden");
});
detailModal.addEventListener("click", (e) => {
  if (e.target === detailModal || e.target.classList.contains("modal-backdrop")) {
    detailModal.classList.add("hidden");
  }
});

detailFavoriteBtn.addEventListener("click", async () => {
  if (!currentWork) return;
  detailFavoriteBtn.disabled = true;
  try {
    await toggleFavorite(currentWork);
    await refreshFavoritesSection();
  } catch (err) {
    console.error("同步收藏失败：", err);
    alert("收藏同步失败，请稍后再试。");
  } finally {
    detailFavoriteBtn.disabled = false;
    updateDetailFavoriteButton();
  }
});

detailExportBtn.addEventListener("click", handleExportClick);

function openDetailModal(work) {
  currentWork = work;
  detailTitleEl.textContent = work.title || "（无标题）";
  detailAuthorEl.textContent = work.author_name
    ? `作者：${work.author_name}`
    : "作者：未知";
  const fandomText = (work.fandom || []).join(", ");
  const wordText = work.word_count ? `${work.word_count} 字` : "字数未知";
  detailMetaEl.textContent = `${fandomText || "未知 Fandom"} · ${wordText}`;

  const ratingText = work.rating || "未标注";
  const langText = work.language || "未知语言";
  const chaptersText = work.chapters || "章节信息未知";
  detailExtraEl.textContent = `评分：${ratingText} · 语言：${langText} · 章节：${chaptersText}`;

  const tags = work.tags || [];
  detailTagsEl.textContent = tags.length ? `标签：${tags.join(" / ")}` : "标签：无";

  detailSummaryEl.textContent = work.summary || "暂无简介。";
  detailAo3LinkEl.href = work.ao3_url || "#";
  updateDetailFavoriteButton();

  detailModal.classList.remove("hidden");
}

// === 渲染卡片 ===
function renderWorkCard(work) {
  const card = document.createElement("article");
  card.className = "card";

  const head = document.createElement("div");
  head.className = "card-head";

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = work.title || "（无标题）";

  const favBtn = createFavoriteButton(work);

  const author = document.createElement("div");
  author.className = "card-author";
  author.textContent = work.author_name ? `作者：${work.author_name}` : "作者：未知";

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const fandom = (work.fandom || []).join(", ");
  const word = work.word_count ? `${work.word_count} 字` : "字数未知";
  const rating = work.rating || "未标注";
  meta.textContent = `${fandom || "未知 Fandom"} · ${word} · 评分：${rating}`;

  const tags = document.createElement("div");
  tags.className = "card-tags";
  tags.textContent = (work.tags || []).join(" / ");

  const summary = document.createElement("div");
  summary.className = "card-summary";
  summary.textContent = work.summary || "暂无简介。";

  head.appendChild(title);
  head.appendChild(favBtn);

  card.appendChild(head);
  card.appendChild(author);
  card.appendChild(meta);
  card.appendChild(tags);
  card.appendChild(summary);

  // 点击作者名：跳转到列表页，并按作者名筛选
  author.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!work.author_name) return;
    pages.list.classList.add("active");
    pages.home.classList.remove("active");
    filterKeywordEl.value = work.author_name;
    applyFilters();
  });

  card.addEventListener("click", () => openDetailModal(work));

  return card;
}

// === 加载首页数据 ===
async function loadHome() {
  // 取最近收录的 12 条
  const { data, error } = await client
    .from("fanfics")
    .select("ao3_id, title, summary, tags, fandom, word_count, rating, language, chapters, ao3_url, authors(name)")
    .order("id", { ascending: false })
    .limit(24);

  if (error) {
    console.error("加载首页数据失败：", error);
    homeWorksEl.innerHTML = `<p class="empty-tip">加载失败，请检查 Supabase 配置。</p>`;
    return;
  }

  if (!data || data.length === 0) {
    homeWorksEl.innerHTML = `<p class="empty-tip">暂时没有数据。</p>`;
    return;
  }

  // 展示作品卡片
  homeWorksEl.innerHTML = "";
  data.slice(0, 12).forEach((row) => {
    const work = normalizeWorkRow(row);
    homeWorksEl.appendChild(renderWorkCard(work));
  });

  // 统计热门 fandom（简单计数）
  const fandomCount = {};
  data.forEach((row) => {
    const fandomArr = Array.isArray(row.fandom) ? row.fandom : [];
    fandomArr.forEach((f) => {
      if (!f) return;
      fandomCount[f] = (fandomCount[f] || 0) + 1;
    });
  });

  const topFandoms = Object.entries(fandomCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  homeFandomsEl.innerHTML = "";
  topFandoms.forEach(([name, count]) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = `${name} (${count})`;
    chip.addEventListener("click", () => {
      filterFandomEl.value = name;
      pages.list.classList.add("active");
      pages.home.classList.remove("active");
      applyFilters();
    });
    homeFandomsEl.appendChild(chip);
  });

  // 统计推荐 CP（简单从 tag 中找带 / 的 CP 标签）
  const cpCount = {};
  data.forEach((row) => {
    const tagsArr = Array.isArray(row.tags) ? row.tags : [];
    tagsArr.forEach((t) => {
      if (!t) return;
      // 很粗糙的 CP 识别：包含 "/" 或 "&"
      if (t.includes("/") || t.includes("＆") || t.includes("&")) {
        cpCount[t] = (cpCount[t] || 0) + 1;
      }
    });
  });

  const topCps = Object.entries(cpCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  homeCpsEl.innerHTML = "";
  topCps.forEach(([name, count]) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = `${name} (${count})`;
    chip.addEventListener("click", () => {
      pages.list.classList.add("active");
      pages.home.classList.remove("active");
      filterKeywordEl.value = name;
      applyFilters();
    });
    homeCpsEl.appendChild(chip);
  });
}

// === 列表页 ===
async function loadFilters() {
  const { data, error } = await client
    .from("fanfics")
    .select("fandom, tags")
    .order("id", { ascending: false })
    .limit(200);

  if (error || !data) return;

  const fandomSet = new Set();
  const tagCount = {};
  data.forEach((row) => {
    const fandomArr = Array.isArray(row.fandom) ? row.fandom : [];
    fandomArr.forEach((f) => f && fandomSet.add(f));

    const tagsArr = Array.isArray(row.tags) ? row.tags : [];
    tagsArr.forEach((t) => {
      if (!t) return;
      tagCount[t] = (tagCount[t] || 0) + 1;
    });
  });

  filterFandomEl.innerHTML = `<option value="">全部</option>`;
  Array.from(fandomSet)
    .sort()
    .forEach((fandom) => {
      const opt = document.createElement("option");
      opt.value = fandom;
      opt.textContent = fandom;
      filterFandomEl.appendChild(opt);
    });

  // 热门标签 chips
  const topTags = Object.entries(tagCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  filterTagsEl.innerHTML = "";
  topTags.forEach(([name, count]) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = `${name} (${count})`;
    chip.addEventListener("click", () => {
      filterKeywordEl.value = name;
      applyFilters();
    });
    filterTagsEl.appendChild(chip);
  });
}

async function applyFilters() {
  const fandom = filterFandomEl.value.trim();
  const keyword = filterKeywordEl.value.trim().toLowerCase();
  const sort = filterSortEl.value;

  let query = client
    .from("fanfics")
    .select("ao3_id, title, summary, tags, fandom, word_count, rating, language, chapters, ao3_url, authors(name)")
    .order("id", { ascending: false })
    .limit(100);

  if (fandom) {
    // Postgres 数组包含查询
    query = query.contains("fandom", [fandom]);
  }

  const { data, error } = await query;
  if (error) {
    console.error("加载列表失败：", error);
    listWorksEl.innerHTML = `<p class="empty-tip">加载失败，请检查 Supabase 配置。</p>`;
    return;
  }

  let rows = data || [];

  if (keyword) {
    rows = rows.filter((row) => {
      const work = normalizeWorkRow(row);
      const text = [
        work.title,
        work.author_name,
        (work.tags || []).join(" "),
        (work.fandom || []).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return text.includes(keyword);
    });
  }

  // 前端排序
  rows.sort((a, b) => {
    const wa = a.word_count || 0;
    const wb = b.word_count || 0;
    if (sort === "word_desc") {
      return wb - wa;
    }
    if (sort === "word_asc") {
      return wa - wb;
    }
    // 默认：最新（我们已经按 id desc 取了，保持顺序即可）
    return 0;
  });

  if (rows.length === 0) {
    listWorksEl.innerHTML = `<p class="empty-tip">没有匹配的作品。</p>`;
    return;
  }

  listWorksEl.innerHTML = "";
  rows.forEach((row) => {
    const work = normalizeWorkRow(row);
    listWorksEl.appendChild(renderWorkCard(work));
  });
}

filterApplyBtn.addEventListener("click", applyFilters);

function loadFavoriteIdsFromStorage() {
  try {
    const raw = localStorage.getItem(FAVORITE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn("读取本地收藏失败：", err);
    return [];
  }
}

function persistFavorites() {
  localStorage.setItem(FAVORITE_STORAGE_KEY, JSON.stringify(Array.from(favoriteIds)));
}

function applyLocalFavoriteState(id, active) {
  if (!id) return;
  if (active) {
    favoriteIds.add(id);
  } else {
    favoriteIds.delete(id);
  }
  persistFavorites();
}

function isFavorite(id) {
  return id ? favoriteIds.has(id) : false;
}

async function toggleFavorite(work) {
  if (!work?.ao3_id) return;
  const targetState = !isFavorite(work.ao3_id);
  applyLocalFavoriteState(work.ao3_id, targetState);
  try {
    await syncFavoriteToSupabase(work, targetState);
  } catch (err) {
    applyLocalFavoriteState(work.ao3_id, !targetState);
    throw err;
  }
}

async function syncFavoriteToSupabase(work, active) {
  if (!work?.ao3_id) return;
  if (active) {
    const { error } = await client
      .from(FAVORITES_TABLE)
      .upsert(
        {
          ao3_id: work.ao3_id,
          title: work.title,
        },
        { onConflict: "ao3_id" }
      );
    if (error) {
      throw error;
    }
  } else {
    const { error } = await client.from(FAVORITES_TABLE).delete().eq("ao3_id", work.ao3_id);
    if (error) {
      throw error;
    }
  }
}

function setFavoriteBtnState(btn, active) {
  btn.textContent = active ? "已收藏" : "收藏";
  btn.classList.toggle("active", active);
}

function createFavoriteButton(work) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fav-btn";
  setFavoriteBtnState(btn, isFavorite(work.ao3_id));
  btn.addEventListener("click", async (e) => {
    e.stopPropagation();
    btn.disabled = true;
    try {
      await toggleFavorite(work);
      await refreshFavoritesSection();
    } catch (err) {
      console.error("同步收藏失败：", err);
      alert("收藏同步失败，请稍后重试。");
    } finally {
      btn.disabled = false;
      setFavoriteBtnState(btn, isFavorite(work.ao3_id));
      updateDetailFavoriteButton();
    }
  });
  return btn;
}

function updateDetailFavoriteButton() {
  if (!currentWork?.ao3_id) {
    detailFavoriteBtn.style.display = "none";
    return;
  }
  detailFavoriteBtn.style.display = "inline-flex";
  const active = isFavorite(currentWork.ao3_id);
  detailFavoriteBtn.textContent = active ? "移出收藏" : "加入收藏";
  detailFavoriteBtn.classList.toggle("active", active);
}

async function refreshFavoritesSection() {
  if (!favoritesListEl) return;

  const { data, error } = await client
    .from(FAVORITES_TABLE)
    .select("ao3_id, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("加载收藏失败：", error);
    favoritesListEl.innerHTML = `<p class="empty-tip">收藏夹加载失败，请稍后再试。</p>`;
    return;
  }

  favoriteIds.clear();
  const ids = [];
  (data || []).forEach((row) => {
    if (!row.ao3_id) return;
    favoriteIds.add(row.ao3_id);
    ids.push(row.ao3_id);
  });
  persistFavorites();

  if (ids.length === 0) {
    favoritesListEl.innerHTML = `<p class="empty-tip">还没有收藏任何作品，去列表页逛逛吧！</p>`;
    return;
  }

  const { data: works, error: worksError } = await client
    .from("fanfics")
    .select("ao3_id, title, summary, tags, fandom, word_count, rating, language, chapters, ao3_url, authors(name)")
    .in("ao3_id", ids);

  if (worksError) {
    console.error("加载收藏作品失败：", worksError);
    favoritesListEl.innerHTML = `<p class="empty-tip">收藏夹加载失败，请稍后再试。</p>`;
    return;
  }

  const order = new Map(ids.map((id, idx) => [id, idx]));
  const rows = (works || []).sort((a, b) => {
    const ia = order.get(a.ao3_id) ?? 0;
    const ib = order.get(b.ao3_id) ?? 0;
    return ia - ib;
  });

  favoritesListEl.innerHTML = "";
  rows.forEach((row) => {
    const work = normalizeWorkRow(row);
    favoritesListEl.appendChild(renderWorkCard(work));
  });
}

// === 数据归一化 ===
function normalizeWorkRow(row) {
  return {
    ao3_id: row.ao3_id,
    title: row.title,
    summary: row.summary,
    tags: Array.isArray(row.tags) ? row.tags : row.tags ? [row.tags] : [],
    fandom: Array.isArray(row.fandom) ? row.fandom : row.fandom ? [row.fandom] : [],
    word_count: row.word_count,
    ao3_url: row.ao3_url,
    rating: row.rating,
    language: row.language,
    chapters: row.chapters,
    author_name: row.authors?.name ?? null,
  };
}

// === 初始化 ===
async function init() {
  await Promise.all([loadHome(), loadFilters()]);
  await applyFilters();
  await refreshFavoritesSection();
}

init().catch((err) => console.error(err));

async function handleExportClick() {
  if (!currentWork?.ao3_url) {
    alert("暂无 AO3 链接，无法生成 TXT。");
    return;
  }
  const instructions = `
1. 请先点击“在 AO3 打开原文”，确保已登录并查看该作品。
2. 复制下方 AO3 链接并在本地脚本中粘贴，生成 TXT 仅供个人使用。
`;
  try {
    await navigator.clipboard.writeText(currentWork.ao3_url);
    alert(`${instructions}\nAO3 链接已复制到剪贴板：\n${currentWork.ao3_url}`);
  } catch {
    prompt(`${instructions}\n复制失败，请手动复制链接：`, currentWork.ao3_url);
  }
}


