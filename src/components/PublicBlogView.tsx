import React, { useEffect, useMemo, useState } from "react";
import {
  BLOG_ARTICLES,
  BLOG_CATEGORIES,
  type BlogArticle,
} from "../data/blogArticles";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";

interface PublicBlogViewProps {
  slug: string | null;
  isSubdomain?: boolean;
  onNavigate: (path: string) => void;
  onOpenFounderLogin: () => void;
  isUnlocked: boolean;
  onSwitchToDashboard: () => void;
}

function renderInline(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const href = linkMatch[2];
      return (
        <a
          key={idx}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-300 hover:text-amber-300 underline underline-offset-4 decoration-emerald-400/50 hover:decoration-amber-300 font-medium transition-colors inline-flex items-baseline gap-0.5"
        >
          <span>{renderInline(label)}</span>
          <ExternalLink className="w-3 h-3 inline shrink-0 translate-y-[1px] opacity-80" />
        </a>
      );
    }

    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {renderInline(part.slice(2, -2))}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 text-[0.9em] font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={idx} className="italic text-slate-100">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function ArticleMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    if (/^---+$/.test(line)) {
      nodes.push(<hr key={`hr-${i}`} className="my-8 border-slate-800" />);
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      nodes.push(
        <h3
          key={`h3-${i}`}
          className="text-lg sm:text-xl font-bold text-white mt-8 mb-3 tracking-tight font-display"
        >
          {renderInline(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith("## ")) {
      nodes.push(
        <h2
          key={`h2-${i}`}
          className="text-2xl sm:text-[26px] font-extrabold text-white mt-10 mb-4 tracking-tight leading-snug border-b border-slate-800 pb-2 font-display"
        >
          {renderInline(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }

    if (
      line.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      nodes.push(
        <div
          key={`tbl-${i}`}
          className="my-6 overflow-x-auto rounded-xl border border-slate-700 bg-slate-900/80 shadow-lg"
        >
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-800/90 border-b border-slate-700">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-4 py-3 font-bold text-amber-300 text-xs uppercase tracking-wider whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-slate-800 last:border-0 hover:bg-slate-800/40 transition-colors"
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-4 py-3 text-slate-100/90 leading-relaxed align-top"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="my-5 space-y-2.5 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-[16px] leading-relaxed text-slate-100/90"
            >
              <span className="mt-2.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="my-5 space-y-3 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-[16px] leading-relaxed text-slate-100/90"
            >
              <span className="mt-0.5 h-6 w-6 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [raw.trimEnd()];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{2,3}\s|[-*]\s|\d+\.\s|\||---+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trimEnd());
      i++;
    }

    const joined = paraLines.map((l) => l.trim()).join(" ");
    nodes.push(
      <p
        key={`p-${i}`}
        className="my-4 text-[16.5px] leading-[1.82] text-slate-100/90"
      >
        {renderInline(joined)}
      </p>
    );
  }

  return <div>{nodes}</div>;
}

function ArticleSidebar({
  activeSlug,
  articles,
  blogHref,
  onNavigate,
}: {
  activeSlug?: string;
  articles: BlogArticle[];
  blogHref: (slug?: string) => string;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3 sticky top-20 shadow-lg">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
        <Layers className="w-3.5 h-3.5" />
        <span>Switch Articles</span>
      </div>
      <nav className="space-y-1.5" aria-label="Blog article navigation">
        <button
          type="button"
          onClick={() => onNavigate(blogHref())}
          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-between border ${
            !activeSlug
              ? "bg-emerald-500 text-white border-emerald-300/40"
              : "border-transparent text-slate-300 hover:text-white hover:bg-slate-800"
          }`}
        >
          <span>All Articles</span>
          <span className="font-mono text-[10px] opacity-80">
            {articles.length}
          </span>
        </button>
        {articles.map((art) => {
          const isCurrent = art.slug === activeSlug;
          return (
            <button
              key={art.slug}
              type="button"
              onClick={() => onNavigate(blogHref(art.slug))}
              className={`w-full text-left px-3 py-2.5 rounded-xl transition cursor-pointer border ${
                isCurrent
                  ? "bg-slate-800 text-white border-amber-400/50 shadow-sm"
                  : "border-transparent text-slate-200/90 hover:text-white hover:bg-slate-800/70"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    isCurrent
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  0{art.id}
                </span>
                <span className="text-xs font-semibold leading-snug line-clamp-2">
                  {art.shortTitle}
                </span>
              </div>
              <div className="mt-1 pl-7 flex items-center gap-2 text-[10px] text-slate-400">
                <span>{art.readingTime}</span>
                <span>•</span>
                <span className="truncate">{art.category}</span>
              </div>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function PublicBlogView({
  slug,
  isSubdomain = false,
  onNavigate,
  onOpenFounderLogin,
  isUnlocked,
  onSwitchToDashboard,
}: PublicBlogViewProps) {
  const [activeCategory, setActiveCategory] = useState("All");
  const [readProgress, setReadProgress] = useState(0);

  const mainSiteOrigin = isSubdomain ? "https://missedrevenue.org" : "";
  const homeUrl = isSubdomain ? "https://missedrevenue.org/" : "/";
  const auditUrl = isSubdomain ? "https://missedrevenue.org/#audit-form" : "/#audit-form";
  const blogHref = (articleSlug?: string) => {
    if (isSubdomain) return articleSlug ? `/${articleSlug}` : "/";
    return articleSlug ? `/blog/${articleSlug}` : "/blog";
  };

  const activeArticle = useMemo(() => {
    if (!slug) return null;
    return BLOG_ARTICLES.find((a) => a.slug === slug) || null;
  }, [slug]);

  useEffect(() => {
    try {
      fetch("/api/public/track-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrer: document.referrer || "direct",
          path: window.location.pathname || "/blog",
        }),
      }).catch(() => {});
    } catch {}
  }, [slug]);

  useEffect(() => {
    const defaultTitle =
      "Missed Revenue Blog | AI Automations, Bottleneck Audits & Career Data";
    const defaultDesc =
      "Practical, fact-checked articles on finding business bottlenecks, building quick automations, zero-click search, and breaking into digital marketing with real proof of work.";

    document.title = activeArticle
      ? `${activeArticle.title} | Missed Revenue`
      : defaultTitle;

    let metaTag = document.querySelector('meta[name="description"]');
    if (!metaTag) {
      metaTag = document.createElement("meta");
      metaTag.setAttribute("name", "description");
      document.head.appendChild(metaTag);
    }
    metaTag.setAttribute(
      "content",
      activeArticle ? activeArticle.metaDescription : defaultDesc
    );

    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeArticle]);

  useEffect(() => {
    if (!activeArticle) {
      setReadProgress(0);
      return;
    }
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(
        Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100)))
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [activeArticle]);

  const filteredArticles = useMemo(() => {
    if (activeCategory === "All") return BLOG_ARTICLES;
    return BLOG_ARTICLES.filter((a) => a.category === activeCategory);
  }, [activeCategory]);

  const activeIndex = activeArticle
    ? BLOG_ARTICLES.findIndex((a) => a.slug === activeArticle.slug)
    : -1;
  const prevArticle = activeIndex > 0 ? BLOG_ARTICLES[activeIndex - 1] : null;
  const nextArticle =
    activeIndex >= 0 && activeIndex < BLOG_ARTICLES.length - 1
      ? BLOG_ARTICLES[activeIndex + 1]
      : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {activeArticle && (
        <div className="fixed top-0 left-0 right-0 h-1 bg-slate-900 z-50 pointer-events-none">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-emerald-300 transition-[width] duration-150"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      )}

      {/* Top Navigation Bar matching PublicLandingView */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <a
            href={homeUrl}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-400 to-emerald-300 flex items-center justify-center text-slate-950 font-black text-sm shrink-0">
              MR
            </div>
            <div>
              <span className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-1.5">
                MISSED REVENUE{" "}
                <span className="text-amber-400 font-mono text-[10px] sm:text-xs px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                  BLOG
                </span>
              </span>
              <p className="text-[11px] text-slate-400 -mt-1 hidden sm:block">
                Custom AI Solutions & Business Automations
              </p>
            </div>
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href={homeUrl}
              className="hidden md:inline-flex text-xs font-medium text-slate-300 hover:text-white px-3 py-1.5 transition-colors cursor-pointer"
            >
              Home
            </a>
            <button
              type="button"
              onClick={() => onNavigate(blogHref())}
              className="text-xs font-semibold text-amber-300 hover:text-amber-200 px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              Articles
            </button>
            <a
              href={auditUrl}
              className="text-xs font-semibold bg-emerald-500 hover:bg-emerald-700 text-white border border-emerald-300/30 px-3 py-1.5 rounded-lg transition-all"
            >
              Get AI Audit
            </a>
            {isUnlocked ? (
              <button
                type="button"
                onClick={onSwitchToDashboard}
                className="flex items-center gap-1.5 text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenFounderLogin}
                className="flex items-center gap-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Log In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Horizontal Quick-Switch Article Menu */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>Missed Revenue Field Notes</span>
              <span className="text-[11px] font-normal text-slate-400 hidden sm:inline">
                — {BLOG_ARTICLES.length} fact-checked guides
              </span>
            </div>
            {activeArticle && (
              <button
                type="button"
                onClick={() => onNavigate(blogHref())}
                className="text-xs font-semibold text-emerald-300 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All Articles
              </button>
            )}
          </div>
          <div className="pt-2.5 flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => onNavigate(blogHref())}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                !activeArticle
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-950 text-slate-200 border border-slate-800 hover:border-slate-600"
              }`}
            >
              All ({BLOG_ARTICLES.length})
            </button>
            {BLOG_ARTICLES.map((art) => {
              const isSelected = activeArticle?.slug === art.slug;
              return (
                <button
                  key={art.slug}
                  type="button"
                  onClick={() => onNavigate(blogHref(art.slug))}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-emerald-500 text-white border border-emerald-300/50"
                      : "bg-slate-950 text-slate-200 border border-slate-800 hover:border-slate-600 hover:text-white"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">
                    0{art.id}
                  </span>
                  <span>{art.shortTitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sticky Desktop Article Switcher */}
          <aside className="hidden lg:block lg:col-span-3">
            <ArticleSidebar
              activeSlug={activeArticle?.slug}
              articles={BLOG_ARTICLES}
              blogHref={blogHref}
              onNavigate={onNavigate}
            />
          </aside>

          {/* Content Column */}
          <div className="lg:col-span-9 min-w-0">
            {activeArticle ? (
              <article className="space-y-6">
                {/* Hero Header */}
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950">
                    <img
                      src={activeArticle.heroImage}
                      alt={activeArticle.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 font-bold text-[11px]">
                        {activeArticle.category}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 border border-slate-700 text-slate-100 text-[11px] inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-emerald-300" />
                        {activeArticle.readingTime}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 border border-slate-700 text-slate-100 text-[11px] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-amber-400" />
                        Fact-Checked Sources
                      </span>
                    </div>
                  </div>
                  <div className="p-5 sm:p-8 space-y-3">
                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight font-display">
                      {activeArticle.title}
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                      {activeArticle.metaDescription}
                    </p>
                  </div>
                </div>

                {/* Body */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-10 shadow-xl">
                  <div className="max-w-3xl mx-auto">
                    <ArticleMarkdown content={activeArticle.bodyMarkdown} />
                  </div>
                </div>

                {/* Dual Conversion CTA */}
                <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-6 sm:p-8 space-y-5 shadow-xl">
                  <div className="space-y-2 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-bold text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      Turn Reading Into Action
                    </div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white font-display">
                      {activeArticle.ctaTitle}
                    </h3>
                    <p className="text-sm text-slate-200/90 leading-relaxed">
                      {activeArticle.ctaDesc}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={auditUrl}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition"
                    >
                      <span>Request Free AI Audit</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <a
                      href={activeArticle.simHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-700 text-white border border-emerald-300/40 font-bold text-sm transition"
                    >
                      <span>{activeArticle.simLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Verified Sources */}
                {activeArticle.sources.length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      <span>Sources & Further Reading</span>
                    </div>
                    <ul className="space-y-2">
                      {activeArticle.sources.map((src, idx) => (
                        <li
                          key={idx}
                          className="text-xs sm:text-sm text-slate-200 flex items-start gap-2"
                        >
                          <span className="text-slate-400 font-mono text-xs mt-0.5">
                            [{idx + 1}]
                          </span>
                          {src.url ? (
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-300 hover:text-amber-300 underline underline-offset-2 inline-flex items-center gap-1 break-all"
                            >
                              <span>{src.label}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span>{src.label}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Prev / Next */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {prevArticle ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(blogHref(prevArticle.slug))}
                      className="p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:border-amber-400/50 transition cursor-pointer h-full flex flex-col justify-between gap-2 text-left"
                    >
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" /> Previous Article
                      </span>
                      <span className="text-sm font-bold text-white leading-snug">
                        {prevArticle.title}
                      </span>
                    </button>
                  ) : (
                    <div />
                  )}
                  {nextArticle && (
                    <button
                      type="button"
                      onClick={() => onNavigate(blogHref(nextArticle.slug))}
                      className="p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:border-amber-400/50 transition cursor-pointer h-full flex flex-col justify-between gap-2 text-right"
                    >
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center justify-end gap-1">
                        Next Article <ArrowRight className="w-3 h-3" />
                      </span>
                      <span className="text-sm font-bold text-white leading-snug">
                        {nextArticle.title}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            ) : (
              /* INDEX VIEW */
              <div className="space-y-6">
                <div className="space-y-2">
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight font-display">
                    Missed Revenue Field Notes
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                    Honest guides on finding leaks, automating follow-up, navigating zero-click search, and replacing passive badges with real proof of work.
                  </p>
                </div>

                {/* Category Filter */}
                <div className="flex flex-wrap items-center gap-2">
                  {BLOG_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        activeCategory === cat
                          ? "bg-amber-400 text-slate-950"
                          : "bg-slate-900 text-slate-200 border border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Featured Lead Card */}
                {filteredArticles.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(blogHref(filteredArticles[0].slug))
                    }
                    className="w-full text-left overflow-hidden rounded-2xl border border-slate-800 hover:border-amber-400/60 bg-slate-900 transition group cursor-pointer shadow-2xl grid grid-cols-1 md:grid-cols-12"
                  >
                    <div className="md:col-span-7 relative aspect-[16/9] md:aspect-auto overflow-hidden bg-slate-950">
                      <img
                        src={filteredArticles[0].heroImage}
                        alt={filteredArticles[0].title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                      />
                    </div>
                    <div className="md:col-span-5 p-6 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                            Featured
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {filteredArticles[0].category}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug group-hover:text-amber-300 transition-colors font-display">
                          {filteredArticles[0].title}
                        </h2>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          {filteredArticles[0].metaDescription}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-emerald-300" />
                          {filteredArticles[0].readingTime}
                        </span>
                        <span className="font-bold text-amber-300 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Read article <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                )}

                {/* Article Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredArticles.slice(1).map((art) => (
                    <button
                      key={art.slug}
                      type="button"
                      onClick={() => onNavigate(blogHref(art.slug))}
                      className="text-left h-full overflow-hidden rounded-2xl border border-slate-800 hover:border-amber-400/50 bg-slate-900 transition group cursor-pointer flex flex-col shadow-lg"
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-slate-950 w-full">
                        <img
                          src={art.heroImage}
                          alt={art.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4 w-full">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-300/30 text-emerald-300 bg-emerald-500/20">
                              {art.category}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              0{art.id}
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-white leading-snug group-hover:text-amber-300 transition-colors font-display">
                            {art.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                            {art.metaDescription}
                          </p>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-800">
                          <span className="text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-emerald-300" />
                            {art.readingTime}
                          </span>
                          <span className="font-bold text-amber-300 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                            Read <ArrowRight className="w-3 w-3" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer matching PublicLandingView */}
      <footer className="py-8 bg-slate-950 border-t border-slate-800 text-center text-xs text-slate-400 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            &copy; {new Date().getFullYear()} MissedRevenue.org — Opportunity Engine &amp; AI Lead Recapture.
          </div>
          <div className="flex items-center gap-4">
            <a className="text-slate-300 hover:text-amber-400" href={homeUrl}>
              Home
            </a>
            <a className="text-slate-300 hover:text-amber-400" href={blogHref()}>
              Blog
            </a>
            <a className="text-slate-300 hover:text-amber-400" href={`${mainSiteOrigin}/privacy`}>
              Privacy
            </a>
            <a className="text-slate-300 hover:text-amber-400" href={`${mainSiteOrigin}/terms`}>
              Terms
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
