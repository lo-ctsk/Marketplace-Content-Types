// Client-side component directive for Next.js
"use client";

import { useState, useEffect, useCallback } from "react";
import ContentstackLivePreview from "@contentstack/live-preview-utils";
import { initLivePreview, loadRoute } from "@/lib/contentstack";
import type { RouteData } from "@/lib/types";
import RouteView from "./RouteView";

// Live Preview / Visual Builder wrapper. It renders the server-fetched data first, then refetches
// whenever an editor changes an entry. Once Live Preview is initialized, the SDK sends the preview
// hash with every query, so drafts and unpublished entries load too. That's why preview mode
// never returns a 404 from the server: the entry may only exist as a draft.
export default function Preview({ path, initial }: { path: string; initial?: RouteData }) {
  const [data, setData] = useState<RouteData | undefined>(initial);
  const [loaded, setLoaded] = useState(Boolean(initial));

  const getContent = useCallback(async () => {
    setData(await loadRoute(path));
    setLoaded(true);
  }, [path]);

  useEffect(() => {
    initLivePreview();
    // With server data in hand, skip the first fetch; without it, fetch now through the preview hash.
    const uid = ContentstackLivePreview.onEntryChange(getContent, { skipInitialRender: Boolean(initial) });
    return () => {
      ContentstackLivePreview.unsubscribeOnEntryChange(uid);
    };
  }, [getContent, initial]);

  if (!data) {
    return (
      <div className="flex h-screen items-center justify-center p-8 text-center">
        <p>{loaded ? `No page or article has the URL ${path}.` : "Loading…"}</p>
      </div>
    );
  }
  return <RouteView data={data} />;
}
