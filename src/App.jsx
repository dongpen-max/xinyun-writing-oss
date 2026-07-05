import JSZip from "jszip";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookMarked,
  BookOpenText,
  Check,
  Download,
  Feather,
  FileInput,
  GitBranch,
  History,
  LibraryBig,
  Map,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
  Route,
  Save,
  Sparkles,
  Sun,
  Tags,
  Trash2,
  UploadCloud,
} from "lucide-react";

const STORAGE_KEY = "xinyun-writing-oss-projects";
const ACTIVE_PROJECT_KEY = "xinyun-writing-oss-active-project";
const THEME_KEY = "xinyun-writing-oss-theme";
const REFERENCE_FILE_ACCEPT = ".txt,.md,.markdown,.epub,text/plain,text/markdown,application/epub+zip";
const REFERENCE_FILE_MAX_SIZE = 35 * 1024 * 1024;

const navGroups = [
  {
    label: "作品",
    items: [
      { id: "overview", label: "项目概览", icon: BookMarked },
      { id: "library", label: "本地作品库", icon: LibraryBig },
      { id: "inspiration", label: "灵感便签", icon: Sparkles },
      { id: "reference", label: "参考资料", icon: BookOpenText },
    ],
  },
  {
    label: "设定",
    items: [
      { id: "world", label: "世界设定", icon: Map },
      { id: "characters", label: "角色档案", icon: Tags },
      { id: "outline", label: "故事大纲", icon: Route },
    ],
  },
  {
    label: "写作",
    items: [
      { id: "chapters", label: "章节正文", icon: PenLine },
      { id: "foreshadow", label: "伏笔追踪", icon: GitBranch },
      { id: "style", label: "文风笔记", icon: Feather },
      { id: "history", label: "手动快照", icon: History },
      { id: "status", label: "写作状态", icon: Archive },
    ],
  },
];

function createProject(title = "未命名作品") {
  const now = new Date().toISOString();
  return {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title,
    genre: "",
    targetWords: 500000,
    pitch: "",
    premise: "",
    inspiration: "",
    reference: "",
    world: "",
    characters: "",
    outline: "",
    chapters: "",
    foreshadow: "",
    styleNote: "",
    statusNote: "",
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeProject(value) {
  const base = createProject();
  const project = { ...base, ...(value && typeof value === "object" ? value : {}) };
  project.id = String(project.id || base.id);
  project.title = String(project.title || "未命名作品");
  project.targetWords = Number(project.targetWords) || 0;
  project.snapshots = Array.isArray(project.snapshots) ? project.snapshots.slice(0, 30) : [];
  project.createdAt = project.createdAt || base.createdAt;
  project.updatedAt = project.updatedAt || base.updatedAt;
  return project;
}

function readProjects() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(parsed) && parsed.length) return parsed.map(normalizeProject);
  } catch {
    // 损坏的本地数据不会阻断打开应用。
  }
  return [createProject("我的第一部作品")];
}

function saveProjects(projects) {
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(projects));
}

function formatDateTime(value) {
  if (!value) return "尚未保存";
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function countWords(text) {
  const content = String(text || "").trim();
  if (!content) return 0;
  const cjk = content.match(/[\u4e00-\u9fff]/g)?.length || 0;
  const latin = content.replace(/[\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9]+/g)?.length || 0;
  return cjk + latin;
}

function normalizeBookText(text) {
  return String(text || "")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function decodeBookText(buffer) {
  const encodings = ["utf-8", "gb18030", "gbk"];
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(buffer);
      if (text.trim()) return text;
    } catch {
      // Try the next common Chinese text encoding.
    }
  }
  return new TextDecoder("utf-8").decode(buffer);
}

