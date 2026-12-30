import { useEffect, useState } from 'react';

import { photoUrl, thumbPath } from './photos';

/**
 * Download URLs for a listing's photos, in order (Storage Rules: readable while the listing is active). A photo
 * that can't be loaded is left out rather than failing the whole gallery. `version` changes when the listing does: a
 * photo replaced in the same slot has a new URL.
 */
export function usePhotoUrls(paths: readonly string[], version = 0): string[] {
  const joined = paths.join('|');
  const key = joined && `${version}|${joined}`;
  const [result, setResult] = useState<{ key: string; urls: string[] } | null>(null);

  useEffect(() => {
    if (key === '') return;
    let cancelled = false;
    void Promise.all(
      key
        .split('|')
        .slice(1)
        .map((path) => photoUrl(path).catch(() => null)),
    ).then((urls) => {
      if (!cancelled) setResult({ key, urls: urls.filter((url): url is string => url !== null) });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return result?.key === key ? result.urls : [];
}

/** The small copy of a listing's first photo, for cards; undefined without one or while loading. */
export function useThumbUrl(path: string | undefined): string | undefined {
  const [result, setResult] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    photoUrl(thumbPath(path)).then(
      (url) => {
        if (!cancelled) setResult({ path, url });
      },
      // The cover shows instead.
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [path]);
  return path && result?.path === path ? result.url : undefined;
}
