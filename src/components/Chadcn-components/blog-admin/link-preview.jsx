"use client";

import { ExternalLink, Globe, Loader2 } from "lucide-react";
import useSWR from "swr";
import { sanitizeBlogHtml } from "@/lib/sanitize-html";

const fetcher = (url) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to fetch");
    return res.json();
  });

function LinkPreviewCard({ url }) {
  const { data, error, isLoading } = useSWR(
    `/api/link-preview?url=${encodeURIComponent(url)}`,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000,
      errorRetryCount: 1,
    },
  );

  if (isLoading) {
    return (
      <div className="my-3 flex items-center gap-3 rounded-xl border border-border bg-secondary/30 p-3">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">
          Cargando vista previa...
        </span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="my-3 flex items-center gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-sm text-muted-foreground no-underline transition-colors hover:border-primary/30"
      >
        <Globe className="h-4 w-4 shrink-0" />
        <span className="truncate">{url}</span>
        <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0" />
      </a>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group my-3 flex overflow-hidden rounded-xl border border-border bg-secondary/30 no-underline transition-colors hover:border-primary/30"
    >
      {data.image && (
        <div className="relative block w-24 shrink-0 bg-muted">
          {/* <img> en lugar de next/image: las URLs son externas y arbitrarias */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={data.image}
            alt={data.title || "Link preview"}
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-3">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground">
          {data.favicon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.favicon}
              alt=""
              className="h-4 w-4 rounded-sm"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          )}
          <span className="truncate">{data.siteName}</span>
        </div>
        {data.title && (
          <p className="line-clamp-2 text-sm font-medium text-foreground transition-colors group-hover:text-primary">
            {data.title}
          </p>
        )}
        {data.description && (
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {data.description}
          </p>
        )}
      </div>
      <div className="flex items-center pr-3">
        <ExternalLink className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground" />
      </div>
    </a>
  );
}

export function extractLinksFromHTML(html) {
  if (!html) return [];
  const regex = /<a\s[^>]*href=["']([^"']+)["'][^>]*>/gi;
  const urls = [];
  let match;

  while ((match = regex.exec(html)) !== null) {
    const url = match[1];
    // Only include http/https URLs
    if (url.startsWith("http://") || url.startsWith("https://")) {
      if (!urls.includes(url)) {
        urls.push(url);
      }
    }
  }

  return urls;
}

/**
 * Splits HTML so that each <a href="https://..."> gets a preview card
 * rendered immediately after it in the flow.
 *
 * Strategy: walk the HTML string, find every <a> that points to an external
 * URL, and split around the *closing block element* that contains it
 * (e.g. </p>, </li>, </h1>…). This way the card appears right below the
 * paragraph / list-item / heading that contains the link.
 */
function splitHTMLByLinks(html) {
  const linkRegex =
    /<a\s[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>[\s\S]*?<\/a>/gi;

  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const url = match[1];
    const matchEnd = match.index + match[0].length;

    const afterLink = html.slice(matchEnd);
    const closingBlockRegex =
      /(<\/(?:p|li|div|h[1-6]|blockquote|section|article|td|th|figcaption|dd|dt)>)/i;
    const closingMatch = closingBlockRegex.exec(afterLink);

    let splitPoint;
    if (closingMatch) {
      splitPoint = matchEnd + closingMatch.index + closingMatch[0].length;
    } else {
      splitPoint = matchEnd;
    }

    const segmentHtml = html.slice(lastIndex, splitPoint);
    segments.push({ html: segmentHtml, linkUrl: url });
    lastIndex = splitPoint;
  }

  if (lastIndex < html.length) {
    segments.push({ html: html.slice(lastIndex), linkUrl: null });
  }

  if (segments.length === 0) {
    segments.push({ html, linkUrl: null });
  }

  return segments;
}

function styledHTML(html) {
  return html.replace(
    /<a\s([^>]*href=["'](?:https?:\/\/[^"']+)["'][^>]*)>([\s\S]*?)<\/a>/gi,
    '<a $1 target="_blank" rel="noopener noreferrer" style="color: var(--primary); text-decoration: underline; text-underline-offset: 2px;">$2</a>',
  );
}

export function HTMLPreviewWithLinkPreviews({ html }) {
  const segments = splitHTMLByLinks(sanitizeBlogHtml(html));

  return (
    <>
      {segments.map((segment, i) => (
        <div key={i}>
          {/* Render the HTML chunk */}
          <div
            className="prose prose-slate max-w-none dark:prose-invert"
            dangerouslySetInnerHTML={{ __html: styledHTML(segment.html) }}
          />

          {/* Inline link preview card right after */}
          {segment.linkUrl && <LinkPreviewCard url={segment.linkUrl} />}
        </div>
      ))}
    </>
  );
}
