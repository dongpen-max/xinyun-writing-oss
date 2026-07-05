import { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";

const STORAGE_KEY = "xinyun-writing-oss-projects";
const ACTIVE_PROJECT_KEY = "xinyun-writing-oss-active-project";
const THEME_KEY = "xinyun-writing-oss-theme";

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

  const modules = {
    inspiration: ["灵感便签", "随手记录点子、场景、台词和反转。", "灵感、情绪、场面、对话片段……", "inspiration"],
    reference: ["参考资料", "保存拆书笔记、资料摘录和素材来源。", "资料标题、链接、摘录、可借鉴结构……", "reference"],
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
