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
  Mail,
  Share2,
  ShieldCheck,
  Sparkles,
  Unlock,
  Check,
  Copy,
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

function ShareBar({
  article,
  shareUrl,
  mediaUrl,
  compact = false,
}: {
  article: BlogArticle;
  shareUrl: string;
  mediaUrl: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const encUrl = encodeURIComponent(shareUrl);
  const encTitle = encodeURIComponent(article.title);
  const encDesc = encodeURIComponent(article.metaDescription);
  const encMedia = encodeURIComponent(mediaUrl);

  const links = [
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
      cls: "hover:border-sky-400/60 hover:text-sky-300",
      icon: (
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
    },
    {
      name: "X",
      href: `https://twitter.com/intent/tweet?text=${encTitle}&url=${encUrl}`,
      cls: "hover:border-slate-300/60 hover:text-white",
      icon: (
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
      cls: "hover:border-blue-400/60 hover:text-blue-300",
      icon: (
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
        </svg>
      ),
    },
    {
      name: "Pinterest",
      href: `https://pinterest.com/pin/create/button/?url=${encUrl}&media=${encMedia}&description=${encTitle}%20%E2%80%94%20${encDesc}`,
      cls: "hover:border-rose-400/60 hover:text-rose-300",
      icon: (
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.18-.77 1.18-5.01 1.18-5.01s-.3-.6-.3-1.49c0-1.4.81-2.44 1.82-2.44.86 0 1.27.64 1.27 1.41 0 .86-.55 2.15-.83 3.34-.24 1 .5 1.81 1.48 1.81 1.78 0 3.14-1.88 3.14-4.59 0-2.4-1.72-4.08-4.18-4.08-2.85 0-4.52 2.14-4.52 4.35 0 .86.33 1.78.75 2.28.08.1.09.19.07.29-.08.31-.25 1-.28 1.14-.04.19-.14.23-.33.14-1.25-.58-2.03-2.41-2.03-3.88 0-3.16 2.3-6.06 6.62-6.06 3.48 0 6.18 2.48 6.18 5.79 0 3.45-2.18 6.23-5.2 6.23-1.02 0-1.97-.53-2.3-1.15l-.63 2.38c-.23.87-.84 1.96-1.25 2.62.94.29 1.94.45 2.98.45 5.52 0 10-4.48 10-10S17.52 2 12 2z" />
        </svg>
      ),
    },
    {
      name: "Email",
      href: `mailto:?subject=${encTitle}&body=${encDesc}%0A%0ARead%20it%20here%3A%20${encUrl}`,
      cls: "hover:border-amber-400/60 hover:text-amber-300",
      icon: <Mail className="w-3.5 h-3.5" />,
    },
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && (navigator as any).share) {
      try {
        await (navigator as any).share({
          title: article.title,
          text: article.metaDescription,
          url: shareUrl,
        });
      } catch {
        // User canceled share sheet
      }
    }
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${
        compact ? "pt-3 border-t border-slate-800/80" : "p-4 rounded-2xl border border-slate-800 bg-slate-900/70"
      }`}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-slate-400 mr-1">
        <Share2 className="w-3.5 h-3.5 text-amber-400" />
        {compact ? "Share:" : "Share this article:"}
      </span>

      {links.map((item) => (
        <a
          key={item.name}
          href={item.href}
          target={item.name === "Email" ? undefined : "_blank"}
          rel={item.name === "Email" ? undefined : "noopener noreferrer"}
          aria-label={`Share on ${item.name}`}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs font-medium transition ${item.cls}`}
        >
          {item.icon}
          <span className="hidden sm:inline">{item.name}</span>
        </a>
      ))}

      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
          copied
            ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300"
            : "bg-slate-950 border-slate-800 text-slate-200 hover:border-emerald-400/60 hover:text-emerald-300"
        }`}
      >
        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        <span>{copied ? "Copied!" : "Copy link"}</span>
      </button>

      {typeof navigator !== "undefined" && Boolean((navigator as any).share) && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 hover:bg-amber-400/25 text-xs font-semibold transition cursor-pointer sm:hidden"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>More</span>
        </button>
      )}
    </div>
  );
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

    const setMeta = (selector: string, attr: string, key: string, value: string) => {
      let tag = document.querySelector(selector);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", value);
    };

    const pageTitle = activeArticle
      ? `${activeArticle.title} | Missed Revenue`
      : defaultTitle;
    const pageDesc = activeArticle ? activeArticle.metaDescription : defaultDesc;
    const pageUrl = isSubdomain
      ? (activeArticle ? `https://blog.missedrevenue.org/${activeArticle.slug}` : "https://blog.missedrevenue.org/")
      : (activeArticle ? `https://missedrevenue.org/blog/${activeArticle.slug}` : "https://missedrevenue.org/blog");
    const pageImg = activeArticle
      ? `https://blog.missedrevenue.org${activeArticle.heroImage}`
      : "https://blog.missedrevenue.org/blog/bottlenecks.jpg";

    document.title = pageTitle;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = pageUrl;
    setMeta('meta[name="description"]', "name", "description", pageDesc);
    setMeta('meta[property="og:type"]', "property", "og:type", activeArticle ? "article" : "website");
    setMeta('meta[property="og:title"]', "property", "og:title", pageTitle);
    setMeta('meta[property="og:description"]', "property", "og:description", pageDesc);
    setMeta('meta[property="og:url"]', "property", "og:url", pageUrl);
    setMeta('meta[property="og:image"]', "property", "og:image", pageImg);
    setMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", pageTitle);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", pageDesc);
    setMeta('meta[name="twitter:image"]', "name", "twitter:image", pageImg);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeArticle, isSubdomain]);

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
                    <ShareBar
                      article={activeArticle}
                      shareUrl={`https://blog.missedrevenue.org/${activeArticle.slug}`}
                      mediaUrl={`https://blog.missedrevenue.org${activeArticle.heroImage}`}
                      compact
                    />
                  </div>
                </div>

                {/* Body */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-10 shadow-xl">
                  <div className="max-w-3xl mx-auto">
                    <ArticleMarkdown content={activeArticle.bodyMarkdown} />
                  </div>
                </div>

                <ShareBar
                  article={activeArticle}
                  shareUrl={`https://blog.missedrevenue.org/${activeArticle.slug}`}
                  mediaUrl={`https://blog.missedrevenue.org${activeArticle.heroImage}`}
                />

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