function stripMarkdown(text) {
  return normalizeBookText(text)
    .replace(/```[\s\S]*?```/g, "\n")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/[*_~`]/g, "");
}

function stripHtmlToText(html) {
  const withBreaks = String(html || "")
    .replace(/<\s*(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|section|article|li|h[1-6]|tr)\s*>/gi, "\n");
  try {
    const doc = new DOMParser().parseFromString(withBreaks, "text/html");
    doc.querySelectorAll("script,style,noscript,svg").forEach((node) => node.remove());
    return normalizeBookText(doc.body?.textContent || withBreaks.replace(/<[^>]+>/g, ""));
  } catch {
    return normalizeBookText(withBreaks.replace(/<[^>]+>/g, ""));
  }
}

function safeDecodeUri(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function resolveZipPath(basePath, href) {
  const parts = [];
  const rawHref = safeDecodeUri(String(href || "").split("#")[0]);
  const input = `${basePath ? `${basePath}/` : ""}${rawHref}`.split("/");
  for (const part of input) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join("/");
}

async function parseEpubFile(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const containerFile = zip.file("META-INF/container.xml");
  let opfPath = "";
  if (containerFile) {
    const containerXml = await containerFile.async("text");
    const containerDoc = new DOMParser().parseFromString(containerXml, "application/xml");
    opfPath = containerDoc.getElementsByTagName("rootfile")[0]?.getAttribute("full-path") || "";
  }

  if (!opfPath) {
    opfPath =
      Object.keys(zip.files).find((path) => path.toLowerCase().endsWith(".opf") && !zip.files[path].dir) || "";
  }
  if (!opfPath) throw new Error("没有在 EPUB 中找到目录文件。");

  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error("EPUB 目录文件读取失败。");

  const opfText = await opfFile.async("text");
  const opfDoc = new DOMParser().parseFromString(opfText, "application/xml");
  const basePath = opfPath.split("/").slice(0, -1).join("/");
  const manifest = new globalThis.Map();
  Array.from(opfDoc.getElementsByTagName("item")).forEach((item) => {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (id && href) manifest.set(id, href);
  });

  const orderedPaths = Array.from(opfDoc.getElementsByTagName("itemref"))
    .map((item) => manifest.get(item.getAttribute("idref")))
    .filter(Boolean)
    .map((href) => resolveZipPath(basePath, href))
    .filter((path) => /\.(xhtml|html|htm)$/i.test(path));
  const fallbackPaths = Object.keys(zip.files)
    .filter((path) => /\.(xhtml|html|htm)$/i.test(path) && !zip.files[path].dir)
    .sort();
  const contentPaths = [...new Set(orderedPaths.length ? orderedPaths : fallbackPaths)].slice(0, 240);
  if (!contentPaths.length) throw new Error("没有在 EPUB 中找到正文 HTML。");

  const parts = [];
  for (const path of contentPaths) {
    const entry = zip.file(path);
    if (entry) parts.push(stripHtmlToText(await entry.async("text")));
  }
  return normalizeBookText(parts.join("\n\n"));
}

async function parseReferenceFile(file) {
  if (!file) throw new Error("请选择要导入的文件。");
  if (file.size > REFERENCE_FILE_MAX_SIZE) throw new Error("文件超过 35MB，请先拆分或压缩正文后再导入。");

  const name = file.name || "未命名书籍";
  const extension = name.split(".").pop()?.toLowerCase() || "";
  if (extension === "epub") {
    return { fileName: name, fileType: "epub", text: await parseEpubFile(file) };
  }
  if (["txt", "md", "markdown"].includes(extension) || String(file.type || "").startsWith("text/")) {
    const rawText = decodeBookText(await file.arrayBuffer());
    return {
      fileName: name,
      fileType: extension || "txt",
      text: extension === "md" || extension === "markdown" ? stripMarkdown(rawText) : normalizeBookText(rawText),
    };
  }
  throw new Error("暂只支持 txt、markdown/md、epub 文件。");
}

function countBookWords(text) {
  return countWords(text);
}

function extractChapterHeadings(text) {
  return String(text || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && line.length <= 48)
    .filter((line) => /^(第.{1,12}[章节卷回部集]|chapter\s+\d+|\d{1,4}[、.．\s])/i.test(line))
    .slice(0, 80);
}

function extractReferenceKeywords(text) {
  const stopWords = new Set([
    "一个",
    "这个",
    "那个",
    "他们",
    "我们",
    "自己",
    "没有",
    "不是",
    "已经",
    "因为",
    "所以",
    "但是",
    "只是",
    "什么",
    "时候",
  ]);
  const counts = new globalThis.Map();
  const sample = String(text || "").slice(0, 260000);
  for (const match of sample.matchAll(/[\u4e00-\u9fff]{2,5}/g)) {
    const word = match[0];
    if (stopWords.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);
}

function makeTechniqueSummary(analysis) {
  const lines = [
    `《${analysis.title}》技法摘要`,
    `导入文件：${analysis.fileName}`,
    `体量：约 ${analysis.wordCount.toLocaleString("zh-CN")} 字；识别章节：${analysis.chapterCount || "未识别"}`,
    analysis.keywords.length ? `高频关键词：${analysis.keywords.join("、")}` : "",
    "",
    "13 维写作规则：",
    ...analysis.dimensions.map((item, index) => `${index + 1}. ${item.title}：${item.rule}`),
  ];
  return lines.filter(Boolean).join("\n");
}

function analyzeReferenceBook(source) {
  const text = normalizeBookText(source.text);
  if (countBookWords(text) < 500) throw new Error("可解析文本太短，请确认导入的是完整正文。");

  const title = source.fileName.replace(/\.[^.]+$/, "") || "未命名书籍";
  const wordCount = countBookWords(text);
  const headings = extractChapterHeadings(text);
  const paragraphs = text.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const sentences = text.split(/[。！？!?；;]/).map((item) => item.trim()).filter((item) => item.length > 8);
  const sample = text.slice(0, 220000);
  const quoteCount = sample.match(/[“"][^”"]{2,140}[”"]/g)?.length || 0;
  const dialogueRatio = Math.min(60, Math.round((quoteCount * 34 * 100) / Math.max(sample.length, 1)));
  const averageParagraphWords = Math.round(wordCount / Math.max(paragraphs.length, 1));
  const chapterCount = headings.length;
  const averageChapterWords = chapterCount ? Math.round(wordCount / chapterCount) : 0;
  const keywords = extractReferenceKeywords(text);
  const firstHook = sentences[0]?.slice(0, 90) || "开篇文本较碎，建议人工补充开篇钩子观察。";

  const dimensions = [
    ["入场钩子", `开篇可见的第一段有效信息：${firstHook}`, "第一章尽快给出人物处境、异常事件或未解问题，让读者在前三屏知道要追什么。"],
    ["主角欲望", keywords.length ? `高频词集中在：${keywords.slice(0, 4).join("、")}` : "未提取到稳定高频词。", "把主角的外在目标和内在缺口拆开写，每个阶段至少让一个目标被阻拦。"],
    ["冲突升级", chapterCount ? `识别到 ${chapterCount} 个章节标题，可按章节观察阻力升级。` : "未识别到明确章节标题。", "每 3 到 5 个场景提高一次代价，避免冲突只横向重复。"],
    ["章节节奏", averageChapterWords ? `平均每章约 ${averageChapterWords.toLocaleString("zh-CN")} 字。` : `平均段落约 ${averageParagraphWords} 字。`, "用短章节承接强钩子，用长章节完成情绪沉浸；章节末尾保留未完成动作或新问题。"],
    ["信息投放", `全书平均段落长度约 ${averageParagraphWords} 字。`, "设定信息优先贴着行动、代价、误会释放，少用脱离剧情的大段解释。"],
    ["角色关系", "可从高频人名、称谓、对话密度继续人工标注关系网。", "每组重要关系都写清楚利益、情感和秘密三条线，冲突时至少动其中一条。"],
    ["对白质感", `样本文本中对白占比估算约 ${dialogueRatio}%。`, "对白不要只传递信息，要同时暴露身份、情绪、压迫或隐瞒。"],
    ["场景转换", paragraphs.length ? `识别到约 ${paragraphs.length.toLocaleString("zh-CN")} 个文本段落。` : "段落结构不明显。", "每次转场都带着目标变化进入下一场，避免只用地点切换推动篇幅。"],
    ["情绪曲线", "本地解析已保留原文情绪词，可结合章节快照继续标注高低点。", "高潮前安排压抑、误判或失去，高潮后给读者一个情绪回响而非立刻清零。"],
    ["悬念与回收", chapterCount ? `章节标题样例：${headings.slice(0, 3).join(" / ")}` : "未找到可展示的章节标题样例。", "伏笔要记录埋设、误导、提醒、回收四个时间点，回收时改变人物选择。"],
    ["世界规则", keywords.length ? `可从 ${keywords.slice(0, 6).join("、")} 等词反推规则或势力。` : "需人工补充世界规则关键词。", "规则必须带来限制和交换，不只提供酷炫名词。"],
    ["主题母题", "可从反复出现的意象、口头禅和选择题中提炼主题。", "主题不要写成口号，让角色在关键选择里反复付出代价。"],
    ["可借鉴写法", `本次本地解析 ${source.fileType.toUpperCase()} 文件，没有上传原文。`, "只保存结构化技法摘要，不复制原文表达，避免把参考书变成改写模板。"],
  ].map(([itemTitle, finding, rule]) => ({ title: itemTitle, finding, rule }));

  const analysis = {
    title,
    fileName: source.fileName,
    fileType: source.fileType,
    importedAt: new Date().toISOString(),
    wordCount,
    chapterCount,
    keywords,
    dimensions,
  };
  analysis.summary = makeTechniqueSummary(analysis);
  return analysis;
}

function downloadText(filename, content, type = "application/json;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function projectExportName(project, ext = "json") {
  const safeTitle = String(project.title || "xinyun-project").replace(/[\\/:*?"<>|]/g, "-").slice(0, 48);
  return `${safeTitle}-${new Date().toISOString().slice(0, 10)}.${ext}`;
}

function Field({ label, children, wide = false }) {
  return (
    <label className={`field ${wide ? "field-wide" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Panel({ title, description, actions, children, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="panel-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

function Sidebar({ active, setActive, collapsed, setCollapsed }) {
  return (
    <aside className={`sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-top">
        <div className="brand">
          <img src="/xinyun-mark.png" alt="" />
          {!collapsed && (
            <div>
              <strong>心云写作</strong>
              <span>开源本地版</span>
            </div>
          )}
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <nav className="nav-list" aria-label="写作模块">
        {navGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            {!collapsed && <p>{group.label}</p>}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  className={`nav-item ${active === item.id ? "is-active" : ""}`}
                  key={item.id}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  onClick={() => setActive(item.id)}
                >
                  <Icon size={18} />
                  {!collapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function TopBar({ project, theme, setTheme, onSnapshot, onExport }) {
  return (
    <header className="topbar">
      <div>
        <span className="breadcrumb">心云写作 / 本地作品库</span>
        <h1>{project.title || "未命名作品"}</h1>
      </div>
      <div className="topbar-actions">
        <span className="saved-state">
          <Check size={16} />
          已保存 {formatDateTime(project.updatedAt)}
        </span>
        <button className="secondary-button" type="button" onClick={onSnapshot}>
          <Save size={17} />
          快照
        </button>
        <button className="secondary-button" type="button" onClick={onExport}>
          <Download size={17} />
          导出
        </button>
        <button
          className="icon-button"
          type="button"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "切换浅色主题" : "切换深色主题"}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}

function Overview({ project, updateProject }) {
  const totalWords = countWords(project.chapters);
  const progress = project.targetWords ? Math.min(100, Math.round((totalWords / project.targetWords) * 100)) : 0;

  return (
    <div className="module-grid">
      <div className="stat-grid">
        <div className="stat-card tone-blue">
          <span>正文估算字数</span>
          <strong>{totalWords.toLocaleString("zh-CN")}</strong>
        </div>
        <div className="stat-card tone-pink">
          <span>目标进度</span>
          <strong>{progress}%</strong>
        </div>
        <div className="stat-card tone-ink">
          <span>手动快照</span>
          <strong>{project.snapshots.length}</strong>
        </div>
      </div>
      <Panel title="项目概览" description="记录这部作品的基础方向，所有内容只保存在当前浏览器。">
        <div className="field-grid">
          <Field label="作品名">
            <input value={project.title} onChange={(event) => updateProject({ title: event.target.value })} />
          </Field>
          <Field label="类型">
            <input value={project.genre} onChange={(event) => updateProject({ genre: event.target.value })} />
          </Field>
          <Field label="目标字数">
            <input
              min="0"
              type="number"
              value={project.targetWords}
              onChange={(event) => updateProject({ targetWords: Number(event.target.value) || 0 })}
            />
          </Field>
          <Field label="一句话卖点">
            <input value={project.pitch} onChange={(event) => updateProject({ pitch: event.target.value })} />
          </Field>
          <Field label="核心前提" wide>
            <textarea value={project.premise} onChange={(event) => updateProject({ premise: event.target.value })} />
          </Field>
        </div>
      </Panel>
    </div>
  );
}

function Library({ projects, project, setActiveProject, createNewProject, deleteProject, importProjects, exportAll }) {
  return (
    <div className="library-layout">
      <Panel
        title="本地作品库"
        description="多作品数据存放在浏览器本地存储中。"
        actions={
          <button className="primary-button" type="button" onClick={createNewProject}>
            <Plus size={17} />
            新作品
          </button>
        }
      >
        <div className="project-list">
          {projects.map((item) => (
            <button
              className={`project-list-item ${item.id === project.id ? "is-active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => setActiveProject(item.id)}
            >
              <strong>{item.title || "未命名作品"}</strong>
              <span>
                {item.genre || "未分类"} · {countWords(item.chapters).toLocaleString("zh-CN")} 字 ·{" "}
                {formatDateTime(item.updatedAt)}
              </span>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="导入导出" description="用于换电脑、归档或上传源码前准备演示数据。">
        <div className="action-row">
          <button className="secondary-button" type="button" onClick={exportAll}>
            <Download size={17} />
            导出全部
          </button>
          <label className="secondary-button import-button">
            <FileInput size={17} />
            导入 JSON
            <input accept="application/json,.json" type="file" onChange={importProjects} />
          </label>
          <button className="danger-button" type="button" onClick={() => deleteProject(project.id)}>
            <Trash2 size={17} />
            删除当前作品
          </button>
        </div>
        <div className="note-box">
          <strong>开源版边界</strong>
          <span>这个版本只保留本地写作工作流，可通过导出文件自行归档。</span>
        </div>
      </Panel>
    </div>
  );
}

function ReferenceAnalysis({ project, updateProject }) {
  const fileInputRef = useRef(null);
  const [bookSource, setBookSource] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function importFile(file) {
    if (!file) return;
    setIsParsing(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const source = await parseReferenceFile(file);
      if (!source.text) throw new Error("没有从文件中读取到正文。");
      setBookSource(source);
      setAnalysis(null);
      setStatusMessage(`已导入《${source.fileName.replace(/\.[^.]+$/, "")}》，约 ${countBookWords(source.text).toLocaleString("zh-CN")} 字。`);
    } catch (error) {
      setBookSource(null);
      setAnalysis(null);
      setErrorMessage(error.message || "导入失败，请换一个 txt / epub / markdown 文件。");
    } finally {
      setIsParsing(false);
    }
  }

  function handleFileInput(event) {
    importFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragOver(false);
    importFile(event.dataTransfer.files?.[0]);
  }

  function startAnalysis() {
    if (!bookSource) {
      fileInputRef.current?.click();
      return;
    }
    setErrorMessage("");
    try {
      const nextAnalysis = analyzeReferenceBook(bookSource);
      setAnalysis(nextAnalysis);
      setStatusMessage("拆解完成。右侧已生成 13 维技法规则。");
    } catch (error) {
      setErrorMessage(error.message || "拆解失败，请确认导入的是完整正文。");
    }
  }

  function saveTechniqueSummary() {
    if (!analysis) {
      setErrorMessage("请先导入书籍并完成拆解。");
      return;
    }
    const existing = String(project.reference || "").trim();
    const nextReference = existing ? `${existing}\n\n---\n\n${analysis.summary}` : analysis.summary;
    updateProject({ reference: nextReference });
    setStatusMessage("技法摘要已保存到当前作品的参考资料，只保存摘要，不保存原文。");
  }

  return (
    <div className="module-grid">
      <div className="reference-layout">
        <Panel title="导入整本书拆解" description="按 13 个维度解析技法，原文只在本机解析。">
          <button
            className={`drop-zone ${isDragOver ? "is-dragover" : ""}`}
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDragOver(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              accept={REFERENCE_FILE_ACCEPT}
              className="hidden-file-input"
              type="file"
              onChange={handleFileInput}
            />
            <UploadCloud size={30} />
            <strong>{bookSource ? bookSource.fileName : "拖入 txt / epub / markdown"}</strong>
            <span>
              {bookSource
                ? `已读取约 ${countBookWords(bookSource.text).toLocaleString("zh-CN")} 字，点击“开始拆解”生成技法摘要`
                : "本地解析，不上传原文；可选择保存结构化技法摘要"}
            </span>
          </button>
          {bookSource && (
            <div className="file-chip">
              <BookOpenText size={16} />
              <span>{bookSource.fileType.toUpperCase()} · {bookSource.fileName}</span>
            </div>
          )}
          {statusMessage && <p className="inline-success">{statusMessage}</p>}
          {errorMessage && <p className="inline-error">{errorMessage}</p>}
          <div className="action-row">
            <button className="primary-button" type="button" disabled={isParsing} onClick={startAnalysis}>
              <Sparkles size={17} />
              {isParsing ? "正在导入..." : bookSource ? "开始拆解" : "选择文件"}
            </button>
            <button className="secondary-button" type="button" disabled={!analysis} onClick={saveTechniqueSummary}>
              保存技法摘要
            </button>
          </div>
        </Panel>
        <Panel title="技法分析结果" description="导入参考书后，会在这里生成可注入本书的写作规则。">
          <div className="analysis-list">
            {!analysis ? (
              <div className="empty-state compact-empty">
                <FileInput size={28} />
                <strong>{bookSource ? "已导入书籍" : "还没有导入书籍"}</strong>
                <span>{bookSource ? "点击左侧“开始拆解”生成技法分析。" : "上传 txt / epub / markdown 后再开始拆解。"}</span>
              </div>
            ) : (
              <>
                <div className="analysis-meta">
                  <strong>《{analysis.title}》</strong>
                  <span>
                    约 {analysis.wordCount.toLocaleString("zh-CN")} 字 · {analysis.chapterCount || "未识别"} 个章节 ·{" "}
                    {analysis.keywords.length ? analysis.keywords.join("、") : "暂无高频关键词"}
                  </span>
                </div>
                {analysis.dimensions.map((item, index) => (
                  <div className="analysis-row" key={item.title}>
                    <strong>{index + 1}. {item.title}</strong>
                    <span>{item.finding}</span>
                    <p>{item.rule}</p>
                  </div>
                ))}
                <div className="summary-preview">
                  <strong>可保存摘要</strong>
                  <textarea readOnly value={analysis.summary} />
                </div>
              </>
            )}
          </div>
        </Panel>
      </div>
      <TextModule
        title="参考资料"
        description="保存拆书笔记、资料摘录和素材来源。导入书籍时只会把技法摘要追加到这里。"
        value={project.reference}
        placeholder="资料标题、链接、摘录、可借鉴结构……"
        onChange={(value) => updateProject({ reference: value })}
      />
    </div>
  );
}

function TextModule({ title, description, value, onChange, placeholder, tall = false }) {
  return (
    <Panel title={title} description={description}>
      <textarea
        className={tall ? "manuscript" : ""}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </Panel>
  );
}

function Chapters({ project, updateProject, onSnapshot }) {
  return (
    <div className="writing-layout">
      <Panel title="正文" description={`${countWords(project.chapters).toLocaleString("zh-CN")} 字`}>
        <textarea
          className="manuscript"
          value={project.chapters}
          placeholder="从这里开始写第一章。"
          onChange={(event) => updateProject({ chapters: event.target.value })}
        />
        <div className="action-row">
          <button className="primary-button" type="button" onClick={onSnapshot}>
            <Save size={17} />
            保存快照
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => downloadText(projectExportName(project, "txt"), project.chapters, "text/plain;charset=utf-8")}
          >
            <Download size={17} />
            导出正文
          </button>
        </div>
      </Panel>
      <aside className="context-panel">
        <div className="context-card">
          <strong>一句话卖点</strong>
          <p>{project.pitch || "还没有填写。"}</p>
        </div>
        <div className="context-card">
          <strong>大纲摘录</strong>
          <p>{project.outline ? project.outline.slice(0, 180) : "还没有填写。"}</p>
        </div>
        <div className="context-card">
          <strong>文风提醒</strong>
          <p>{project.styleNote ? project.styleNote.slice(0, 180) : "还没有填写。"}</p>
        </div>
      </aside>
    </div>
  );
}

function HistoryPanel({ project, restoreSnapshot }) {
  return (
    <Panel title="手动快照" description="快照保存在当前作品数据里，适合记录阶段性版本。">
      {project.snapshots.length ? (
        <div className="history-list">
          {project.snapshots.map((snapshot) => (
            <div className="history-row" key={snapshot.id}>
              <div>
                <strong>{snapshot.title}</strong>
                <span>{formatDateTime(snapshot.createdAt)}</span>
              </div>
              <button className="secondary-button" type="button" onClick={() => restoreSnapshot(snapshot)}>
                恢复
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <History size={28} />
          <strong>还没有快照</strong>
          <span>点击顶部“快照”或正文页“保存快照”，即可保存当前作品状态。</span>
        </div>
      )}
    </Panel>
  );
}

function Status({ project, updateProject }) {
  const fields = [
    ["设定完整度", project.world && project.characters && project.outline ? "较完整" : "搭建中"],
    ["正文估算", `${countWords(project.chapters).toLocaleString("zh-CN")} 字`],
    ["最近修改", formatDateTime(project.updatedAt)],
    ["作品类型", project.genre || "未分类"],
  ];
  return (
    <div className="module-grid">
      <div className="stat-grid">
        {fields.map(([label, value]) => (
          <div className="stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <TextModule
        title="状态备注"
        description="记录当前卡点、下一步计划或修订提醒。"
        value={project.statusNote}
        onChange={(value) => updateProject({ statusNote: value })}
        placeholder="下一步要写什么、哪里需要修、当前卡点是什么……"
      />
    </div>
  );
}

function ModuleContent({ active, project, updateProject, projects, setActiveProject, actions }) {
  if (active === "overview") return <Overview project={project} updateProject={updateProject} />;
  if (active === "library") {
    return (
      <Library
        projects={projects}
        project={project}
        setActiveProject={setActiveProject}
        createNewProject={actions.createNewProject}
        deleteProject={actions.deleteProject}
        importProjects={actions.importProjects}
        exportAll={actions.exportAll}
      />
    );
  }
  if (active === "chapters") return <Chapters project={project} updateProject={updateProject} onSnapshot={actions.addSnapshot} />;
  if (active === "history") return <HistoryPanel project={project} restoreSnapshot={actions.restoreSnapshot} />;
  if (active === "status") return <Status project={project} updateProject={updateProject} />;
  if (active === "reference") return <ReferenceAnalysis project={project} updateProject={updateProject} />;

  const modules = {
    inspiration: ["灵感便签", "随手记录点子、场景、台词和反转。", "灵感、情绪、场面、对话片段……", "inspiration"],
    world: ["世界设定", "整理时代背景、地域规则、势力结构和关键限制。", "世界观规则、地图、组织、历史、禁忌……", "world"],
    characters: ["角色档案", "记录角色目标、关系、秘密、成长线和声音。", "姓名 / 身份 / 欲望 / 弱点 / 关系 / 变化……", "characters"],
    outline: ["故事大纲", "维护主线、分卷、关键节点和章节节奏。", "开端、转折、中点、低谷、高潮、结局……", "outline"],
    foreshadow: ["伏笔追踪", "列出埋设位置、回收计划和当前状态。", "伏笔 / 埋设章节 / 回收章节 / 状态……", "foreshadow"],
    style: ["文风笔记", "沉淀叙述口吻、句式偏好、禁用表达和范文样本。", "偏好的叙述节奏、对白习惯、意象和修辞……", "styleNote"],
  };
  const [title, description, placeholder, key] = modules[active] || modules.inspiration;
  return (
    <TextModule
      title={title}
      description={description}
      value={project[key]}
      placeholder={placeholder}
      onChange={(value) => updateProject({ [key]: value })}
      tall={active === "outline"}
    />
  );
}

export function App() {
  const [projects, setProjects] = useState(readProjects);
  const [activeProjectId, setActiveProjectId] = useState(() => globalThis.localStorage?.getItem(ACTIVE_PROJECT_KEY) || "");
  const [active, setActive] = useState("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => globalThis.localStorage?.getItem(THEME_KEY) || "light");

  const project = useMemo(
    () => projects.find((item) => item.id === activeProjectId) || projects[0] || createProject(),
    [activeProjectId, projects],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    globalThis.localStorage?.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    saveProjects(projects);
    if (project?.id) globalThis.localStorage?.setItem(ACTIVE_PROJECT_KEY, project.id);
  }, [project?.id, projects]);

  function updateProject(patch) {
    const now = new Date().toISOString();
    setProjects((previous) =>
      previous.map((item) => (item.id === project.id ? normalizeProject({ ...item, ...patch, updatedAt: now }) : item)),
    );
  }

  function setActiveProject(id) {
    setActiveProjectId(id);
    setActive("overview");
  }

  function createNewProject() {
    const next = createProject(`新作品 ${projects.length + 1}`);
    setProjects((previous) => [next, ...previous]);
    setActiveProjectId(next.id);
    setActive("overview");
  }

  function deleteProject(id) {
    if (projects.length <= 1) return;
    if (!window.confirm("确定删除当前本地作品吗？请先导出需要保留的数据。")) return;
    const nextProjects = projects.filter((item) => item.id !== id);
    setProjects(nextProjects);
    setActiveProjectId(nextProjects[0]?.id || "");
    setActive("library");
  }

  function exportProject() {
    downloadText(projectExportName(project), JSON.stringify(project, null, 2));
  }

  function exportAll() {
    downloadText(`xinyun-writing-projects-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ projects }, null, 2));
  }

  async function importProjects(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed?.projects) ? parsed.projects : [parsed];
      const normalized = incoming.map((item) => normalizeProject({ ...item, id: undefined }));
      if (!normalized.length) return;
      setProjects((previous) => [...normalized, ...previous]);
      setActiveProjectId(normalized[0].id);
      setActive("overview");
    } catch {
      window.alert("导入失败，请确认文件是心云写作开源版 JSON。");
    }
  }

  function addSnapshot() {
    const { snapshots, ...data } = project;
    const snapshot = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}`,
      title: `${formatDateTime(new Date())} 快照`,
      createdAt: new Date().toISOString(),
      data,
    };
    updateProject({ snapshots: [snapshot, ...snapshots].slice(0, 30) });
  }

  function restoreSnapshot(snapshot) {
    if (!window.confirm("恢复后会覆盖当前作品内容，确定继续吗？")) return;
    const restored = normalizeProject({
      ...snapshot.data,
      id: project.id,
      snapshots: project.snapshots,
      updatedAt: new Date().toISOString(),
    });
    setProjects((previous) => previous.map((item) => (item.id === project.id ? restored : item)));
  }

  const activeLabel =
    navGroups.flatMap((group) => group.items).find((item) => item.id === active)?.label || "项目概览";

  return (
    <div className="app-shell">
      <Sidebar active={active} setActive={setActive} collapsed={collapsed} setCollapsed={setCollapsed} />
      <main className="main-shell">
        <TopBar project={project} theme={theme} setTheme={setTheme} onSnapshot={addSnapshot} onExport={exportProject} />
        <div className="workspace">
          <div className="workspace-title">
            <div>
              <span className="breadcrumb">当前模块</span>
              <h2>{activeLabel}</h2>
            </div>
            <div className="workspace-actions">
              <button className="secondary-button" type="button" onClick={createNewProject}>
                <Plus size={17} />
                新作品
              </button>
            </div>
          </div>
          <ModuleContent
            active={active}
            project={project}
            updateProject={updateProject}
            projects={projects}
            setActiveProject={setActiveProject}
            actions={{ createNewProject, deleteProject, importProjects, exportAll, addSnapshot, restoreSnapshot }}
          />
        </div>
      </main>
    </div>
  );
}
